import type { Route } from "./+types/referendum";
import { getAppContext } from "~/lib/appContext";
import { UNINDEXED_ROBOTS } from "~/lib/seo/unindexed";
import {
  REFERENDUM_COVERAGE_CACHE_KEY as COVERAGE_KEY,
  REFERENDUM_RESULTS_CACHE_KEY as RESULTS_KEY,
} from "~/lib/kvCache/keys";
import {
  fetchReferendumCoverage,
  fetchReferendumResults,
  type ReferendumData,
} from "~/lib/services/referendum";

/**
 * GET: live DVK figures plus how outlets cover the ZIURS referendum. Read by
 * the home strip on the client, so the cached home page never freezes them.
 */
export async function loader({ context }: Route.LoaderArgs) {
  const { db, kvCache } = getAppContext(context);
  const [results, coverage] = await Promise.all([
    // KV's minimum TTL is 60 s.
    kvCache
      .cached(fetchReferendumResults, { key: RESULTS_KEY, expirationTtl: 60 })
      .catch((error: unknown) => {
        console.error("DVK referendum feed failed", error);
        return null;
      }),
    kvCache
      .cached(() => fetchReferendumCoverage(db), {
        key: COVERAGE_KEY,
        expirationTtl: 15 * 60,
      })
      .catch((error: unknown) => {
        console.error("Referendum coverage failed", error);
        return null;
      }),
  ]);
  const body: ReferendumData = { results, coverage };
  return Response.json(body, {
    headers: {
      "X-Robots-Tag": UNINDEXED_ROBOTS,
      "Cache-Control": "max-age=60, s-maxage=60",
    },
  });
}
