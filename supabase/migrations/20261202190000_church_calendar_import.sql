-- Spreadsheet rows use the existing submission, approval and publication lifecycle.
-- A staff-owned plan per stable Event ID lets staff revise an individual import
-- without changing planner access or reopening unrelated approved events.
alter table public.ministry_calendar_plans add column import_key text
  check (import_key ~ '^[a-z0-9][a-z0-9._-]{0,63}$');
alter table public.ministry_calendar_plans drop constraint ministry_calendar_plans_cycle_id_ministry_id_key;
create unique index calendar_planner_plan_once on public.ministry_calendar_plans(cycle_id,ministry_id)
  where import_key is null;
create unique index calendar_import_key_once on public.ministry_calendar_plans(cycle_id,import_key)
  where import_key is not null;

alter table public.calendar_plan_submissions
  alter column submitted_by_grant drop not null,
  add column submitted_by_staff uuid references public.profiles(id),
  add constraint calendar_plan_submission_actor check (num_nonnulls(submitted_by_grant,submitted_by_staff)=1);
alter table public.calendar_event_submissions
  alter column submitted_by_grant drop not null,
  add column submitted_by_staff uuid references public.profiles(id),
  add constraint calendar_event_submission_actor check (num_nonnulls(submitted_by_grant,submitted_by_staff)=1);

create function private.guard_calendar_import_plan()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='calendar_plan_access' then
    if exists(select 1 from public.ministry_calendar_plans where id=new.plan_id and import_key is not null) then
      raise exception 'Spreadsheet events do not have planner invitations.' using errcode='RAR09';
    end if;
  elsif old.import_key is not null and (not new.active or new.submission_status='changes_requested') then
    raise exception 'Revise spreadsheet events by importing their Event ID again.' using errcode='RAR09';
  end if;
  return new;
end;
$$;
revoke execute on function private.guard_calendar_import_plan() from public,anon,authenticated,service_role;
create trigger calendar_import_plan_staff_only before insert on public.calendar_plan_access
  for each row execute function private.guard_calendar_import_plan();
create trigger calendar_import_plan_keep_active before update on public.ministry_calendar_plans
  for each row execute function private.guard_calendar_import_plan();

drop trigger calendar_queue_plan_notice on public.ministry_calendar_plans;
create trigger calendar_queue_plan_notice after update of submission_status,submission_revision on public.ministry_calendar_plans
  for each row when (new.import_key is null) execute function private.calendar_queue_plan_notice();

create table private.calendar_import_batches (
  id uuid primary key default gen_random_uuid(),
  actor uuid not null references public.profiles(id),
  cycle_id uuid not null references public.calendar_cycles(id),
  calendar_year integer not null,
  input jsonb,
  review jsonb,
  result jsonb,
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  check ((result is null and input is not null and review is not null)
    or (result is not null and input is null and review is null))
);
alter table private.calendar_import_batches enable row level security;
revoke all on private.calendar_import_batches from public,anon,authenticated,service_role;
create index calendar_import_batch_expiry on private.calendar_import_batches(expires_at);

create function public.calendar_import_options()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform private.require_staff();
  return jsonb_build_object(
    'timezone',(select timezone from public.app_settings where id),
    'cycles',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,
      'start_date',start_date,'end_date',end_date) order by start_date desc,name),'[]'::jsonb)
      from public.calendar_cycles where status in ('open','review')),
    'ministries',(select coalesce(jsonb_agg(name order by name),'[]'::jsonb) from public.ministries where active),
    'rooms',(select coalesce(jsonb_agg(name order by name),'[]'::jsonb) from public.rooms where active and reservable));
end;
$$;

create function private.calendar_import_checked_row(p_raw jsonb,p_cycle public.calendar_cycles,p_year integer,p_zone text)
returns jsonb language plpgsql stable set search_path='' as $$
declare
  v_key text := lower(btrim(coalesce(p_raw->>'key','')));
  v_title text := btrim(coalesce(p_raw->>'title',''));
  v_kind text := lower(btrim(coalesce(p_raw->>'location_type','')));
  v_location text := nullif(btrim(p_raw->>'location'),'');
  v_visibility text := lower(coalesce(nullif(btrim(p_raw->>'visibility'),''),'internal'));
  v_all_day_input text := lower(coalesce(nullif(btrim(p_raw->>'all_day'),''),'no'));
  v_m public.ministries; v_settings public.app_settings;
  v_room_names text[] := '{}'; v_room_ids uuid[] := '{}'; v_r public.rooms; v_room_name text;
  v_first date; v_last date; v_start time; v_end time; v_all_day boolean;
  v_start_at timestamptz; v_end_at timestamptz; v_attendance integer := 1;
  v_description text := nullif(btrim(p_raw->>'description'),'');
  v_public_description text := nullif(btrim(p_raw->>'public_description'),'');
