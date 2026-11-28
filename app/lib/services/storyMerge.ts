import { sql } from "drizzle-orm";
import { story, storyArticle } from "~/drizzle/schema";
import type { Database } from "~/lib/db";

/** Merge chains longer than this are treated as broken rather than followed. */
export const MAX_MERGE_HOPS = 10;

/**
 * The live story a merged story now lives in, following chains (A → B → C
 * gives C), or null when there is none to send a reader to: `storyId` was not
 * merged, the chain loops or runs past `MAX_MERGE_HOPS`, or the final story has
 * no members. `merged_into_story_id` is owned by the scraper and not in the
 * pulled schema, hence raw SQL.
 */
export async function resolveMergedStoryId(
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
    WHERE chain.hops > 0
      AND chain.next_id IS NULL
      AND EXISTS (
        SELECT 1 FROM ${storyArticle} WHERE ${storyArticle.storyId} = chain.id
      )
    LIMIT 1
  `);
  return mergeTarget(result.rows[0]?.id, storyId);
}

/** Row value → redirect target. Never redirects a story to itself. */
export function mergeTarget(value: unknown, storyId: number): number | null {
  if (value == null) return null;
  const target = Number(value);
  return Number.isSafeInteger(target) && target !== storyId ? target : null;
}
