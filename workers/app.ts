import { createRequestHandler } from "react-router";
import { createAppLoadContext } from "~/lib/appContext";
import { KVCache } from "~/lib/kvCache";
import { getDb } from "~/lib/db";
import { Measurer } from "~/lib/measurer";
import { pageCacheKey, shouldStorePageCache } from "~/lib/pageCache";
import { withUnindexedRobots } from "~/lib/seo/unindexed";
import {
  indexNowKeyFromEnv,
  matchIndexNowKeyResponse,
} from "~/lib/seo/indexnow";
import { clanekRolloutFromEnv } from "~/lib/clanekRollout";

const loadServerBuild = () => import("virtual:react-router/server-build");
const requestHandler = createRequestHandler(
  loadServerBuild,
  import.meta.env.MODE,
);

export default {
  async fetch(request, env, ctx) {
    const cache = await caches.open("custom:vidik-page-cache");

    const url = new URL(request.url);
    if (request.method === "GET") {
      const indexNowResponse = matchIndexNowKeyResponse(
        url.pathname,
        indexNowKeyFromEnv(env),
      );
      if (indexNowResponse) return indexNowResponse;
    }
    // Likes include the current reader's state.
    const privateLikes = url.pathname
      .toLowerCase()
      .startsWith("/api/utrinki/vsecki/");
    const skipCache =
      request.method !== "GET" ||
      url.pathname.startsWith("/dev") ||
      privateLikes;
    const { assets } = await loadServerBuild();
    const cacheKey = pageCacheKey(
      request.url,
      assets.version,
      clanekRolloutFromEnv(env),
    );
    let response = skipCache ? undefined : await cache.match(cacheKey);

    if (!response) {
      const db = await getDb(env.HYPERDRIVE.connectionString);
      const kvCache = new KVCache(env.VIDIK_CACHE, ctx);
      const measurer = new Measurer();
      response = await requestHandler(
        request,
        createAppLoadContext({
          cloudflare: { env, ctx },
          db,
          kvCache,
          measurer,
        }),
      );
      // Document redirects return before entry.server renders the response.
      if (response.status === 301) {
        measurer.appendServerTimingHeaders(response.headers);
      }
      const cacheControl = response.headers.get("Cache-Control");
      if (privateLikes) {
        response.headers.set("Cache-Control", "private, no-store");
      } else if (
        cacheControl === null ||
        (import.meta.env.DEV && !/\bno-store\b/i.test(cacheControl))
      ) {
        response.headers.set(
          "Cache-Control",
          "public, max-age=0, must-revalidate",
        );
      }
      response = withUnindexedRobots(response, url.pathname);
      if (!skipCache && shouldStorePageCache(url.pathname, response.headers)) {
        ctx.waitUntil(cache.put(cacheKey, response.clone()));
      }
    } else {
      response = withUnindexedRobots(response, url.pathname);
    }

    return response;
  },
} satisfies ExportedHandler<Env>;