begin
  if v_key !~ '^[a-z0-9][a-z0-9._-]{0,63}$' then
    raise exception 'Enter an Event ID of up to 64 letters, numbers, dashes, periods or underscores.' using errcode='RAR10';
  end if;
  if char_length(v_title) not between 1 and 200 then
    raise exception 'Enter an event title of up to 200 characters.' using errcode='RAR10';
  end if;
  select * into v_m from public.ministries where active and lower(btrim(name))=lower(btrim(p_raw->>'ministry'));
  if not found then raise exception 'Choose an active ministry and enter its name as shown on the import page.' using errcode='RAR10'; end if;
  if coalesce(p_raw->>'start_date','') !~ '^\d{4}-\d{2}-\d{2}$'
    or coalesce(nullif(p_raw->>'end_date',''),p_raw->>'start_date','') !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'Enter a start date and, if needed, an end date. Use a full date such as 2027-04-12.' using errcode='RAR10';
  end if;
  begin
    v_first := (p_raw->>'start_date')::date;
    v_last := coalesce(nullif(p_raw->>'end_date','')::date,v_first);
  exception when datetime_field_overflow or invalid_datetime_format then
    raise exception 'Enter valid calendar dates.' using errcode='RAR10';
  end;
  if v_last<v_first then raise exception 'The end date must be on or after the start date.' using errcode='RAR10'; end if;
  if v_first<greatest(p_cycle.start_date,make_date(p_year,1,1)) or v_last>least(p_cycle.end_date,make_date(p_year,12,31)) then
    raise exception 'Use dates within the selected planning cycle and year.' using errcode='RAR10';
  end if;
  if v_all_day_input not in ('yes','no') then raise exception 'Enter Yes or No for All day.' using errcode='RAR10'; end if;
  v_all_day := v_all_day_input='yes';
  if v_all_day then
    if coalesce(p_raw->>'start_time','')<>'' or coalesce(p_raw->>'end_time','')<>'' then
      raise exception 'Leave both times blank for an all-day event.' using errcode='RAR10';
    end if;
  else
    if coalesce(p_raw->>'start_time','') !~ '^([01]\d|2[0-3]):[0-5]\d$'
      or coalesce(p_raw->>'end_time','') !~ '^([01]\d|2[0-3]):[0-5]\d$' then
      raise exception 'Enter both event times, such as 10:30 AM or 10:30.' using errcode='RAR10';
    end if;
    v_start := (p_raw->>'start_time')::time;
    v_end := (p_raw->>'end_time')::time;
    if v_first=v_last and v_end<=v_start then
      raise exception 'For a one-day event, the end time must be after the start time.' using errcode='RAR10';
    end if;
  end if;
  begin
    v_start_at := private.calendar_local_instant(v_first+coalesce(v_start,time '00:00'),p_zone);
    v_end_at := private.calendar_local_instant(case when v_all_day then (v_last+1)::timestamp else v_last+v_end end,p_zone);
  exception when sqlstate 'RAR09' then
    raise exception 'This local time falls in the daylight-saving clock change. Choose a different time.' using errcode='RAR10';
  end;
  if v_end_at<=v_start_at then raise exception 'The end of the event must be after its start.' using errcode='RAR10'; end if;

  v_kind := case v_kind when 'online' then 'virtual' when 'to be decided' then 'tbd' else v_kind end;
  if v_kind not in ('church','offsite','virtual','tbd') then
    raise exception 'Choose Church, Offsite, Online, or To be decided as the location type.' using errcode='RAR10';
  end if;
  if v_kind='offsite' and (v_location is null or char_length(v_location)>500) then
    raise exception 'Enter an offsite location of up to 500 characters.' using errcode='RAR10';
  end if;
  if v_kind<>'offsite' and v_location is not null then
    raise exception 'Only enter an offsite location when Location type is Offsite.' using errcode='RAR10';
  end if;
  if v_kind<>'church' and coalesce(p_raw->>'rooms','')<>'' then
    raise exception 'Rooms can only be requested for events at the church.' using errcode='RAR10';
  end if;
  if coalesce(p_raw->>'attendance','')<>'' then
    if (p_raw->>'attendance') !~ '^[0-9]{1,5}$' then raise exception 'Enter attendance as a whole number from 1 to 10,000.' using errcode='RAR10'; end if;
    v_attendance := (p_raw->>'attendance')::integer;
    if v_attendance not between 1 and 10000 then raise exception 'Enter attendance as a whole number from 1 to 10,000.' using errcode='RAR10'; end if;
  end if;
  if coalesce(p_raw->>'rooms','')<>'' then
    if coalesce(p_raw->>'attendance','')='' then raise exception 'Enter estimated attendance when requesting a room.' using errcode='RAR10'; end if;
    if v_all_day or v_first<>v_last then
      raise exception 'Room requests need a start and end time on the same date. Use a separate row for each date that needs a room.' using errcode='RAR10';
    end if;
    select * into v_settings from public.app_settings where id;
    if v_start<v_settings.bookable_day_start or v_end>v_settings.bookable_day_end
      or (extract(hour from v_start)*60+extract(minute from v_start))::integer % v_settings.booking_interval_minutes<>0
      or (extract(hour from v_end)*60+extract(minute from v_end))::integer % v_settings.booking_interval_minutes<>0 then
      raise exception 'Room requests must use the church booking hours and time increments. See Availability for allowed times.' using errcode='RAR10';
    end if;
    if v_start_at<=now()+make_interval(mins=>v_settings.min_lead_time_minutes) then
      raise exception 'Choose a later start time to allow enough notice for the room request.' using errcode='RAR10';
    end if;
    for v_room_name in select distinct lower(btrim(value)) from unnest(string_to_array(p_raw->>'rooms',';')) as value order by 1 loop
      begin
        select * into strict v_r from public.rooms where active and reservable and lower(btrim(name))=v_room_name;
      exception when no_data_found then
        raise exception 'Choose active rooms using the names shown on the import page. Separate multiple names with semicolons.' using errcode='RAR10';
      when too_many_rows then
        raise exception 'More than one room has this name. Ask a Super Admin to give the rooms distinct names.' using errcode='RAR10';
      end;
      v_room_ids := array_append(v_room_ids,v_r.id);
      v_room_names := array_append(v_room_names,v_r.name);
    end loop;
    if cardinality(v_room_ids)>10 then raise exception 'Enter at most 10 rooms per event.' using errcode='RAR10'; end if;
  end if;
  if v_visibility not in ('public','internal') then raise exception 'Choose Internal or Public for Visibility.' using errcode='RAR10'; end if;
  if char_length(coalesce(v_description,''))>5000 or char_length(coalesce(v_public_description,''))>5000 then
    raise exception 'Descriptions must be 5,000 characters or fewer.' using errcode='RAR10';
  end if;
  if v_visibility='internal' and v_public_description is not null then
    raise exception 'Leave Public description blank for an internal event.' using errcode='RAR10';
  end if;
  return jsonb_build_object('key',v_key,'title',v_title,'ministry_id',v_m.id,'ministry',v_m.name,
    'start_date',v_first,'end_date',v_last,'start_time',v_start,'end_time',v_end,'all_day',v_all_day,
    'start_at',v_start_at,'end_at',v_end_at,'timezone',p_zone,'location_type',v_kind,'location',v_location,
    'room_ids',to_jsonb(v_room_ids),'rooms',to_jsonb(v_room_names),'attendance',v_attendance,
    'visibility',v_visibility,'description',v_description,'public_description',v_public_description);
end;
$$;

-- Keep conflict lookups bounded to the imported year and preserve the same
-- calendar occupancy semantics used by the staff calendar.
create function private.calendar_import_review(p_cycle public.calendar_cycles,p_year integer,p_zone text,p_rows jsonb)
returns jsonb language plpgsql stable set search_path='' as $$
declare
  v_raw jsonb; v_item jsonb; v_ready jsonb := '[]'; v_review jsonb := '[]'; v_existing jsonb;
  v_plan public.ministry_calendar_plans; v_event public.calendar_events;
  v_saved jsonb; v_decision text; v_message text; v_seen_keys text[] := '{}';
  v_start timestamptz; v_end timestamptz; v_ministry uuid; v_room_ids uuid[];
