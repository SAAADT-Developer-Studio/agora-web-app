import { href } from "react-router";
import { sql } from "drizzle-orm";
import { categories, getCategory, isCategoryKey } from "~/config";
import {
  article,
  articleCluster,
  clusterV2,
  storyArticle,
} from "~/drizzle/schema";
import {
  articleClusterWhere,
  parseArticleClusterKey,
} from "~/lib/articleClusterLookup";
import type { ClanekRollout } from "~/lib/clanekRollout";
import type { Database } from "~/lib/db";
import { resolveLiveStoryId } from "~/lib/services/storyMerge";

type ClanekMapping = {
  story_id: number | null;
  category: string | null;
  resolution: "one_story" | "majority" | "no_story";
};

/** The scraper owns the mapping table. Both lookup columns have unique indexes. */
async function lookupMapping(db: Database, articleId: string) {
  const key = parseArticleClusterKey(articleId);
  const where =
    key.kind === "id" ? sql`cluster_id = ${key.id}` : sql`slug = ${key.slug}`;
  const result = await db.execute<ClanekMapping>(sql`
    SELECT story_id, category, resolution FROM clanek_story_map WHERE ${where}
  `);
  return result.rows[0];
}

/** Read one cluster when the backfill has not written its mapping yet. */
async function lookupUnmappedCluster(db: Database, articleId: string) {
  const categoryKeys = sql.join(
    categories.map(({ key }) => sql`${key}`),
    sql`, `,
  );
  const result = await db.execute<ClanekMapping>(sql`
    WITH cluster AS (
      SELECT ${clusterV2.id} AS id FROM ${clusterV2}
      WHERE ${articleClusterWhere(articleId)}
    ), members AS (
      SELECT ${article.id} AS article_id, ${article.publishedAt} AS published_at,
             ${article.categories} AS categories, ${storyArticle.storyId} AS story_id
      FROM cluster
      JOIN ${articleCluster} ON ${articleCluster.clusterId} = cluster.id
      JOIN ${article} ON ${article.id} = ${articleCluster.articleId}
      LEFT JOIN ${storyArticle} ON ${storyArticle.articleId} = ${article.id}
    ), top_story AS (
      SELECT story_id, count(*) OVER () AS story_count
      FROM members WHERE story_id IS NOT NULL
      GROUP BY story_id
      ORDER BY count(DISTINCT article_id) DESC, max(published_at) DESC, story_id
      LIMIT 1
    )
    SELECT top_story.story_id,
           CASE
             WHEN top_story.story_id IS NULL THEN 'no_story'
             WHEN top_story.story_count = 1 THEN 'one_story'
             ELSE 'majority'
           END AS resolution,
           (SELECT lower(cat.value)
            FROM members
            CROSS JOIN LATERAL unnest(members.categories) WITH ORDINALITY AS cat(value, ord)
            WHERE lower(cat.value) IN (${categoryKeys})
            ORDER BY published_at DESC NULLS LAST, article_id DESC, cat.ord
            LIMIT 1) AS category
    FROM cluster LEFT JOIN top_story ON true
  `);
  return result.rows[0];
}

export async function resolveClanekRedirect(
  db: Database,
  articleId: string,
  requestedCategory: string,
  scope: ClanekRollout["scope"],
): Promise<string | null> {
  const mapping =
    (await lookupMapping(db, articleId)) ??
    (await lookupUnmappedCluster(db, articleId));
  if (!mapping) return null;

  if (
    mapping.story_id !== null &&
    (mapping.resolution === "one_story" || scope !== "one_story")
  ) {
    const target = await resolveLiveStoryId(db, mapping.story_id);
    if (target !== null)
      return href("/zgodba/:storyId", { storyId: String(target) });
  }

  if (scope !== "all") return null;
  if (mapping.category && isCategoryKey(mapping.category))
    return getCategory(mapping.category).path;
  if (isCategoryKey(requestedCategory))
    return getCategory(requestedCategory).path;
  return "/";
}
