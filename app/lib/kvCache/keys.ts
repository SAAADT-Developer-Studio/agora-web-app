import type { CategoryKeyValue } from "~/config";

// https://egghead.io/blog/using-branded-types-in-typescript
export type CacheKey = string & { __cacheKeyBrand: never };

/** Story-ranked home feed. Bump the prefix when the cached `ArticleType` shape or link target changes. */
export const HOME_CACHE_KEY = "data:story:home" as CacheKey;
export const META_CACHE_KEY = "meta" as CacheKey;

/**
 * Distinct from the formula keys so turning `STORY_RANK_ORDER` on or off
 * does not keep serving the other ordering until the previous TTL expires.
 */
const OBSERVED_RANK_CACHE_SUFFIX = ":observed-rank";

function cacheKeyForOrder(base: string, storyRankOrder: boolean): CacheKey {
  if (!storyRankOrder) return base as CacheKey;
  return `${base}${OBSERVED_RANK_CACHE_SUFFIX}` as CacheKey;
}

export function homeCacheKey(storyRankOrder = false): CacheKey {
  return cacheKeyForOrder(HOME_CACHE_KEY, storyRankOrder);
}

export function getCategoryCacheKey(
  category: CategoryKeyValue,
  storyRankOrder = false,
): CacheKey {
  return cacheKeyForOrder(`data:story:category:${category}`, storyRankOrder);
}

/** One page of the `/utrinki` reel. */
export function utrinkiCacheKey(
  category: string,
  page: number,
  storyRankOrder = false,
): CacheKey {
  return cacheKeyForOrder(
    `data:story:utrinki:v2:${category}:${page}`,
    storyRankOrder,
  );
}

/** `/mediji` outlet landscape. Bump the version when `MediaLandscape` changes shape. */
export const MEDIA_LANDSCAPE_CACHE_KEY = "data:media-landscape:v2" as CacheKey;

/** `/spregledano` full blindspot listing. */
export function blindspotsCacheKey(storyRankOrder = false): CacheKey {
  return cacheKeyForOrder("data:story:blindspots:v1", storyRankOrder);
}

/** Recent stories covered by a single outlet on `/medij/:providerKey`. */
export function providerStoriesCacheKey(providerKey: string): CacheKey {
  return `data:provider-stories:v1:${providerKey}` as CacheKey;
}

/** `/lokalne-volitve-2026` coverage. Bump the version when `ElectionCoverage` changes shape. */
export const ELECTION_CACHE_KEY = "data:volitve:lokalne-2026:v3" as CacheKey;

/** ZIURS referendum: DVK live figures (60 s) and coverage (15 min). */
export const REFERENDUM_RESULTS_CACHE_KEY =
  "data:referendum:ziurs:results:v1" as CacheKey;
export const REFERENDUM_COVERAGE_CACHE_KEY =
  "data:referendum:ziurs:coverage:v1" as CacheKey;

/** Deterministic query embedding for `/iskanje` (30-day TTL). */
export function searchEmbeddingCacheKey(queryHash: string): CacheKey {
  return `data:search:emb:v1:${queryHash}` as CacheKey;
}

/** Hydrated `/iskanje` results for a normalized query + sort (short TTL). */
export function searchResultsCacheKey(
  queryHash: string,
  newest: boolean,
): CacheKey {
  return `data:search:res:v1:${newest ? "new" : "rel"}:${queryHash}` as CacheKey;
}
