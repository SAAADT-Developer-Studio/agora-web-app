import { sql } from "drizzle-orm";
import { getCategory, isCategoryKey, type CategoryKeyValue } from "~/config";
import type { Database } from "~/lib/db";
import type { KVCache } from "~/lib/kvCache";
import {
  searchEmbeddingCacheKey,
  searchResultsCacheKey,
} from "~/lib/kvCache/keys";
import { storyRowUpdatedAt } from "~/lib/storyUpdatedAt";
import { biasPercents, countBiasSides } from "~/lib/utrinki/bias";
import { coverageLabel, type UtrinkiBias } from "~/lib/utrinki/model";
import { biasSide } from "~/utils/biasSide";
import { getCarouselArticleIds } from "~/utils/getCarouselArticleIds";
import { parseStoryBullets } from "~/utils/storySummary";

/**
 * Hybrid article search for `/iskanje`, grouped into stories and hydrated in a
 * single SQL statement.
 *
 * Two rankings of story articles, fused with reciprocal rank fusion:
 * - words: `to_tsvector('simple', fold(title || summary))` against a prefix query,
 * - meaning: cosine distance between `article.embedding` (as halfvec) and the
 *   query embedded with the scraper's model (OpenAI text-embedding-3-small, 768 dims).
 *
 * Both run on expression indexes owned by the agora repo
 * (`ix_article_search_tsv_folded`, `ix_article_embedding_hnsw`). The expressions below
 * must match those index definitions exactly or Postgres scans 338k rows.
 */

/** Predicate of both partial indexes; every story article is newer. */
const INDEX_SINCE = "2026-09-01";

export const SEARCH_QUERY_MAX = 120;
const WORDS_CANDIDATE_LIMIT = 250;
const PER_SIDE = 80;
/**
 * HNSW returns at most `hnsw.ef_search` (default 40) rows per scan. The
 * partial index holds almost only story articles, so no tuning is needed.
 */
const VECTOR_LIMIT = 40;
const RRF_K = 60;
const STORY_LIMIT = 24;
/** Relevance halves for a story whose latest article is this old. */
const RECENCY_HALF_SECONDS = 30 * 24 * 60 * 60;
/** Nearest neighbours further than this are noise, not "related". */
const MAX_COSINE_DISTANCE = 0.62;
const EMBEDDING_DIMS = 768;

/** Deterministic embeddings can live in KV for 30 days. */
export const SEARCH_EMBEDDING_TTL_SECONDS = 60 * 60 * 24 * 30;
/** Search results stay warm globally across POPs for 5 minutes. */
export const SEARCH_RESULTS_TTL_SECONDS = 60 * 5;
/** In-isolate hot cache TTL for search results (ms). */
const LOCAL_RESULTS_TTL_MS = 60 * 1000;
const LOCAL_EMBEDDING_CACHE_MAX = 256;
const LOCAL_RESULTS_CACHE_MAX = 128;

export type SearchMatch = {
  id: number;
  title: string;
  providerName: string;
  side: ReturnType<typeof biasSide>;
};

export type SearchResult = {
  id: number;
  title: string;
  summary: string;
  categoryLabel: string;
  updatedAt: string;
  imageUrl: string | null;
  bias: UtrinkiBias;
  coverageLabel: string;
  storyPath: `/zgodba/${number}`;
  matches: SearchMatch[];
};

export type RawSearchMember = {
  id: number;
  title: string | null;
  imageUrl: string | null;
  category: string | null;
  providerKey: string;
  providerName: string;
  biasRating: string | null;
  providerRank: number;
};

export type RawSearchStoryRow = {
  story_id: number;
  story_title: string;
  last_article_published_at: string | Date;
  matched_article_ids: number[];
  summary_title: string | null;
  summary_bullets: unknown;
  members: RawSearchMember[] | string;
};

/**
 * Canonical form for cache keys so casing and extra whitespace share the same
 * cached embedding and results.
 */
export function normalizeSearchQuery(query: string): string {
  return query.trim().normalize("NFC").toLowerCase().replace(/\s+/g, " ");
}