begin
  select coalesce(jsonb_agg(to_jsonb(e)),'[]'::jsonb) into v_existing
    from public.calendar_master_entries_with_occupancy(make_date(p_year,1,1),make_date(p_year,12,31)) e;
  if jsonb_array_length(v_existing)>5000 then
    raise exception 'This year has too many calendar entries to check in bulk.' using errcode='RAR10';
  end if;
  for v_raw in select value from jsonb_array_elements(p_rows) loop
    begin
      v_item := private.calendar_import_checked_row(v_raw,p_cycle,p_year,p_zone);
      v_start := (v_item->>'start_at')::timestamptz;
      v_end := (v_item->>'end_at')::timestamptz;
      v_ministry := (v_item->>'ministry_id')::uuid;
      select array(select value::uuid from jsonb_array_elements_text(v_item->'room_ids')) into v_room_ids;
      select * into v_plan from public.ministry_calendar_plans where cycle_id=p_cycle.id and import_key=v_item->>'key';
      select * into v_event from public.calendar_events where plan_id=v_plan.id;
      select input into v_saved from private.calendar_import_sources where plan_id=v_plan.id;
      v_decision := case when v_plan.id is null then 'create' else 'update' end;
      v_message := case when v_plan.id is null then 'New event' else 'New revision of the imported event' end;

      if v_plan.id is not null and v_plan.ministry_id<>v_ministry then
        v_decision := 'invalid'; v_message := 'This Event ID belongs to another ministry. Keep the original ministry or use a new ID.';
      elsif v_item->>'key'=any(v_seen_keys) or exists(select 1 from jsonb_array_elements(v_ready) r
        where r->>'ministry_id'=v_item->>'ministry_id'
          and lower(r->>'title')=lower(v_item->>'title') and r->>'start_date'=v_item->>'start_date'
          and r->>'start_time' is not distinct from v_item->>'start_time') then
        v_decision := 'skip'; v_message := 'Duplicate of an earlier event in this file.';
      elsif v_saved=v_item then
        v_decision := 'skip'; v_message := 'This event already matches the previous import.';
      elsif v_start<=now() or exists(select 1 from public.calendar_event_occurrences
        where event_id=v_event.id and status='scheduled' and start_at<=now()) then
        v_decision := 'invalid'; v_message := 'Import events that haven’t started yet. An event that has already started can’t be revised here.';
      elsif exists(select 1 from jsonb_array_elements(v_existing) e
        where e->>'event_id' is distinct from v_event.id::text and e->>'kind'='event' and e->>'status'<>'cancelled'
          and e->>'ministry_id'=v_item->>'ministry_id' and lower(btrim(e->>'title'))=lower(v_item->>'title')
          and (e->>'starts_at')::timestamptz=v_start) then
        v_decision := 'skip'; v_message := 'An event with the same title, ministry and start is already on the calendar.';
      elsif cardinality(v_room_ids)>0 and (
        exists(select 1 from public.reservations r
          left join public.calendar_event_commitments c on c.id=r.calendar_commitment_id
          where (c.event_id is null or c.event_id is distinct from v_event.id)
          and r.status in ('pending','approved') and r.room_id=any(v_room_ids)
          and r.reservation_range && tstzrange(v_start,v_end,'[)'))
        or exists(select 1 from jsonb_array_elements(v_existing) e
          cross join lateral jsonb_array_elements(e->'rooms') room
          where e->>'status'='proposed' and e->>'event_id' is distinct from v_event.id::text
            and (room->>'id')::uuid=any(v_room_ids)
            and (e->>'occupancy_start')::timestamptz<v_end and (e->>'occupancy_end')::timestamptz>v_start)
        or exists(select 1 from jsonb_array_elements(v_ready) r
          cross join lateral jsonb_array_elements_text(r->'room_ids') room
          where room::uuid=any(v_room_ids) and (r->>'start_at')::timestamptz<v_end and (r->>'end_at')::timestamptz>v_start)
      ) then
        v_decision := 'conflict'; v_message := 'A requested room overlaps a booking or another proposed event. Change the room or time.';
      elsif exists(select 1 from jsonb_array_elements(v_existing) e
        where e->>'kind'='event' and e->>'status'<>'cancelled' and e->>'event_id' is distinct from v_event.id::text
          and (e->>'ministry_id'=v_item->>'ministry_id' or e->>'scope'='church_wide')
          and (e->>'starts_at')::timestamptz<v_end and (e->>'ends_at')::timestamptz>v_start)
        or exists(select 1 from jsonb_array_elements(v_ready) r where r->>'ministry_id'=v_item->>'ministry_id'
          and (r->>'start_at')::timestamptz<v_end and (r->>'end_at')::timestamptz>v_start) then
        v_message := 'Schedule overlap. Another event for this ministry or a church-wide event is at this time. Review before approval.';
      end if;
      if v_decision in ('create','update') then
        v_ready := v_ready || jsonb_build_array(v_item);
      end if;
      v_seen_keys := array_append(v_seen_keys,v_item->>'key');
      v_review := v_review || jsonb_build_array(jsonb_build_object('row',v_raw->'row','data',v_item,
        'decision',v_decision,'message',v_message,'plan_id',v_plan.id,'revision',v_plan.submission_revision));
    exception when sqlstate 'RAR10' then
      v_review := v_review || jsonb_build_array(jsonb_build_object('row',v_raw->'row','decision','invalid',
        'message',sqlerrm,'data',jsonb_build_object('title',left(v_raw->>'title',200))));
    end;
  end loop;
  return v_review;
end;
$$;

create table private.calendar_import_sources (
  plan_id uuid primary key references public.ministry_calendar_plans(id),
  input jsonb not null
);
alter table private.calendar_import_sources enable row level security;
revoke all on private.calendar_import_sources from public,anon,authenticated,service_role;

