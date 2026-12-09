import { sql } from "drizzle-orm";
import type { Route } from "./+types/search-bench";
import { getAppContext } from "~/lib/appContext";
import {
  embedQuery,
  prefixTsQuery,
  SEARCH_QUERY_MAX,
} from "~/lib/services/search";

const FOLD_SQL = sql.raw(`'čšžćđČŠŽĆĐ', 'cszcdCSZCD'`);
const SINCE = sql.raw(`'2026-09-01'`);

export async function loader({ request, context }: Route.LoaderArgs) {
  const { db, cloudflare } = getAppContext(context);
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "golob")
    .trim()
    .slice(0, SEARCH_QUERY_MAX);
  const tsQuery = prefixTsQuery(query);

  const t0 = performance.now();
  await db.execute(sql`select 1`);
  const pingMs = Math.round(performance.now() - t0);

  const indexes = await db.execute<{
    tablename: string;
    indexname: string;
    indexdef: string;
  }>(sql`
    select tablename, indexname, indexdef
    from pg_indexes
    where tablename in ('article', 'story', 'story_article', 'story_summary')
    order by tablename, indexname
  `);

  const tz = await db.execute<{ tz: string }>(sql`show timezone`);

  let embedding: number[] | null = null;
  let embedMs = 0;
  const apiKey = cloudflare.env.OPENAI_API_KEY;
  if (apiKey) {
    const te = performance.now();
    embedding = await embedQuery(query, apiKey, AbortSignal.timeout(2500)).catch(
      () => null,
    );
    embedMs = Math.round(performance.now() - te);
  }

  let wordsPlan: string[] = [];
  let wordsMs = 0;
  if (tsQuery) {
    const tw = performance.now();
    const res = await db.execute<{ "QUERY PLAN": string }>(sql`
      explain (analyze, buffers)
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
          and a.published_at >= ${SINCE}
        order by a.published_at + interval '0 seconds' desc
        limit 250
      ) m
      order by r
      limit 80
    `);
    wordsMs = Math.round(performance.now() - tw);
    wordsPlan = res.rows.map((r) => r["QUERY PLAN"]);
  }

  let meaningPlan: string[] = [];
  let meaningMs = 0;
  if (embedding) {
    const vector = `[${embedding.join(",")}]`;
    const tm = performance.now();
    const res = await db.execute<{ "QUERY PLAN": string }>(sql`
      explain (analyze, buffers)
      select id, row_number() over (order by distance) as r
      from (
        select a.id, a.embedding::halfvec(768) <=> ${vector}::halfvec(768) as distance
        from article a
        where a.published_at >= ${SINCE}
          and array_length(a.embedding, 1) = 768
        order by a.embedding::halfvec(768) <=> ${vector}::halfvec(768)
        limit 40
      ) n
      where distance < 0.62
    `);
    meaningMs = Math.round(performance.now() - tm);
    meaningPlan = res.rows.map((r) => r["QUERY PLAN"]);
  }

  return Response.json(
    {
      query,
      tsQuery,
      timezone: tz.rows[0]?.tz,
      pingMs,
      embedMs,
      wordsMs,
      meaningMs,
      indexes: indexes.rows,
      wordsPlan,
      meaningPlan,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
