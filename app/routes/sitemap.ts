import { href } from "react-router";
import { xml } from "remix-utils/responses";
import { sql } from "drizzle-orm";
import type { Route } from "./+types/sitemap";
import { Sitemap } from "~/lib/seo/sitemap";
import { SITE_URL } from "~/lib/seo";
import { config } from "~/config";
import type { CacheMeta } from "~/routes/api/populate-cache";
import { LAST_UPDATED as PRIVACY_LAST_UPDATED } from "~/routes/privacy-policy";
import { LAST_UPDATED as METHODOLOGY_LAST_UPDATED } from "~/components/metodologija/content";
import { getAppContext } from "~/lib/appContext";
import { META_CACHE_KEY } from "~/lib/kvCache/keys";
import { article, story, storyArticle, storySummary } from "~/drizzle/schema";
import { recentStoriesFilter } from "~/lib/services/storyRanking";

/**
 * Every story in the last 3 days enters the sitemap so fresh breaking and
 * niche local stories are discovered during their Day 0–1 peak window.
 * Beyond 3 days (days 4–14), keep only multi-source or summarized stories to
 * focus crawl budget on pages with differentiated aggregation value.
 */
export const SITEMAP_FRESH_DAYS = 3;

export function storySitemapPriority(providerCount: number): number {
  if (providerCount >= 4) return 0.9;
  if (providerCount >= 2) return 0.8;
  return 0.6;
}

export async function loader({ context }: Route.LoaderArgs) {
  const { kvCache, db } = getAppContext(context);

  const meta = await kvCache.get<CacheMeta>(META_CACHE_KEY);
  const lastmod = meta?.lastUpdated ? new Date(meta.lastUpdated) : undefined;

  const origin = new URL(SITE_URL);
  const sitemap = new Sitemap();

  sitemap.append(new URL(href("/"), origin), { lastmod, priority: 1.0 });
  sitemap.append(new URL(href("/utrinki"), origin), {
    lastmod,
    priority: 0.8,
  });
  sitemap.append(new URL(href("/spregledano"), origin), {
    lastmod,
    priority: 0.8,
  });

  for (const category of config.categories) {
    sitemap.append(
      new URL(href("/:category", { category: category.key }), origin),
      { lastmod, priority: 0.8 },
    );
  }

  sitemap.append(new URL(href("/lokalne-volitve-2026"), origin), {
    lastmod,
    priority: 0.8,
  });
  sitemap.append(new URL(href("/mediji"), origin), {
    lastmod,
    priority: 0.8,
  });
  sitemap.append(new URL(href("/metodologija"), origin), {
    lastmod: METHODOLOGY_LAST_UPDATED,
    priority: 0.7,
  });
  sitemap.append(new URL(href("/kontakt"), origin), {
    lastmod,
    priority: 0.5,
  });
  sitemap.append(new URL(href("/politika-zasebnosti"), origin), {
    lastmod: PRIVACY_LAST_UPDATED,
    priority: 0.3,
  });

  const providers = await db.query.newsProvider.findMany({
    columns: { key: true },
  });

  for (const provider of providers) {
    sitemap.append(
      new URL(
        href("/medij/:providerKey", { providerKey: provider.key }),
        origin,
      ),
      { lastmod, priority: 0.7 },
    );
  }

  // Same 14-day window the home and category listings rank from, pruned past
  // SITEMAP_FRESH_DAYS to multi-source or summarized stories and ordered
  // multi-source + newest first so crawlers prioritize highest-value stories.
  const stories = await db.execute<{
    id: number;
    last_modified: string;
    provider_count: number;
  }>(sql`
    WITH recent AS (
      SELECT
        ${story.id} AS id,
        ${story.lastArticlePublishedAt} AS last_article_published_at
      FROM ${story}
      WHERE ${recentStoriesFilter}
        AND ${story}."merged_into_story_id" IS NULL
        AND btrim(${story.title}) <> ''
    ),
    coverage AS (
      SELECT
        ${storyArticle.storyId} AS story_id,
        count(DISTINCT ${article.newsProviderKey})::int AS provider_count
      FROM recent
      JOIN ${storyArticle} ON ${storyArticle.storyId} = recent.id
      JOIN ${article} ON ${article.id} = ${storyArticle.articleId}
      GROUP BY ${storyArticle.storyId}
    ),
    summaries AS (
      SELECT
        ${storySummary.storyId} AS story_id,
        max(${storySummary.createdAt}) AS summary_at
      FROM recent
      JOIN ${storySummary} ON ${storySummary.storyId} = recent.id
      GROUP BY ${storySummary.storyId}
    )
    SELECT
      recent.id AS id,
      GREATEST(
        recent.last_article_published_at,
        COALESCE(summaries.summary_at, recent.last_article_published_at)
      ) AS last_modified,
      coverage.provider_count AS provider_count
    FROM recent
    JOIN coverage ON coverage.story_id = recent.id
    LEFT JOIN summaries ON summaries.story_id = recent.id
    WHERE recent.last_article_published_at > now() - make_interval(days => ${SITEMAP_FRESH_DAYS})
       OR coverage.provider_count >= 2
       OR summaries.story_id IS NOT NULL
    ORDER BY
      (coverage.provider_count >= 2) DESC,
      last_modified DESC
  `);

  for (const row of stories.rows) {
    sitemap.append(
      new URL(href("/zgodba/:storyId", { storyId: String(row.id) }), origin),
      {
        lastmod: new Date(row.last_modified),
        priority: storySitemapPriority(Number(row.provider_count ?? 1)),
      },
    );
  }

  return xml(sitemap.toString(), {
    headers: {
      "Cache-Control": "public, max-age=300, s-maxage=300",
    },
  });
}