/** Short SHA-256 hex digest (32 chars) for safe, fixed-length KV keys. */
export async function hashSearchQuery(normalizedQuery: string): Promise<string> {
  const bytes = new TextEncoder().encode(normalizedQuery);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const view = new Uint8Array(digest, 0, 16);
  let hex = "";
  for (let i = 0; i < view.length; i++) {
    hex += view[i].toString(16).padStart(2, "0");
  }
  return hex;
}

/**
 * Compact Float32 base64 encoding for KV storage (~4 KB vs ~12 KB JSON).
 * Postgres casts to `halfvec(768)` anyway, so Float32 is lossless.
 */
export function encodeEmbedding(embedding: readonly number[]): string {
  const floats = Float32Array.from(embedding);
  const bytes = new Uint8Array(floats.buffer, floats.byteOffset, floats.byteLength);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function decodeEmbedding(encoded: string): number[] | null {
  try {
    const binary = atob(encoded);
    if (binary.length !== EMBEDDING_DIMS * 4) return null;
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const floats = new Float32Array(bytes.buffer);
    return Array.from(floats);
  } catch {
    return null;
  }
}

/**
 * Lowercased words for the full-text side and highlighting, capped so a pasted
 * essay stays cheap. Short words (na, je, za) match everything as a prefix, so
 * they only count when the query has nothing longer ("EU"). The meaning side
 * still embeds the whole query.
 */
export function searchWords(query: string): string[] {
  const words = (
    query
      .toLowerCase()
      .normalize("NFC")
      .match(/[\p{L}\p{N}]+/gu) ?? []
  ).slice(0, 8);
  const long = words.filter((word) => word.length >= 3);
  return long.length > 0 ? long : words.filter((word) => word.length >= 2);
}

/**
 * Slovenian inflects word endings (vlada, vlade, vladi), and Postgres has no
 * Slovenian stemmer. Dropping the ending and prefix-matching covers most forms.
 * ponytail: crude suffix trim; a real stemmer (or hunspell dict) if precision suffers.
 */
export function stemWord(word: string): string {
  if (word.length >= 8) return word.slice(0, -2);
  if (word.length >= 5) return word.slice(0, -1);
  return word;
}

/**
 * Readers type "jansa" for "Janša". The index folds these letters with
 * `translate(…, 'čšžćđČŠŽĆĐ', 'cszcdCSZCD')`; the query folds the same set.
 * ponytail: Slovenian/Croatian letters only; other accents (ü, é) still must match exactly.
 */
const FOLD: Record<string, string> = { č: "c", š: "s", ž: "z", ć: "c", đ: "d" };
const FOLD_SQL = sql.raw(`'čšžćđČŠŽĆĐ', 'cszcdCSZCD'`);

export function foldWord(word: string): string {
  return word.replace(/[čšžćđ]/g, (char) => FOLD[char]);
}

/** `to_tsquery` input: every word must match as a prefix. Only letters and digits reach it. */
export function prefixTsQuery(query: string): string | null {
  const words = searchWords(query);
  if (words.length === 0) return null;
  return words.map((word) => `${stemWord(foldWord(word))}:*`).join(" & ");
}

const LETTER_CLASS: Record<string, string> = {
  c: "[cčć]",
  s: "[sš]",
  z: "[zž]",
  d: "[dđ]",
};

/** Matches whole words that start like a query word, with or without carons. */
export function highlightPattern(words: string[]): RegExp | null {
  if (words.length === 0) return null;
  const stems = words.map((word) =>
    stemWord(foldWord(word)).replace(/[cszd]/g, (char) => LETTER_CLASS[char]),
  );
  return new RegExp(
    `(?<![\\p{L}\\p{N}])((?:${stems.join("|")})[\\p{L}\\p{N}]*)`,
    "giu",
  );
}

export async function embedQuery(
  query: string,
  apiKey: string,
  signal?: AbortSignal,
): Promise<number[]> {
  const response = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "text-embedding-3-small",
      dimensions: EMBEDDING_DIMS,
      input: query,
    }),
    signal,
  });
  if (!response.ok) {
    throw new Error(`OpenAI embeddings ${response.status}`);
  }
  const body = (await response.json()) as { data: { embedding: number[] }[] };
  return body.data[0].embedding;
}

