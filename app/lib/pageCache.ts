import { matchRoutes } from "react-router";
import type { ClanekRollout } from "~/lib/clanekRollout";

const legacyRoutes = [{ path: "/:category/clanek/:articleId" }];

/**
 * The Worker page cache stores whatever `cache.put` accepts.
 * `Cache-Control` (`max-age` / `s-maxage`) is the freshness window, including
 * the 10 second degraded clanek response. `no-store` is not stored: `cache.put`
 * rejects it. `/dev` stays out of the cache entirely.
 */
export function shouldStorePageCache(
  pathname: string,
  headers: Pick<Headers, "get">,
): boolean {
  if (pathname.startsWith("/dev")) return false;
  const cacheControl = headers.get("Cache-Control") ?? "";
  if (/\bno-store\b/i.test(cacheControl)) return false;
  return true;
}

/**
 * Cache key for a page. Includes the build's asset version: cached HTML links
 * hashed `/assets/*` files, and a deploy deletes the previous build's files.
 * Keyed by URL alone, a page cached before a deploy would be served afterwards
 * with CSS and JS that 404. A new version starts with an empty cache.
 */
export function pageCacheKey(
  url: string,
  assetsVersion: string,
  clanekRollout?: ClanekRollout,
): string {
  const key = new URL(url);
  // Config-only deploys can reuse the same assets. Legacy pages and their .data
  // responses still need a fresh key when the rollout changes.
  const pathname = key.pathname.replace(/(?:\/_)?\.data$/, "");
  const version =
    clanekRollout && matchRoutes(legacyRoutes, pathname)
      ? `${assetsVersion}:clanek:${clanekRollout.percent}:${clanekRollout.scope}`
      : assetsVersion;
  key.searchParams.set("__build", version);
  return key.toString();
}
