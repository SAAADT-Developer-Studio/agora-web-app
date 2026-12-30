import { sql } from "drizzle-orm";
import type { Database } from "~/lib/db";
import { cleanSeoText, type RelatedStory } from "~/lib/seo/story";
import { ARTICLE_INDEX_SINCE } from "~/lib/services/search";
import { storyRowUpdatedAt } from "~/lib/storyUpdatedAt";

/** Stories listed under "Več o tem" on a story page. */
const TOPIC_STORIES = 4;
/** Newest members averaged into the story's own vector. */
const CENTER_ARTICLES = 20;
/**
 * HNSW returns at most `hnsw.ef_search` (default 40) rows per scan, and the
 * story's own articles are the closest of them. A mega-story can use up all
 * 40 and get no matches; it falls back to the category list.
 */
const VECTOR_LIMIT = 40;
/**
 * Lowest cosine similarity that still reads as the same topic. Checked by hand
 * on 96 production stories in December 2026: from 0.66 up, 8 of 216 matches
 * were off topic and 8 in 10 stories had one. At 0.64–0.65 one in four was.
 */
const MIN_SIMILARITY = 0.66;
/**
 * Similarity a match loses per day between the two stories. Small enough that
 * a clearly closer story wins, but among similar ones (missing persons, fires,
 * match reports) the follow-up from the same week comes first.
 */
const DAY_PENALTY = 0.001;
const MAX_PENALTY_DAYS = 60;
/** Stops a cold or badly planned vector scan from piling up on the database. */
const STATEMENT_TIMEOUT_MS = 3000;

export type RawTopicStoryRow = {
  story_id: number;
  title: string;
  last_article_published_at: string | Date;
  distance: number;
  article_count: number;
  provider_count: number;
  image: string | null;
};

export function toTopicStory(row: RawTopicStoryRow): RelatedStory {
  return {
    to: `/zgodba/${row.story_id}`,
    storyId: row.story_id,
    title: cleanSeoText(row.title),
    image: row.image && /^https?:\/\//.test(row.image) ? row.image : null,
    numberOfArticles: row.article_count,
    providerCount: row.provider_count,
    lastPublishedAt:
      row.last_article_published_at instanceof Date
        ? row.last_article_published_at.toISOString()
        : storyRowUpdatedAt(row.last_article_published_at),
    similarity: Math.round((1 - row.distance) * 100) / 100,
  };
}

/**
 * Stories on the same topic as `storyId`, best first: the nearest articles to
 * the average of the story's own, grouped into the stories they belong to.
 *
 * Reads `ix_article_embedding_hnsw` (agora repo). The indexed expression and
 * predicate must match that definition exactly, as in `search.ts`.
 */
export function topicStoriesQuery(storyId: number) {
  const since = sql.raw(`'${ARTICLE_INDEX_SINCE}'`);
  return sql`
    with center as (
      select avg(m.embedding::halfvec(768)) as v
      from (
        select a.embedding
        from story_article sa
        join article a on a.id = sa.article_id
        where sa.story_id = ${storyId}
          and array_length(a.embedding, 1) = 768
        order by a.published_at desc
        limit ${CENTER_ARTICLES}
      ) m
    ),
    hits as (
      select a.id, a.embedding::halfvec(768) <=> (select v from center) as distance
      from article a
      where a.published_at >= ${since}
        and array_length(a.embedding, 1) = 768
      order by a.embedding::halfvec(768) <=> (select v from center)
      limit ${VECTOR_LIMIT}
    ),
    near as (
      select
        s.id,
        s.title,
        s.last_article_published_at,
        min(h.distance) as distance,
        min(h.distance) + ${DAY_PENALTY}::float8 * least(
          abs(extract(epoch from s.last_article_published_at - own.last_article_published_at)) / 86400,
          ${MAX_PENALTY_DAYS}
        ) as score
      from hits h
      join story_article sa on sa.article_id = h.id
      join story s on s.id = sa.story_id
      join story own on own.id = ${storyId}
      where h.distance <= ${1 - MIN_SIMILARITY}
        and s.id <> own.id
      group by s.id, own.id
      order by score
      limit ${TOPIC_STORIES}
    )
    select
      n.id as story_id,
      n.title,
      n.last_article_published_at,
      n.distance,
      members.article_count,
      members.provider_count,
      members.image
    from near n
    cross join lateral (
      select
        count(*)::int as article_count,
        count(distinct a.news_provider_key)::int as provider_count,
        (array_agg(a.image_urls[1] order by np.rank, a.published_at desc)
          filter (where a.image_urls[1] !~* '\\.mp4$'))[1] as image
      from story_article sa
      join article a on a.id = sa.article_id
      join news_provider np on np.key = a.news_provider_key
      where sa.story_id = n.id
    ) members
    order by n.score`;
}

export async function fetchTopicStories(
  db: Database,
  storyId: number,
): Promise<RelatedStory[]> {
  const result = await db.transaction(
    async (tx) => {
      await tx.execute(
        sql.raw(`set local statement_timeout = ${STATEMENT_TIMEOUT_MS}`),
      );
      return tx.execute<RawTopicStoryRow>(topicStoriesQuery(storyId));
    },
    { accessMode: "read only" },
  );
  return result.rows.map(toTopicStory);
}
