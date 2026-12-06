import { getAppContext } from "~/lib/appContext";
import { homeCacheKey } from "~/lib/kvCache/keys";
import { buildRssItems, rssFeedXml } from "~/lib/seo/rss";
import { fetchHomeArticlesData } from "~/lib/services/storyRanking";
import { storyRankOrderFromEnv } from "~/lib/storyRankOrder";
import { config } from "~/config";
import type { Route } from "./+types/rss";

export async function loader({ context }: Route.LoaderArgs) {
  const { db, kvCache, cloudflare } = getAppContext(context);
  const storyRankOrder = storyRankOrderFromEnv(cloudflare.env);

  const feedData = await kvCache.cached(
    () => fetchHomeArticlesData({ db, storyRankOrder }),
    {
      key: homeCacheKey(storyRankOrder),
      expirationTtl: 10 * 60,
    },
  );

  const lists = [
    feedData.home,
    ...(feedData.blindspots
      ? [feedData.blindspots.left, feedData.blindspots.right]
      : []),
    ...config.categories.map((c) => feedData[c.key]),
  ];

  const items = buildRssItems(lists, 40);
  const newestMs = items.reduce(
    (max, item) => Math.max(max, item.pubDate.getTime()),
    0,
  );
  const body = rssFeedXml({
    items,
    lastBuildDate: newestMs > 0 ? new Date(newestMs) : new Date(),
  });

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=300",
    },
  });
}