// Bounded in-isolate caches: 0ms hits when a Worker isolate is reused.
const localEmbeddingCache = new Map<string, number[]>();
const localResultsCache = new Map<
  string,
  { results: SearchResult[]; expiresAt: number }
>();

function setBounded<K, V>(map: Map<K, V>, key: K, value: V, max: number) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  if (map.size > max) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

export async function getCachedSearchResults(
  queryHash: string,
  newest: boolean,
  kvCache: KVCache,
): Promise<SearchResult[] | null> {
  const localKey = `${newest ? "new" : "rel"}:${queryHash}`;
  const local = localResultsCache.get(localKey);
  if (local) {
    if (local.expiresAt > Date.now()) {
      return local.results;
    }
    localResultsCache.delete(localKey);
  }

  const cached = await kvCache
    .get<SearchResult[]>(searchResultsCacheKey(queryHash, newest))
    .catch(() => null);
  if (cached) {
    setBounded(
      localResultsCache,
      localKey,
      { results: cached, expiresAt: Date.now() + LOCAL_RESULTS_TTL_MS },
      LOCAL_RESULTS_CACHE_MAX,
    );
  }
  return cached;
}

export function putCachedSearchResults(
  queryHash: string,
  newest: boolean,
  results: SearchResult[],
  kvCache: KVCache,
) {
  const localKey = `${newest ? "new" : "rel"}:${queryHash}`;
  setBounded(
    localResultsCache,
    localKey,
    { results, expiresAt: Date.now() + LOCAL_RESULTS_TTL_MS },
    LOCAL_RESULTS_CACHE_MAX,
  );
  kvCache.putDeferred(searchResultsCacheKey(queryHash, newest), results, {
    expirationTtl: SEARCH_RESULTS_TTL_SECONDS,
  });
}

export async function getOrComputeQueryEmbedding(
  normalizedQuery: string,
  queryHash: string,
  apiKey: string,
  kvCache: KVCache,
  signal?: AbortSignal,
): Promise<number[]> {
  const local = localEmbeddingCache.get(queryHash);
  if (local) return local;

  const kvKey = searchEmbeddingCacheKey(queryHash);
  const encoded = await kvCache.get<string>(kvKey).catch(() => null);
  if (typeof encoded === "string") {
    const decoded = decodeEmbedding(encoded);
    if (decoded) {
      setBounded(
        localEmbeddingCache,
        queryHash,
        decoded,
        LOCAL_EMBEDDING_CACHE_MAX,
      );
      return decoded;
    }
  }

  const embedding = await embedQuery(normalizedQuery, apiKey, signal);
  setBounded(
    localEmbeddingCache,
    queryHash,
    embedding,
    LOCAL_EMBEDDING_CACHE_MAX,
  );
  kvCache.putDeferred(kvKey, encodeEmbedding(embedding), {
    expirationTtl: SEARCH_EMBEDDING_TTL_SECONDS,
  });
  return embedding;
}

function cleanTitle(title: string) {
  return title.replaceAll("&quot;", '"').replaceAll("&amp;", "&").trim();
}

