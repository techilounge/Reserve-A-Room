-- Phase 10: the producer polls immutable approval history in its own transaction.
-- A publication failure cannot write to the approval or public-feed relations.
create table private.calendar_sync_destinations (
  id text primary key check (id ~ '^[a-z][a-z0-9-]{0,79}$'),
  provider text not null check (provider ~ '^[a-z][a-z0-9-]{0,79}$'),
  calendar_ref text not null check (length(calendar_ref) between 1 and 120),
  mode text not null default 'dry_run' check (mode = 'dry_run')
);

insert into private.calendar_sync_destinations (id, provider, calendar_ref)
values ('church-website-preview', 'the-events-calendar', 'events');

create table private.calendar_external_sync (
  destination_id text not null references private.calendar_sync_destinations(id),
  event_id uuid not null,
  logical_occurrence_id uuid not null,
  desired_sequence integer not null,
  external_ref text check (length(external_ref) between 1 and 200),
  primary key (destination_id,event_id,logical_occurrence_id),
  unique (destination_id,external_ref),
  foreign key (event_id,logical_occurrence_id,desired_sequence)
    references private.calendar_publication_history(event_id,logical_occurrence_id,sequence)
);

create table private.calendar_sync_jobs (
  id uuid primary key default gen_random_uuid(),
  destination_id text not null,
  event_id uuid not null,
  logical_occurrence_id uuid not null,
  sequence integer not null,
  operation text not null check (operation in ('publish','withdraw')),
  status text not null default 'queued' check (status in ('queued','leased','previewed','superseded','failed','uncertain')),
  attempts smallint not null default 0 check (attempts between 0 and 3),
  available_at timestamptz not null default now(),
  lease_token uuid,
  lease_until timestamptz,
  error_code text check (error_code in ('invalid_occurrence','unsupported_provider','transient','lease_expired','ambiguous_create')),
  preview_fingerprint text check (preview_fingerprint ~ '^[0-9a-f]{64}$'),
  updated_at timestamptz not null default now(),
  unique (destination_id,event_id,logical_occurrence_id,sequence),
  foreign key (destination_id,event_id,logical_occurrence_id)
    references private.calendar_external_sync(destination_id,event_id,logical_occurrence_id),
  foreign key (event_id,logical_occurrence_id,sequence)
    references private.calendar_publication_history(event_id,logical_occurrence_id,sequence),
  check ((status = 'leased' and lease_token is not null and lease_until is not null)
      or (status <> 'leased' and lease_token is null and lease_until is null)),
  check ((status = 'previewed') = (preview_fingerprint is not null))
);

create index calendar_sync_ready_jobs on private.calendar_sync_jobs (available_at,id)
  where status in ('queued','leased');
create index calendar_sync_recent_jobs on private.calendar_sync_jobs (updated_at desc,id);

create table private.calendar_sync_audit (
  id bigint generated always as identity primary key,
  job_id uuid not null references private.calendar_sync_jobs(id),
  status text not null,
  attempts smallint not null,
  error_code text,
  changed_at timestamptz not null default now()
);

revoke all on private.calendar_sync_destinations, private.calendar_external_sync,
  private.calendar_sync_jobs, private.calendar_sync_audit from public,anon,authenticated,service_role;

create function private.record_calendar_sync_transition() returns trigger
language plpgsql set search_path='' as $$
begin
  insert into private.calendar_sync_audit (job_id,status,attempts,error_code)
  values (new.id,new.status,new.attempts,new.error_code);
  return new;
end;
$$;
revoke execute on function private.record_calendar_sync_transition() from public,anon,authenticated,service_role;
create trigger calendar_sync_audit_transition after insert or update of status,attempts on private.calendar_sync_jobs
  for each row execute function private.record_calendar_sync_transition();

