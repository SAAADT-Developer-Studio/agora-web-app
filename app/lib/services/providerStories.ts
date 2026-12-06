import { sql } from "drizzle-orm";
import { article, story, storyArticle, storySummary } from "~/drizzle/schema";
import type { Database } from "~/lib/db";
import { cleanSeoText } from "~/lib/seo/story";
import { STORY_WINDOW_DAYS } from "~/lib/services/storyRanking";

export type ProviderRecentStory = {
  id: number;
  to: `/zgodba/${number}`;
  title: string;
  imageUrl: string | null;
  providerCount: number;
  articleCount: number;
  lastPublishedAt: string;
};

export const PROVIDER_STORIES_TTL_SECONDS = 10 * 60;

/**
 * Top recent non-merged stories covered by a given outlet within the active
 * 14-day window. Uses `ix_article_published_at_news_provider_key` and
 * `uq_story_article_article_id`.
 */
export async function fetchProviderRecentStories(
  db: Database,
  providerKey: string,
  limit = 6,
): Promise<ProviderRecentStory[]> {
  const result = await db.execute<{
    id: number;
    title: string;
    last_article_published_at: string;
    image_url: string | null;
    provider_count: number;
    article_count: number;
  }>(sql`
    WITH outlet_stories AS (
      SELECT DISTINCT ${storyArticle.storyId} AS story_id
      FROM ${article}
      JOIN ${storyArticle} ON ${storyArticle.articleId} = ${article.id}
      WHERE ${article.newsProviderKey} = ${providerKey}
        AND ${article.publishedAt} > now() - make_interval(days => ${STORY_WINDOW_DAYS})
    ),
    top_stories AS (
      SELECT
        ${story.id} AS id,
        ${story.title} AS story_title,
        ${story.lastArticlePublishedAt} AS last_article_published_at
      FROM outlet_stories
      JOIN ${story} ON ${story.id} = outlet_stories.story_id
      WHERE ${story}."merged_into_story_id" IS NULL
        AND btrim(${story.title}) <> ''
      ORDER BY ${story.lastArticlePublishedAt} DESC
      LIMIT ${limit}
    )
    SELECT
      ts.id AS id,
      COALESCE(
        (
          SELECT ${storySummary.title}
          FROM ${storySummary}
          WHERE ${storySummary.storyId} = ts.id
          ORDER BY ${storySummary.id} DESC
          LIMIT 1
        ),
        ts.story_title
      ) AS title,
      ts.last_article_published_at AS last_article_published_at,
      (
        SELECT a.image_urls[1]
        FROM ${storyArticle} sa
        JOIN ${article} a ON a.id = sa.article_id
        WHERE sa.story_id = ts.id
          AND a.image_urls IS NOT NULL
          AND array_length(a.image_urls, 1) > 0
          AND a.image_urls[1] ~ '^https?://'
        ORDER BY (a.news_provider_key = ${providerKey}) DESC, a.published_at DESC
        LIMIT 1
      ) AS image_url,
      (
        SELECT count(DISTINCT a.news_provider_key)::int
        FROM ${storyArticle} sa
        JOIN ${article} a ON a.id = sa.article_id
        WHERE sa.story_id = ts.id
      ) AS provider_count,
      (
        SELECT count(*)::int
        FROM ${storyArticle} sa
        WHERE sa.story_id = ts.id
      ) AS article_count
    FROM top_stories ts
    ORDER BY ts.last_article_published_at DESC
  `);

  return result.rows.map((row) => ({
    id: Number(row.id),
    to: `/zgodba/${Number(row.id)}`,
    title: cleanSeoText(row.title),
    imageUrl:
      typeof row.image_url === "string" && /^https?:\/\//.test(row.image_url)
        ? row.image_url
        : null,
    providerCount: Number(row.provider_count ?? 1),
    articleCount: Number(row.article_count ?? 1),
    lastPublishedAt: new Date(row.last_article_published_at).toISOString(),
  }));
}