create function public.calendar_import_preview(p_cycle_id uuid,p_year integer,p_rows jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid := private.require_staff(); v_cycle public.calendar_cycles; v_zone text; v_review jsonb; v_id uuid;
begin
  select * into v_cycle from public.calendar_cycles where id=p_cycle_id;
  if not found or v_cycle.status not in ('open','review') or p_year is null or p_year not between 2000 and 9998
    or p_year not between extract(year from v_cycle.start_date) and extract(year from v_cycle.end_date) then
    raise exception 'Choose a year in an open planning cycle or one under review.' using errcode='RAR10';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or pg_column_size(p_rows)>1000000 then
    raise exception 'Upload a smaller CSV file.' using errcode='RAR10';
  end if;
  if jsonb_array_length(p_rows) not between 1 and 100 then
    raise exception 'Upload between 1 and 100 events at a time.' using errcode='RAR10';
  end if;
  if exists(select 1 from jsonb_array_elements(p_rows) r where jsonb_typeof(r) is distinct from 'object'
    or jsonb_typeof(r->'row') is distinct from 'number' or r->>'row' !~ '^[1-9][0-9]{0,6}$') then
    raise exception 'Check the CSV headings and upload the file again.' using errcode='RAR10';
  end if;
  select timezone into v_zone from public.app_settings where id;
  v_review := private.calendar_import_review(v_cycle,p_year,v_zone,p_rows);
  delete from private.calendar_import_batches where expires_at<=now();
  insert into private.calendar_import_batches(actor,cycle_id,calendar_year,input,review)
    values(v_actor,p_cycle_id,p_year,p_rows,v_review) returning id into v_id;
  return jsonb_build_object('id',v_id,'cycle',v_cycle.name,'year',p_year,'timezone',v_zone,'rows',v_review);
end;
$$;

create function private.calendar_import_write(p_actor uuid,p_cycle uuid,p_row jsonb)
returns uuid language plpgsql set search_path='' as $$
declare
  v_data jsonb := p_row->'data'; v_plan uuid := (p_row->>'plan_id')::uuid; v_revision integer;
  v_event uuid; v_submission uuid; v_start_date date := (v_data->>'start_date')::date; v_end_date date := (v_data->>'end_date')::date;
  v_kind text := case when v_start_date=v_end_date then 'one_time' else 'multi_day' end;
begin
  if v_plan is null then
    insert into public.ministry_calendar_plans(cycle_id,ministry_id,import_key)
      values(p_cycle,(v_data->>'ministry_id')::uuid,v_data->>'key') returning id into v_plan;
    insert into public.calendar_events(plan_id,title,scope,visibility,location_type,offsite_location,estimated_attendance)
      values(v_plan,v_data->>'title','ministry',v_data->>'visibility',v_data->>'location_type',v_data->>'location',(v_data->>'attendance')::integer)
      returning id into v_event;
  else
    select id into strict v_event from public.calendar_events where plan_id=v_plan;
  end if;
  select submission_revision+1 into v_revision from public.ministry_calendar_plans where id=v_plan;
  update public.calendar_events set title=v_data->>'title',description=v_data->>'description',
    public_description=v_data->>'public_description',visibility=v_data->>'visibility',location_type=v_data->>'location_type',
    offsite_location=v_data->>'location',estimated_attendance=(v_data->>'attendance')::integer,
    status='submitted',revision=v_revision,updated_at=now() where id=v_event;
  -- Staff imports already have a complete immutable schedule. The planner's
  -- draft schedule tables are reserved for events authored in the planner.
  insert into public.calendar_plan_submissions(plan_id,revision,submitted_by_staff)
    values(v_plan,v_revision,p_actor);
  insert into public.calendar_event_submissions(event_id,plan_revision,submitted_by_staff,title,description,public_description,
    category,scope,protection,visibility,location_type,offsite_location,estimated_attendance,food_drinks_planned,
    setup_minutes,cleanup_minutes,schedule_kind,timezone,start_date,end_date,start_time,end_time,all_day)
    select id,v_revision,p_actor,title,description,public_description,category,scope,protection,visibility,location_type,
      offsite_location,estimated_attendance,false,0,0,v_kind,v_data->>'timezone',v_start_date,v_end_date,
      (v_data->>'start_time')::time,(v_data->>'end_time')::time,(v_data->>'all_day')::boolean
    from public.calendar_events where id=v_event returning id into v_submission;
  insert into public.calendar_submission_room_templates(submission_id,room_id)
    select v_submission,value::uuid from jsonb_array_elements_text(v_data->'room_ids');
  update public.ministry_calendar_plans set submission_status='submitted',submission_revision=v_revision,submitted_at=now()
    where id=v_plan;
  insert into private.calendar_import_sources as s(plan_id,input) values(v_plan,v_data)
    on conflict(plan_id) do update set input=excluded.input;
  return v_submission;
end;
$$;

create function public.calendar_import_confirm(p_batch_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid := private.require_staff(); v_batch private.calendar_import_batches; v_cycle public.calendar_cycles;
  v_zone text; v_review jsonb; v_row jsonb; v_result jsonb := '[]'; v_status text; v_message text; v_submission uuid;
  v_created integer:=0; v_updated integer:=0; v_skipped integer:=0; v_failed integer:=0;
begin
  select * into v_batch from private.calendar_import_batches where id=p_batch_id and actor=v_actor for update;
  if not found or v_batch.expires_at<=now() then raise exception 'This preview expired. Upload the CSV again.' using errcode='RAR10'; end if;
  if v_batch.result is not null then return v_batch.result; end if;

  -- A concurrent planner submission or approval cannot pass our recheck fence.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reserve_a_room.calendar_approval',0));
  update private.calendar_commitment_serialization set revision=revision+1 where id;
  select timezone into v_zone from public.app_settings where id for share;
  select * into v_cycle from public.calendar_cycles where id=v_batch.cycle_id for update;
  if v_cycle.status not in ('open','review') then
    raise exception 'The planning cycle closed after your preview. Choose an open cycle and upload the CSV again.' using errcode='RAR10';
  end if;
  v_review := private.calendar_import_review(v_cycle,v_batch.calendar_year,v_zone,v_batch.input);
  if v_review is distinct from v_batch.review then
    raise exception 'The calendar changed after your preview. Upload the CSV again to review the latest results.' using errcode='RAR10';
  end if;

  for v_row in select value from jsonb_array_elements(v_review) loop
    v_submission := null;
    v_message := v_row->>'message';
    if v_row->>'decision' in ('create','update') then
      begin
        v_submission := private.calendar_import_write(v_actor,v_cycle.id,v_row);
        if v_row->>'decision'='create' then v_status:='created'; v_created:=v_created+1;
        else v_status:='updated'; v_updated:=v_updated+1; end if;
        v_message := 'Ready for staff review.';
      exception when check_violation or foreign_key_violation or unique_violation or sqlstate 'RAR09' then
        v_status:='failed'; v_failed:=v_failed+1;
        v_message := 'This event could not be saved. Review its dates and settings, then try that row again.';
      end;
    elsif v_row->>'decision'='invalid' then
      v_status:='failed'; v_failed:=v_failed+1;
    else
      v_status:='skipped'; v_skipped:=v_skipped+1;
    end if;
    v_result := v_result || jsonb_build_array(jsonb_build_object('row',v_row->'row','title',v_row->'data'->>'title',
      'status',v_status,'message',v_message,'submission_id',v_submission));
  end loop;
  v_result := jsonb_build_object('id',v_batch.id,'cycle',v_cycle.name,'year',v_batch.calendar_year,'rows',v_result,
    'created',v_created,'updated',v_updated,'skipped',v_skipped,'failed',v_failed);
  update private.calendar_import_batches set input=null,review=null,result=v_result,expires_at=now()+interval '7 days' where id=v_batch.id;
  perform private.calendar_audit(v_actor,'calendar_import.confirmed','calendar_cycle',v_cycle.id,
    jsonb_build_object('name',v_cycle.name,'year',v_batch.calendar_year,'batch_id',v_batch.id,'created',v_created,
    'updated',v_updated,'skipped',v_skipped,'failed',v_failed));
  return v_result;
end;
$$;

revoke execute on function private.calendar_import_checked_row(jsonb,public.calendar_cycles,integer,text),
  private.calendar_import_review(public.calendar_cycles,integer,text,jsonb),private.calendar_import_write(uuid,uuid,jsonb)
  from public,anon,authenticated,service_role;
revoke execute on function public.calendar_import_options(),public.calendar_import_preview(uuid,integer,jsonb),
  public.calendar_import_confirm(uuid) from public,anon,service_role;
grant execute on function public.calendar_import_options(),public.calendar_import_preview(uuid,integer,jsonb),
  public.calendar_import_confirm(uuid) to authenticated;

-- Preserve planner participation and progress independently of staff imports.
create or replace function public.add_calendar_ministry(p_cycle_id uuid, p_ministry_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := private.require_super_admin(); v_id uuid; v_status text;
  v_plan public.ministry_calendar_plans; v_action text;
begin
  select status into v_status from public.calendar_cycles where id = p_cycle_id for update;
  if v_status is null or v_status not in ('draft', 'open') then
    raise exception 'Ministries cannot be added to this cycle.' using errcode = 'RAR09';
  end if;
  if not exists (select 1 from public.ministries where id = p_ministry_id and active) then
    raise exception 'An active ministry is required.' using errcode = 'RAR09';
  end if;
  select * into v_plan from public.ministry_calendar_plans
    where cycle_id = p_cycle_id and ministry_id = p_ministry_id and import_key is null for update;
  if found then
    if v_plan.active then raise exception 'This ministry already participates.' using errcode = 'RAR09'; end if;
    update public.ministry_calendar_plans set active = true, removed_at = null, removed_by = null
      where id = v_plan.id returning id into v_id;
    v_action := 'calendar_plan.restored';
  else
    insert into public.ministry_calendar_plans(cycle_id, ministry_id) values (p_cycle_id, p_ministry_id) returning id into v_id;
    v_action := 'calendar_plan.created';
  end if;
  perform private.calendar_audit(v_actor, v_action, 'calendar_plan', v_id,
    jsonb_build_object('cycle_id', p_cycle_id, 'ministry_id', p_ministry_id,
      'name', (select name from public.ministries where id = p_ministry_id)));
  return v_id;
end;
$$;

create or replace function public.calendar_staff_plan_list()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_staff();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'cycle', c.name, 'ministry', m.name,
    'imported', p.import_key is not null, 'status', p.submission_status, 'revision', p.submission_revision, 'submitted_at', p.submitted_at,
    'message', p.requester_message, 'events', (select coalesce(jsonb_agg(to_jsonb(s) || jsonb_build_object(
      'reference', e.reference_code,
      'rooms', (select coalesce(jsonb_agg(r.name order by r.name), '[]'::jsonb) from public.calendar_submission_room_templates t join public.rooms r on r.id = t.room_id where t.submission_id = s.id),
      'resources', (select coalesce(jsonb_agg(jsonb_build_object('name', r.name, 'quantity', t.quantity_requested, 'notes', t.notes) order by r.name), '[]'::jsonb) from public.calendar_submission_resource_templates t join public.calendar_resources r on r.id = t.resource_id where t.submission_id = s.id),
      'ministries', (select coalesce(jsonb_agg(m.name order by m.name), '[]'::jsonb) from public.calendar_submission_ministries t join public.ministries m on m.id = t.ministry_id where t.submission_id = s.id),
      'dates', (select coalesce(jsonb_agg(jsonb_build_object('id', logical_date_id, 'start_date', local_date, 'end_date', local_end_date,
        'start_time', local_start_time, 'end_time', local_end_time) order by local_date, logical_date_id), '[]'::jsonb)
        from public.calendar_submission_dates where submission_id = s.id)
    ) order by s.start_date), '[]'::jsonb)
      from public.calendar_event_submissions s join public.calendar_events e on e.id = s.event_id
      where e.plan_id = p.id and s.plan_revision = p.submission_revision)) order by p.submitted_at desc), '[]'::jsonb)
    from public.ministry_calendar_plans p join public.calendar_cycles c on c.id = p.cycle_id
    join public.ministries m on m.id = p.ministry_id where p.active and p.submission_revision > 0);
