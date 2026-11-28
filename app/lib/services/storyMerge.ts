import { sql } from "drizzle-orm";
import { story, storyArticle } from "~/drizzle/schema";
import type { Database } from "~/lib/db";

/** Merge chains longer than this are treated as broken rather than followed. */
export const MAX_MERGE_HOPS = 10;

/** The original story or its final survivor, provided it still has articles. */
export async function resolveLiveStoryId(
  db: Database,
  storyId: number,
): Promise<number | null> {
  const result = await db.execute<{ id: number }>(sql`
    WITH RECURSIVE chain AS (
      SELECT ${story.id} AS id, ${story}."merged_into_story_id" AS next_id, 0 AS hops
      FROM ${story}
      WHERE ${story.id} = ${storyId}
      UNION ALL
      SELECT ${story.id}, ${story}."merged_into_story_id", chain.hops + 1
      FROM ${story}
      JOIN chain ON ${story.id} = chain.next_id
      WHERE chain.hops < ${MAX_MERGE_HOPS}
    )
    SELECT chain.id FROM chain
    WHERE chain.next_id IS NULL
      AND EXISTS (
        SELECT 1 FROM ${storyArticle} WHERE ${storyArticle.storyId} = chain.id
      )
    LIMIT 1
  `);
  return result.rows[0]?.id ?? null;
}

/** The final survivor of a merge chain. An unmerged story has no redirect. */
export async function resolveMergedStoryId(
  db: Database,
  storyId: number,
): Promise<number | null> {
  return mergeTarget(await resolveLiveStoryId(db, storyId), storyId);
}

/** Row value → redirect target. Never redirects a story to itself. */
export function mergeTarget(value: unknown, storyId: number): number | null {
  if (value == null) return null;
  const target = Number(value);
  return Number.isSafeInteger(target) && target !== storyId ? target : null;
}

/** Absorbed story ids keyed by the survivor they end on. */
export function groupMergedFrom(
  rows: readonly { id: number; survivor: number }[],
): Map<number, number[]> {
  const grouped = new Map<number, number[]>();
  for (const row of rows) {
    if (!Number.isSafeInteger(row.id) || !Number.isSafeInteger(row.survivor)) {
      continue;
    }
    if (row.id === row.survivor) continue;
    const list = grouped.get(row.survivor) ?? [];
    if (!list.includes(row.id)) list.push(row.id);
    grouped.set(row.survivor, list);
  }
  return grouped;
}

/**
 * Story ids that merge into `survivorIds`, following the chain the story
 * page uses. The survivor itself is not included.
 */
export async function mergedPredecessorIds(
  db: Database,
  survivorIds: readonly number[],
): Promise<Map<number, number[]>> {
  const ids = survivorIds.filter((id) => Number.isSafeInteger(id));
  if (ids.length === 0) return new Map();
  const result = await db.execute<{ id: number; survivor: number }>(sql`
    WITH RECURSIVE inbound AS (
      SELECT ${story.id} AS id,
             ${story}."merged_into_story_id" AS survivor,
             1 AS hops
      FROM ${story}
      WHERE ${story}."merged_into_story_id" IN (${sql.join(
        ids.map((id) => sql`${id}`),
        sql`, `,
      )})
      UNION ALL
      SELECT ${story.id}, inbound.survivor, inbound.hops + 1
      FROM ${story}
      JOIN inbound ON ${story}."merged_into_story_id" = inbound.id
      WHERE inbound.hops < ${MAX_MERGE_HOPS}
    )
    SELECT inbound.id AS id, inbound.survivor AS survivor
    FROM inbound
  `);
  return groupMergedFrom(result.rows);
}
