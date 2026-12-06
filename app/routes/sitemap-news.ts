import { href } from "react-router";
import { xml } from "remix-utils/responses";
import { sql } from "drizzle-orm";
import type { Route } from "./+types/sitemap-news";
import { newsSitemapXml } from "~/lib/seo/sitemap";
import { cleanSeoText } from "~/lib/seo/story";
import { SITE_NAME, SITE_URL } from "~/lib/seo";
import { getAppContext } from "~/lib/appContext";
import { story, storyArticle, storySummary } from "~/drizzle/schema";

/** Google News only reads entries first published in the last two days. */
const NEWS_WINDOW_HOURS = 48;
const NEWS_MAX_URLS = 1000;

export async function loader({ context }: Route.LoaderArgs) {
  const { db } = getAppContext(context);

  // Merged stories redirect, and their memberships are cleared: both checks
  // keep them out. The title is the newest summary headline the page shows.
  const rows = await db.execute<{
    id: number;
    created_at: string;
    title: string;
  }>(sql`
    SELECT
      ${story.id} AS id,
      ${story.createdAt} AS created_at,
      COALESCE(
        (
          SELECT ${storySummary.title} FROM ${storySummary}
          WHERE ${storySummary.storyId} = ${story.id}
          ORDER BY ${storySummary.id} DESC
          LIMIT 1
        ),
        ${story.title}
      ) AS title
    FROM ${story}
    WHERE ${story.createdAt} > now() - make_interval(hours => ${NEWS_WINDOW_HOURS})
      AND ${story}."merged_into_story_id" IS NULL
      AND btrim(${story.title}) <> ''
      AND EXISTS (
        SELECT 1 FROM ${storyArticle} WHERE ${storyArticle.storyId} = ${story.id}
      )
    ORDER BY ${story.createdAt} DESC
    LIMIT ${NEWS_MAX_URLS}
  `);

  const origin = new URL(SITE_URL);
  const body = newsSitemapXml(
    rows.rows.flatMap((row) => {
      const title = cleanSeoText(row.title);
      if (!title) return [];
      return [
        {
          loc: new URL(
            href("/zgodba/:storyId", { storyId: String(row.id) }),
            origin,
          ),
          title,
          publicationDate: new Date(row.created_at),
        },
      ];
    }),
    { name: SITE_NAME, language: "sl" },
  );

  return xml(body, {
    headers: {
      "Cache-Control": "public, max-age=300, s-maxage=300",
    },
  });
}