function dominantCategory(
  members: readonly RawSearchMember[],
): CategoryKeyValue | null {
  const counts = new Map<CategoryKeyValue, number>();
  for (const member of members) {
    const key = member.category;
    if (key && isCategoryKey(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let best: CategoryKeyValue | null = null;
  let bestCount = 0;
  for (const [key, count] of counts) {
    if (count > bestCount) {
      best = key;
      bestCount = count;
    }
  }
  return best;
}

function heroImageUrl(members: readonly RawSearchMember[]): string | null {
  const ids = getCarouselArticleIds(
    members.map((member) => ({
      id: member.id,
      imageUrls: member.imageUrl ? [member.imageUrl] : null,
      newsProvider: {
        rank: member.providerRank,
        biasRating: member.biasRating,
      },
    })),
  );
  const byId = new Map(members.map((member) => [member.id, member]));
  for (const id of ids) {
    const url = byId.get(id)?.imageUrl;
    if (url && !url.toLowerCase().endsWith(".mp4")) return url;
  }
  return null;
}

export function toSearchResult(row: RawSearchStoryRow): SearchResult | null {
  const members: RawSearchMember[] =
    typeof row.members === "string"
      ? (JSON.parse(row.members) as RawSearchMember[])
      : row.members;
  if (!Array.isArray(members) || members.length === 0) return null;

  const seenProviders = new Set<string>();
  const memberIds = new Set<number>();
  const byId = new Map<number, RawSearchMember>();
  for (const member of members) {
    seenProviders.add(member.providerKey);
    memberIds.add(member.id);
    byId.set(member.id, member);
  }

  const counts = countBiasSides(members.map((member) => member.biasRating));
  const percents = biasPercents(counts);
  const category = dominantCategory(members);
  const bullets = row.summary_bullets
    ? parseStoryBullets(row.summary_bullets, memberIds)
    : [];

  const matchedIds = Array.isArray(row.matched_article_ids)
    ? row.matched_article_ids
    : [];
  const matches: SearchMatch[] = matchedIds.flatMap((id) => {
    const member = byId.get(id);
    if (!member || !member.title) return [];
    return [
      {
        id: member.id,
        title: cleanTitle(member.title),
        providerName: member.providerName,
        side: biasSide(member.biasRating),
      },
    ];
  });

  const updatedAt =
    row.last_article_published_at instanceof Date
      ? row.last_article_published_at.toISOString()
      : storyRowUpdatedAt(String(row.last_article_published_at));

  return {
    id: row.story_id,
    title: cleanTitle(row.summary_title?.trim() || row.story_title),
    summary: bullets[0]?.text ?? "",
    categoryLabel: category ? getCategory(category).name : "AKTUALNO",
    updatedAt,
    imageUrl: heroImageUrl(members),
    bias: {
      ...counts,
      leftPercent: percents.left,
      centerPercent: percents.center,
      rightPercent: percents.right,
    },
    coverageLabel: coverageLabel(members.length, seenProviders.size),
    storyPath: `/zgodba/${row.story_id}`,
    matches,
  };
}

/**
 * Ranked and hydrated story results in ONE SQL statement (zero follow-up
 * round trips through Hyperdrive).
 *
 * `embedding` null means words only (no API key, or the embedding call failed).
 */
export async function searchHydratedStories(
  db: Database,
  query: string,
  embedding: number[] | null,
  /** Newest matching stories first (by latest article) instead of best match. */
  newest = false,
): Promise<SearchResult[]> {
  const tsQuery = prefixTsQuery(query);
  if (!tsQuery && !embedding) return [];

  const since = sql.raw(`'${INDEX_SINCE}'`);
  // `+ interval '0 seconds'` prevents Postgres from choosing a backward index
  // scan on `ix_article_published_at_news_provider_key` (which ignores the GIN
  // index and scans every row since INDEX_SINCE for rare/zero-match queries).
  // Computing `setweight(to_tsvector(...))` in the outer query ensures we only
  // re-tokenize the limited candidate set instead of every matching row.
  const words = tsQuery
    ? newest
      ? sql`
        select a.id, row_number() over (order by a.published_at + interval '0 seconds' desc) as r
        from article a, to_tsquery('simple', ${tsQuery}) q
        where to_tsvector('simple'::regconfig, translate(a.title::text || ' ' || coalesce(a.summary, '')::text, ${FOLD_SQL})) @@ q
          and a.published_at >= ${since}
        order by a.published_at + interval '0 seconds' desc
        limit ${PER_SIDE}`
      : sql`
        select
          m.id,
          row_number() over (
            order by
              ts_rank_cd(
                setweight(to_tsvector('simple'::regconfig, translate(m.title::text, ${FOLD_SQL})), 'A')
                  || to_tsvector('simple'::regconfig, translate(coalesce(m.summary, '')::text, ${FOLD_SQL})),
                m.q
              ) desc,
              m.published_at desc
          ) as r
        from (
          select a.id, a.published_at, a.title, a.summary, q
          from article a, to_tsquery('simple', ${tsQuery}) q
          where to_tsvector('simple'::regconfig, translate(a.title::text || ' ' || coalesce(a.summary, '')::text, ${FOLD_SQL})) @@ q
            and a.published_at >= ${since}
          order by a.published_at + interval '0 seconds' desc
          limit ${WORDS_CANDIDATE_LIMIT}
        ) m
        order by r
        limit ${PER_SIDE}`
    : sql`select null::int as id, null::bigint as r where false`;

  const titleMatch = tsQuery
    ? sql`to_tsvector('simple'::regconfig, translate(s.title::text, ${FOLD_SQL})) @@ to_tsquery('simple', ${tsQuery})`
    : sql`false`;

  const vector = embedding ? `[${embedding.join(",")}]` : null;
  // Pure HNSW index scan (no correlated EXISTS on story_article; `placed`
  // inner-joins `story_article` afterwards).
  const meaning = vector
    ? sql`
      select id, row_number() over (order by distance) as r
      from (
        select a.id, a.embedding::halfvec(768) <=> ${vector}::halfvec(768) as distance
        from article a
        where a.published_at >= ${since}
          -- In the index predicate: a wrong-length embedding is skipped, not an insert error.
          and array_length(a.embedding, 1) = 768
        order by a.embedding::halfvec(768) <=> ${vector}::halfvec(768)
        limit ${VECTOR_LIMIT}
      ) n
      where distance < ${MAX_COSINE_DISTANCE}`
    : sql`select null::int as id, null::bigint as r where false`;

  const scoreExpr = newest
    ? sql`extract(epoch from s.last_article_published_at)`
    : // A story's best three articles count: wide coverage helps, but a
      // story that merely mentions the query everywhere can't bury a direct hit.
      // Its own title matching the words counts like one more top article.
      // News goes stale: a month-old story counts half as much.
      sql`(coalesce(sum(p.score) filter (where p.n <= 3), 0)
        + case when ${titleMatch} then ${2 / (RRF_K + 1)}::float8 else 0 end)
        / (1 + extract(epoch from now() - s.last_article_published_at) / ${RECENCY_HALF_SECONDS})`;

  // One statement, no transaction, no follow-up hydration round trips.
  const result = await db.execute<RawSearchStoryRow>(sql`
      with fused as (
        select id, sum(1.0 / (${RRF_K} + r)) as score
        from ((${words}) union all (${meaning})) hits
        group by id
      ),
      placed as (
        select sa.story_id, f.id, f.score,
          row_number() over (partition by sa.story_id order by f.score desc) as n
        from fused f
        join story_article sa on sa.article_id = f.id
      ),
      scored as (
        select
          p.story_id,
          s.title as story_title,
          s.last_article_published_at,
          (array_agg(p.id order by p.score desc))[1:3] as matched_article_ids,
          ${scoreExpr} as sort_key
        from placed p
        join story s on s.id = p.story_id
        group by p.story_id, s.title, s.last_article_published_at
        order by sort_key desc
        limit ${STORY_LIMIT}
      ),
      ranked as (
        select *, row_number() over (order by sort_key desc) as rank_pos
        from scored
      )
      select
        r.story_id,
        r.story_title,
        r.last_article_published_at,
        r.matched_article_ids,
        ss.title as summary_title,
        case when r.rank_pos = 1 then ss.bullets else null end as summary_bullets,
        members.articles as members
      from ranked r
      left join lateral (
        select ss.title, ss.bullets
        from story_summary ss
        where ss.story_id = r.story_id
        order by ss.id desc
        limit 1
      ) ss on true
      left join lateral (
        select coalesce(
          json_agg(
            json_build_object(
              'id', a.id,
              'title', case when a.id = any(r.matched_article_ids) then a.title else null end,
              'imageUrl', a.image_urls[1],
              'category', a.categories[1],
              'providerKey', np.key,
              'providerName', np.name,
              'biasRating', np.bias_rating,
              'providerRank', np.rank
            )
          ),
          '[]'::json
        ) as articles
        from story_article sa
        join article a on a.id = sa.article_id
        join news_provider np on np.key = a.news_provider_key
        where sa.story_id = r.story_id
      ) members on true
      order by r.rank_pos`);

  return result.rows.flatMap((row) => {
    const story = toSearchResult(row);
    return story ? [story] : [];
  });
}