-- The per-occurrence desired sequence is the replay checkpoint. It advances in
-- the same transaction as the job, even if approvals committed out of order.
create function public.stage_calendar_sync_jobs(p_limit integer default 50) returns integer
language plpgsql security definer set search_path='' as $$
declare destination private.calendar_sync_destinations; staged integer := 0; inserted integer;
begin
  if p_limit is null or p_limit not between 1 and 100 then raise exception 'Invalid sync batch size.' using errcode='22023'; end if;
  for destination in select * from private.calendar_sync_destinations order by id for update loop
    with candidates as materialized (
      select h.event_id,h.logical_occurrence_id,h.sequence,h.status
      from private.calendar_publication_history h
      left join private.calendar_external_sync s on s.destination_id=destination.id
        and s.event_id=h.event_id and s.logical_occurrence_id=h.logical_occurrence_id
      where (s.desired_sequence is null or s.desired_sequence<h.sequence)
        and (h.end_at>now() or s.desired_sequence is not null
          or (h.status='cancelled' and now()<greatest(h.changed_at+interval '90 days',h.end_at+interval '30 days')))
        and not exists (select 1 from private.calendar_publication_history newer
          where newer.event_id=h.event_id and newer.logical_occurrence_id=h.logical_occurrence_id and newer.sequence>h.sequence)
      order by h.changed_at,h.event_id,h.logical_occurrence_id limit p_limit-staged
    ), checkpoint as (
      insert into private.calendar_external_sync (destination_id,event_id,logical_occurrence_id,desired_sequence)
      select destination.id,event_id,logical_occurrence_id,sequence from candidates
      on conflict (destination_id,event_id,logical_occurrence_id) do update set desired_sequence=excluded.desired_sequence
      where calendar_external_sync.desired_sequence<excluded.desired_sequence
      returning *
    )
    insert into private.calendar_sync_jobs (destination_id,event_id,logical_occurrence_id,sequence,operation)
    select c.destination_id,c.event_id,c.logical_occurrence_id,c.desired_sequence,
      case w.status when 'published' then 'publish' else 'withdraw' end
    from checkpoint c join candidates w using (event_id,logical_occurrence_id);
    get diagnostics inserted = row_count;
    staged := staged+inserted;
    exit when staged=p_limit;
  end loop;
  return staged;
end;
$$;

create function public.claim_calendar_sync_jobs(p_limit integer default 20) returns jsonb
language plpgsql security definer set search_path='' as $$
declare output jsonb;
begin
  if p_limit is null or p_limit not between 1 and 50 then raise exception 'Invalid sync batch size.' using errcode='22023'; end if;

  -- Supersede from the authoritative history, including when the producer has
  -- not yet observed a withdrawal. Expiring a lease is safe only in dry run.
  with obsolete as materialized (
    select j.id, exists(select 1 from private.calendar_publication_history newer
      where newer.event_id=j.event_id and newer.logical_occurrence_id=j.logical_occurrence_id and newer.sequence>j.sequence) stale
    from private.calendar_sync_jobs j
    where j.status in ('queued','leased') and (
      (j.status='leased' and j.lease_until<=now() and j.attempts=3)
      or exists(select 1 from private.calendar_publication_history newer
        where newer.event_id=j.event_id and newer.logical_occurrence_id=j.logical_occurrence_id and newer.sequence>j.sequence))
    order by j.available_at,j.id limit p_limit for update of j skip locked
  )
  update private.calendar_sync_jobs j set status=case when o.stale then 'superseded' else 'failed' end,
    lease_token=null,lease_until=null,error_code=case when o.stale then null else 'lease_expired' end,updated_at=now()
  from obsolete o where j.id=o.id;

  with ready as materialized (
    select j.id from private.calendar_sync_jobs j
    join private.calendar_sync_destinations d on d.id=j.destination_id and d.mode='dry_run'
    where j.attempts<3 and ((j.status='queued' and j.available_at<=now()) or (j.status='leased' and j.lease_until<=now()))
      and not exists(select 1 from private.calendar_publication_history newer
        where newer.event_id=j.event_id and newer.logical_occurrence_id=j.logical_occurrence_id and newer.sequence>j.sequence)
    order by j.available_at,j.id limit p_limit for update of j skip locked
  ), leased as (
    update private.calendar_sync_jobs j set status='leased',attempts=j.attempts+1,lease_token=gen_random_uuid(),
      lease_until=now()+interval '2 minutes',error_code=null,updated_at=now()
    from ready r where j.id=r.id returning j.*
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',j.id,'destination',j.destination_id,'provider',d.provider,'calendar',d.calendar_ref,
    'lease',j.lease_token,'operation',j.operation,'event_id',j.event_id,'occurrence_id',j.logical_occurrence_id,
    'sequence',j.sequence,'external_ref',s.external_ref,
    'occurrence',case when j.operation='publish' then private.calendar_public_occurrence(j.event_id,j.logical_occurrence_id) end
  ) order by j.available_at,j.id),'[]'::jsonb) into output
  from leased j join private.calendar_sync_destinations d on d.id=j.destination_id
  join private.calendar_external_sync s on s.destination_id=j.destination_id
    and s.event_id=j.event_id and s.logical_occurrence_id=j.logical_occurrence_id;
  return output;