end;
$$;

create or replace function public.calendar_planning_dashboard() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_staff();
  return (
    with conflicts as materialized (select * from private.calendar_current_conflicts()),
    conflict_events as (
      select c.fingerprint,c.classification,c.event_id as id from conflicts c
      union select c.fingerprint,c.classification,c.other_event_id from conflicts c where c.other_event_id is not null
      union select c.fingerprint,c.classification,(p.value->>'event_id')::uuid from conflicts c
        cross join lateral jsonb_array_elements(case when jsonb_typeof(c.details->'participants')='array'
          then c.details->'participants' else '[]'::jsonb end) p(value)
        where (p.value->>'event_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    ), plan_progress as (
      select p.id,p.cycle_id,m.name as ministry,p.submission_status,p.submission_revision,p.submitted_at,
        exists(select 1 from public.calendar_plan_access a where a.plan_id=p.id and a.revoked_at is null and a.expires_at>now()) as invited,
        (select count(*) from public.calendar_events e where e.plan_id=p.id and e.deleted_at is null) as events,
        (select count(*) from public.calendar_events e join public.calendar_event_commitments cm on cm.event_id=e.id and cm.state='active'
          where e.plan_id=p.id) as approved,
        (select count(distinct ce.fingerprint) from conflict_events ce join public.calendar_events e on e.id=ce.id where e.plan_id=p.id) as conflicts
      from public.ministry_calendar_plans p join public.ministries m on m.id=p.ministry_id where p.active and p.import_key is null
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',cy.id,'name',cy.name,'status',cy.status,'start_date',cy.start_date,'end_date',cy.end_date,
      'submission_deadline',cy.submission_deadline,
      'invited',(select count(*) from plan_progress p where p.cycle_id=cy.id and p.invited),
      'submitted',(select count(*) from plan_progress p where p.cycle_id=cy.id and p.submission_status='submitted'),
      'outstanding',(select count(*) from plan_progress p where p.cycle_id=cy.id and p.submission_status<>'submitted'),
      'events',(select coalesce(sum(p.events),0) from plan_progress p where p.cycle_id=cy.id),
      'approved',(select coalesce(sum(p.approved),0) from plan_progress p where p.cycle_id=cy.id),
      'changes_requested',(select count(*) from plan_progress p where p.cycle_id=cy.id and p.submission_status='changes_requested'),
      'hard_conflicts',(select count(distinct ce.fingerprint) from conflict_events ce join public.calendar_events e on e.id=ce.id
        join public.ministry_calendar_plans p on p.id=e.plan_id where p.cycle_id=cy.id and p.active and ce.classification='hard'),
      'planning_conflicts',(select count(distinct ce.fingerprint) from conflict_events ce join public.calendar_events e on e.id=ce.id
        join public.ministry_calendar_plans p on p.id=e.plan_id where p.cycle_id=cy.id and p.active and ce.classification='planning'),
      'warnings',(select count(distinct ce.fingerprint) from conflict_events ce join public.calendar_events e on e.id=ce.id
        join public.ministry_calendar_plans p on p.id=e.plan_id where p.cycle_id=cy.id and p.active and ce.classification='warning'),
      'ministries',(select coalesce(jsonb_agg(to_jsonb(p)-'cycle_id' order by p.ministry,p.id),'[]'::jsonb) from plan_progress p where p.cycle_id=cy.id)
    ) order by cy.start_date desc,cy.id),'[]'::jsonb) from public.calendar_cycles cy
  );
