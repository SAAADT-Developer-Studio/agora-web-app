import { sql } from "drizzle-orm";
import type { Database } from "~/lib/db";

/**
 * Hybrid article search for `/iskanje`, grouped into stories.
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

export type StoryHit = {
  storyId: number;
  /** Matched article ids, best first. */
  articleIds: number[];
};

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
      dimensions: 768,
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

/**
 * Story ids ranked by the summed fused score of their three best articles.
 * `embedding` null means words only (no API key, or the embedding call failed).
 */
export async function searchStories(
  db: Database,
  query: string,
  embedding: number[] | null,
  /** Newest matching stories first (by latest article) instead of best match. */
  newest = false,
): Promise<StoryHit[]> {
  const tsQuery = prefixTsQuery(query);
  if (!tsQuery && !embedding) return [];

  const since = sql.raw(`'${INDEX_SINCE}'`);
  // ponytail: ranks only the newest 1000 matches, so a word in every
  // article stays cheap. Raise it if old coverage gets crowded out.
  const words = tsQuery
    ? sql`
      select id, row_number() over (order by ts_rank_cd(tsv, q) desc, published_at desc) as r
      from (
        -- Ranking only: a hit in the title (A) outweighs one in the summary (D).
        select a.id, a.published_at, q,
          setweight(to_tsvector('simple'::regconfig, translate(a.title::text, ${FOLD_SQL})), 'A')
            || to_tsvector('simple'::regconfig, translate(coalesce(a.summary, '')::text, ${FOLD_SQL})) as tsv
        from article a, to_tsquery('simple', ${tsQuery}) q
        where to_tsvector('simple'::regconfig, translate(a.title::text || ' ' || coalesce(a.summary, '')::text, ${FOLD_SQL})) @@ q
          and a.published_at >= ${since}
          and exists (select 1 from story_article sa where sa.article_id = a.id)
        order by a.published_at desc
        limit 1000
      ) m
      order by r
      limit ${PER_SIDE}`
    : sql`select null::int as id, null::bigint as r where false`;

  const titleMatch = tsQuery
    ? sql`to_tsvector('simple'::regconfig, translate(s.title::text, ${FOLD_SQL})) @@ to_tsquery('simple', ${tsQuery})`
    : sql`false`;

  const vector = embedding ? `[${embedding.join(",")}]` : null;
  const meaning = vector
    ? sql`
      select id, row_number() over (order by distance) as r
      from (
        select a.id, a.embedding::halfvec(768) <=> ${vector}::halfvec(768) as distance
        from article a
        where a.published_at >= ${since}
          -- In the index predicate: a wrong-length embedding is skipped, not an insert error.
          and array_length(a.embedding, 1) = 768
          and exists (select 1 from story_article sa where sa.article_id = a.id)
        order by a.embedding::halfvec(768) <=> ${vector}::halfvec(768)
        limit ${VECTOR_LIMIT}
      ) n
      where distance < ${MAX_COSINE_DISTANCE}`
    : sql`select null::int as id, null::bigint as r where false`;

  // One statement, no transaction: each extra round trip through Hyperdrive
  // cost hundreds of milliseconds on the Worker.
  const result = await db.execute<{
    story_id: number;
    article_ids: number[];
  }>(sql`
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
      )
      -- A story's best three articles count: wide coverage helps, but a
      -- story that merely mentions the query everywhere can't bury a direct hit.
      -- Its own title matching the words counts like one more top article.
      select p.story_id, array_agg(p.id order by p.score desc) as article_ids
      from placed p
      join story s on s.id = p.story_id
      group by p.story_id, s.title, s.last_article_published_at
      order by ${
        newest
          ? sql`s.last_article_published_at desc`
          : // News goes stale: a month-old story counts half as much.
            sql`(coalesce(sum(p.score) filter (where p.n <= 3), 0)
        + case when ${titleMatch} then ${2 / (RRF_K + 1)}::float8 else 0 end)
        / (1 + extract(epoch from now() - s.last_article_published_at) / ${RECENCY_HALF_SECONDS}) desc`
      }
      limit ${STORY_LIMIT}`);
  return result.rows.map((row) => ({
    storyId: row.story_id,
    articleIds: row.article_ids,
  }));
}