end;
$$;

create function public.finish_calendar_sync_preview(p_id uuid,p_lease uuid,p_outcome text,p_fingerprint text default null)
returns text language plpgsql security definer set search_path='' as $$
declare job private.calendar_sync_jobs; result text;
begin
  if p_outcome is null or p_outcome not in ('previewed','invalid_occurrence','unsupported_provider','transient')
    or (p_outcome='previewed' and (p_fingerprint is null or p_fingerprint !~ '^[0-9a-f]{64}$')) then
    raise exception 'Invalid sync preview outcome.' using errcode='22023';
  end if;
  select * into job from private.calendar_sync_jobs where id=p_id and status='leased'
    and lease_token=p_lease and lease_until>now() for update;
  if not found then return 'lease_lost'; end if;
  if exists(select 1 from private.calendar_publication_history h where h.event_id=job.event_id
    and h.logical_occurrence_id=job.logical_occurrence_id and h.sequence>job.sequence) then
    result := 'superseded';
  elsif p_outcome='previewed' then result := 'previewed';
  elsif p_outcome='transient' and job.attempts<3 then result := 'queued';
  else result := 'failed';
  end if;
  update private.calendar_sync_jobs set status=result,lease_token=null,lease_until=null,updated_at=now(),
    available_at=case when result='queued' then now()+(job.attempts*interval '1 minute') else available_at end,
    error_code=case when result in ('queued','failed') then p_outcome end,
    preview_fingerprint=case when result='previewed' then p_fingerprint end
  where id=job.id;
  return result;
end;
$$;

create function public.admin_calendar_sync_status() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform private.require_staff();
  return jsonb_build_object('mode','dry_run','counts',coalesce((select jsonb_object_agg(status,n)
    from (select status,count(*) n from private.calendar_sync_jobs group by status) totals),'{}'::jsonb),
    'recent',coalesce((select jsonb_agg(to_jsonb(row) order by updated_at desc,id)
    from (select j.id,j.destination_id,j.operation,j.status,j.sequence,j.attempts,j.error_code,j.updated_at,h.local_start_date
      from private.calendar_sync_jobs j
      join private.calendar_publication_history h using (event_id,logical_occurrence_id,sequence)
      order by j.updated_at desc,j.id limit 20) row),'[]'::jsonb));
end;
$$;

revoke execute on function public.stage_calendar_sync_jobs(integer),public.claim_calendar_sync_jobs(integer),
  public.finish_calendar_sync_preview(uuid,uuid,text,text),public.admin_calendar_sync_status()
  from public,anon,authenticated,service_role;
grant execute on function public.stage_calendar_sync_jobs(integer),public.claim_calendar_sync_jobs(integer),
  public.finish_calendar_sync_preview(uuid,uuid,text,text) to service_role;
grant execute on function public.admin_calendar_sync_status() to authenticated;
