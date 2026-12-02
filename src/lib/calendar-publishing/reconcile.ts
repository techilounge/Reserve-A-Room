import { z } from "zod";

const event = z.object({
  id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  slug: z.string(),
  author: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  title: z.string(),
  start_date: z.string(),
  end_date: z.string(),
  timezone: z.string(),
  all_day: z.boolean(),
});

type Expected = Omit<z.infer<typeof event>, "id">;

/** Only a positive, unique match in a fully obtained collection resolves a lost response. */
export function recoverWordPressCreate(expected: Expected, candidates: unknown[], complete: boolean): number | null {
  if (!complete) return null;
  const correlated = candidates.filter(candidate => {
    if (!candidate || typeof candidate !== "object" || !("slug" in candidate) || typeof candidate.slug !== "string") return true;
    // WordPress suffixes the slug when a repeated create has already occurred.
    const suffix = candidate.slug.slice(expected.slug.length + 1);
    return candidate.slug === expected.slug || (candidate.slug.startsWith(`${expected.slug}-`) && /^\d+$/.test(suffix));
  });
  if (correlated.length !== 1) return null;
  const parsed = event.safeParse(correlated[0]);
  if (!parsed.success) return null;
  const { id, ...candidate } = parsed.data;
  return (Object.keys(expected) as (keyof Expected)[]).every(key => expected[key] === candidate[key]) ? id : null;
}