end;
$$;

create or replace function public.calendar_copy_prior_plan(p_source uuid,p_target uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.require_super_admin(); source_plan public.ministry_calendar_plans;
  target_plan public.ministry_calendar_plans; source_cycle public.calendar_cycles; target_cycle public.calendar_cycles;
  s public.calendar_event_submissions; new_event uuid; n integer:=0; zone text;
begin
  select c.* into target_cycle from public.calendar_cycles c join public.ministry_calendar_plans p on p.cycle_id=c.id
    where p.id=p_target for update of c;
  select * into target_plan from public.ministry_calendar_plans where id=p_target for update;
  select * into source_plan from public.ministry_calendar_plans where id=p_source;
  select * into source_cycle from public.calendar_cycles where id=source_plan.cycle_id;
  if target_plan.id is null or source_plan.id is null or p_source=p_target
    or source_plan.import_key is not null or target_plan.import_key is not null
    or not target_plan.active or target_plan.submission_status<>'draft' or target_plan.submission_revision<>0
    or target_cycle.status not in ('draft','open') or source_plan.ministry_id<>target_plan.ministry_id
    or source_plan.submission_revision=0 or source_cycle.start_date>=target_cycle.start_date then
    raise exception 'Plans cannot be copied into this cycle.' using errcode='RAR09';
  end if;
  select timezone into zone from public.app_settings where id;
  for s in select x.* from public.calendar_event_submissions x
    join public.calendar_events e on e.id=x.event_id
    where e.plan_id=source_plan.id and x.plan_revision=source_plan.submission_revision order by x.id
  loop
    new_event:=null;
    insert into public.calendar_events(plan_id,title,description,public_description,category,scope,protection,visibility,
      location_type,offsite_location,virtual_url,estimated_attendance,food_drinks_planned,setup_minutes,cleanup_minutes,
      requester_notes,copied_from_submission_id,copied_date_review_required)
    values(target_plan.id,s.title,s.description,s.public_description,s.category,s.scope,s.protection,s.visibility,
      s.location_type,s.offsite_location,s.virtual_url,s.estimated_attendance,s.food_drinks_planned,s.setup_minutes,s.cleanup_minutes,
      s.requester_notes,s.id,true) on conflict do nothing returning id into new_event;
    if new_event is not null then
      insert into public.calendar_event_schedules(event_id,kind,timezone,start_date,end_date,start_time,end_time,all_day)
        values(new_event,'one_time',zone,null,null,null,null,s.all_day);
      n:=n+1;
    end if;
  end loop;
  perform private.calendar_audit(actor,'calendar_plan.copied','calendar_plan',target_plan.id,
    jsonb_build_object('source_plan_id',source_plan.id,'copied_events',n));
  return n;
end;
$$;

-- Preserve the reviewed approval transaction and select the staff booking contact for imports.
create or replace function private.calendar_approve_initial(p_event_id uuid,p_expected_revision integer,
  p_first_name text,p_last_name text,p_phone text,p_expected_commitment uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := private.require_staff(); v_event public.calendar_events;
  v_plan public.ministry_calendar_plans; v_cycle public.calendar_cycles;
  v_submission public.calendar_event_submissions; v_contact_email text;
  v_previous public.calendar_event_commitments;
  v_commitment uuid; v_reservation uuid; v_attempt integer; v_reference text;
  v_conflict record; v_decision public.calendar_conflict_decisions; v_item record; v_bypass_used boolean := false;
begin
  -- Serialize competing approvals, including exclusive events with no room.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reserve_a_room.calendar_approval',0));
  update private.calendar_commitment_serialization set revision=revision+1 where id;
  perform 1 from public.app_settings where id for share;
  -- Lock all existing calendar participants in deterministic order. This broad
  -- first implementation favors correctness over concurrency; measure before release.
  perform 1 from public.calendar_cycles order by id for update;
  perform 1 from public.ministry_calendar_plans order by id for update;
  perform 1 from public.calendar_events order by id for update;
  -- Decision writers lock cycle/plan/event before inserting. Acquire this table
  -- lock after those rows, preserving their lock order and preventing a newer
  -- decision from superseding the one checked before this transaction finishes.
  lock table public.calendar_conflict_decisions in share mode;
  select * into v_event from public.calendar_events where id=p_event_id;
  if not found then raise exception 'Calendar event not found.' using errcode='RAR09'; end if;
  select * into v_plan from public.ministry_calendar_plans where id=v_event.plan_id;
  select * into v_cycle from public.calendar_cycles where id=v_plan.cycle_id;
  if not v_plan.active or v_plan.submission_status<>'submitted' or v_cycle.status not in ('open','review')
    or v_event.status<>'submitted' or v_event.deleted_at is not null
    or p_expected_revision is distinct from v_plan.submission_revision or v_event.revision<>p_expected_revision
    or p_expected_revision<=v_plan.resource_submission_floor then
    raise exception 'The submission changed or is no longer eligible for approval.' using errcode='RAR09';
  end if;
  select * into v_submission from public.calendar_event_submissions where event_id=p_event_id and plan_revision=p_expected_revision;
  if not found or not exists(select 1 from public.calendar_submission_occurrences where submission_id=v_submission.id) then
    raise exception 'The submission cannot be approved; refresh the calendar.' using errcode='RAR09';
  end if;
  if exists(select 1 from public.calendar_event_commitments where submission_id=v_submission.id and state in ('cancelled','replaced')) then
    raise exception 'A fresh submission is required before approving this event again.' using errcode='RAR09';
  end if;
  select * into v_previous from public.calendar_event_commitments where event_id=p_event_id and state='active' for update;
  -- A retry of the same initial approval returns the already-created result;
  -- no holds, allocations or notices are queued twice.
  if p_expected_commitment is null and v_previous.id is not null and v_previous.submission_id=v_submission.id then
    return v_previous.id;
  end if;
  if (p_expected_commitment is null and v_previous.id is not null)
    or (p_expected_commitment is not null and v_previous.id is distinct from p_expected_commitment)
    or (v_previous.id is not null and v_previous.submission_id=v_submission.id) then
    raise exception 'The existing approval changed; refresh the calendar.' using errcode='RAR09';
  end if;
  if private.calendar_submission_needs_room_contact(v_submission.id,v_previous.id) and (
    char_length(btrim(coalesce(p_first_name,''))) not between 1 and 80
    or char_length(btrim(coalesce(p_last_name,''))) not between 1 and 80
    or coalesce(p_phone,'') !~ '^\+[1-9][0-9]{6,14}$') then
    raise exception 'A valid contact name and international phone number are required for room holds.' using errcode='RAR11';
  end if;
  if v_submission.submitted_by_staff is not null then
    -- Staff who approve imported room requests provide the booking contact.
    select email into v_contact_email from public.profiles where id=v_actor;
  else
    select contact_email into v_contact_email from public.calendar_plan_access where id=v_submission.submitted_by_grant;
  end if;
  if not private.is_valid_email(v_contact_email) then raise exception 'The booking contact email is unavailable.' using errcode='RAR10'; end if;
  if v_submission.estimated_attendance>10000 then raise exception 'Attendance exceeds the reservation limit.' using errcode='RAR10'; end if;
  if not exists(select 1 from public.calendar_submission_occurrences candidate where candidate.submission_id=v_submission.id and candidate.occupancy_start>now()
    and not exists(select 1 from public.calendar_commitment_occurrence_cancellations cancelled where cancelled.commitment_id=v_previous.id
      and cancelled.logical_occurrence_id=candidate.logical_occurrence_id)) then
    raise exception 'At least one approved occurrence must start in the future.' using errcode='RAR03'; end if;
  -- A replacement may contain past dates only when they match the already
  -- approved occurrence and its room/resource requests. Historical holds stay
  -- linked to the prior immutable commitment and are never recreated.
  if exists(select 1 from public.calendar_submission_occurrences candidate where candidate.submission_id=v_submission.id
    and candidate.occupancy_start<=now() and not exists(select 1 from public.calendar_commitment_occurrence_cancellations cc
      where cc.commitment_id=v_previous.id and cc.logical_occurrence_id=candidate.logical_occurrence_id)
    and (candidate.occupancy_end>now() or v_previous.id is null or not exists (
      select 1 from public.calendar_submission_occurrences prior where prior.submission_id=v_previous.submission_id
        and prior.logical_occurrence_id=candidate.logical_occurrence_id
        and prior.start_at=candidate.start_at and prior.end_at=candidate.end_at
        and prior.occupancy_start=candidate.occupancy_start and prior.occupancy_end=candidate.occupancy_end
        and not exists ((select room_id from public.calendar_submission_room_requests where submission_occurrence_id=prior.id
          except select room_id from public.calendar_submission_room_requests where submission_occurrence_id=candidate.id)
          union all (select room_id from public.calendar_submission_room_requests where submission_occurrence_id=candidate.id
          except select room_id from public.calendar_submission_room_requests where submission_occurrence_id=prior.id))
        and not exists ((select resource_id,quantity_requested from public.calendar_submission_resource_requests where submission_occurrence_id=prior.id
          except select resource_id,quantity_requested from public.calendar_submission_resource_requests where submission_occurrence_id=candidate.id)
          union all (select resource_id,quantity_requested from public.calendar_submission_resource_requests where submission_occurrence_id=candidate.id
          except select resource_id,quantity_requested from public.calendar_submission_resource_requests where submission_occurrence_id=prior.id))
    ))) then raise exception 'Past occurrences must retain their approved room and resource details.' using errcode='RAR03'; end if;

  -- Take requested room and resource locks in stable order before evaluating
  -- operational facts and decisions. Resource allocators use the same row locks.
  perform 1 from public.rooms r where r.id in (select rr.room_id from public.calendar_submission_room_requests rr
    join public.calendar_submission_occurrences o on o.id=rr.submission_occurrence_id where o.submission_id=v_submission.id and o.occupancy_start>now()
    union select old.room_id from public.reservations old where old.calendar_commitment_id=v_previous.id and old.status='approved' and old.start_at>now())
    order by r.id for update;
  perform 1 from public.calendar_resources r where r.id in (select rr.resource_id from public.calendar_submission_resource_requests rr
    join public.calendar_submission_occurrences o on o.id=rr.submission_occurrence_id where o.submission_id=v_submission.id and o.occupancy_start>now()
    union select old.resource_id from public.calendar_resource_allocations old join public.calendar_submission_occurrences oo on oo.id=old.submission_occurrence_id
      where oo.submission_id=v_previous.submission_id and old.status='confirmed' and old.occupancy_start>now())
    order by r.id for update;
  perform 1 from private.calendar_conflict_policy where id for share;

  -- Approved on-site exclusivity is property-wide, even for events without rooms.
  if exists(select 1 from public.calendar_submission_occurrences candidate
    join public.calendar_event_commitments committed on committed.state='active' and committed.event_id<>p_event_id
    join public.calendar_event_submissions other on other.id=committed.submission_id
    join public.calendar_submission_occurrences occupied on occupied.submission_id=other.id
    where candidate.submission_id=v_submission.id and candidate.occupancy_start>now() and v_submission.location_type='church' and other.location_type='church'
      and (v_submission.protection='exclusive' or other.protection='exclusive')
      and candidate.occupancy_range && occupied.occupancy_range
      and not exists(select 1 from public.calendar_commitment_occurrence_cancellations cc where cc.commitment_id=v_previous.id and cc.logical_occurrence_id=candidate.logical_occurrence_id)
      and not exists(select 1 from public.calendar_commitment_occurrence_cancellations cc where cc.commitment_id=committed.id and cc.submission_occurrence_id=occupied.id)) then
    raise exception 'An approved exclusive on-site event overlaps this request.' using errcode='RAR09';
  end if;

  for v_conflict in select c.* from private.calendar_current_conflicts() c
    where c.ends_at>now() and (c.event_id=p_event_id or c.other_event_id=p_event_id or
      (c.conflict_type='resource_planning' and exists (select 1 from jsonb_array_elements(coalesce(c.details->'participants','[]'::jsonb)) p
        where p->>'event_id'=p_event_id::text))) loop
    if v_conflict.classification='hard' then raise exception 'Resolve current operational and policy blocks first.' using errcode='RAR09'; end if;
    select d.* into v_decision from public.calendar_conflict_decisions d where d.fingerprint=v_conflict.fingerprint
      and ((v_conflict.classification='planning' and d.decision_type='advance')
        or (v_conflict.classification='warning' and d.decision_type='acknowledge')) order by d.decision_order desc limit 1;
    if not found or (v_conflict.classification='planning' and v_decision.selected_event_id is distinct from p_event_id) then
      raise exception 'Current conflict decisions or warning acknowledgments are required.' using errcode='RAR09';
    end if;
  end loop;

  -- The checked fingerprints excluded only this event's old commitments. Retire
  -- those after checking, under the same locks, then create the replacement.
  if v_previous.id is not null then
    perform private.calendar_retire_commitment(p_event_id,v_previous.id,'Replaced by a newly approved revision','replaced');
  end if;
  insert into public.calendar_event_commitments(event_id,submission_id,approved_by)
    values(p_event_id,v_submission.id,v_actor) returning id into v_commitment;
  -- Cancellation of a logical date remains in force across an ordinary revision;
  -- an explicit future restoration workflow must be separately authorized.
  insert into public.calendar_commitment_occurrence_cancellations(commitment_id,submission_occurrence_id,logical_occurrence_id,reason,cancelled_by,cancelled_at,copied_from)
    select v_commitment,o.id,o.logical_occurrence_id,c.reason,c.cancelled_by,c.cancelled_at,c.id
    from public.calendar_commitment_occurrence_cancellations c join public.calendar_submission_occurrences o
      on o.submission_id=v_submission.id and o.logical_occurrence_id=c.logical_occurrence_id
    where c.commitment_id=v_previous.id;
  for v_item in select o.id as occurrence_id,o.occupancy_start,o.occupancy_end,rr.room_id
    from public.calendar_submission_occurrences o join public.calendar_submission_room_requests rr on rr.submission_occurrence_id=o.id
    where o.submission_id=v_submission.id and o.occupancy_start>now()
      and not exists(select 1 from public.calendar_commitment_occurrence_cancellations cc where cc.commitment_id=v_commitment and cc.submission_occurrence_id=o.id)
    order by o.id,rr.room_id loop
    -- Use the same church-local start date and room horizon as the reservation validator.
    v_bypass_used := v_bypass_used or
      (v_item.occupancy_start at time zone (select timezone from public.app_settings where id))::date
        > public.booking_horizon_date(v_item.room_id);
    v_reservation:=gen_random_uuid();
    insert into private.calendar_reservation_capabilities(transaction_id,reservation_id,submission_occurrence_id,operation)
      values(txid_current(),v_reservation,v_item.occurrence_id,'create');
    v_attempt:=0;
    loop
      v_attempt:=v_attempt+1; v_reference:=private.generate_reference_code();
      begin
        insert into public.reservations(id,reference_code,status,source,room_id,start_at,end_at,
          requester_first_name,requester_last_name,requester_email,requester_phone,ministry_id,purpose,estimated_attendance,
          approval_required_at_submission,food_drinks_allowed_at_submission,room_capacity_at_submission,
          created_by_user_id,approved_by,guest_token_hash,guest_token_seed,calendar_submission_occurrence_id,calendar_commitment_id)
        values(v_reservation,v_reference,'approved','admin',v_item.room_id,v_item.occupancy_start,v_item.occupancy_end,
          btrim(p_first_name),btrim(p_last_name),lower(btrim(v_contact_email)),p_phone,v_plan.ministry_id,v_submission.title,v_submission.estimated_attendance,
          false,false,0,v_actor,v_actor,sha256(uuid_send(gen_random_uuid())),uuid_send(gen_random_uuid()),v_item.occurrence_id,v_commitment);
        exit;
      exception when unique_violation then if v_attempt>=5 then raise; end if; end;
    end loop;
    delete from private.calendar_reservation_capabilities where transaction_id=txid_current() and reservation_id=v_reservation and operation='create';
  end loop;
  for v_item in select o.id as occurrence_id,rr.resource_id from public.calendar_submission_occurrences o
    join public.calendar_submission_resource_requests rr on rr.submission_occurrence_id=o.id
    where o.submission_id=v_submission.id and o.occupancy_start>now()
      and not exists(select 1 from public.calendar_commitment_occurrence_cancellations cc where cc.commitment_id=v_commitment and cc.submission_occurrence_id=o.id)
    order by o.id,rr.resource_id loop
    perform private.calendar_allocate_resource(v_item.occurrence_id,v_item.resource_id);
  end loop;
  perform private.calendar_audit(v_actor,'calendar_event.approved','calendar_event',p_event_id,
    jsonb_build_object('commitment_id',v_commitment,'submission_id',v_submission.id,'revision',p_expected_revision,
      'bypass_advance_horizon_used',v_bypass_used));
  perform private.queue_calendar_event_notice(v_commitment,
    case when v_previous.id is null then 'approved' else 'replaced' end,v_actor,null);
  return v_commitment;
end;
$$;
