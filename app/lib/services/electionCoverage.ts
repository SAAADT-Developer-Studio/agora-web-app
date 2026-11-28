import { sql } from "drizzle-orm";
import type { Database } from "~/lib/db";
import { BiasRatingKey, type BiasRating } from "~/enums/biasRatingKey";
import { biasSide, type BiasSide } from "~/utils/biasSide";
import { BLINDSPOT_MIN_PERCENT, BLINDSPOT_MIN_RATED } from "~/utils/blindspots";
import { COVERAGE_SINCE, RACES } from "~/lib/elections/lokalne2026";

/** KV lifetime; campaign coverage moves by the hour, not the minute. */
export const ELECTION_TTL_SECONDS = 20 * 60;

/**
 * Headlines about the local elections. Sport is excluded because "drugi krog"
 * is also a tennis round; foreign elections are excluded by place name.
 */
const ELECTION_HEADLINE = String.raw`(\m(župan\w*|županj\w*|volit\w*|volil\w*|volišč\w*)|drug\w* krog|občinsk\w* svet)`;
const FOREIGN = String.raw`(srbij|srbsk|bolgarij|zda\M|ameriš|izrael|brazil|\mrim(a|u)?\M|romunij|madžar|hrvašk|avstrij|nemčij|francij|italij|ukrajin|rusij|beograd|španij|špansk|portugal|grčij|poljsk|britan|kanad|argentin|venezuel|bosn|kosov|črn\w* gor)`;

/** A story needs this share of election headlines among its articles to count. */
const MIN_ELECTION_SHARE = 0.5;
/** Larger stories are catch-all clusters, not one event. */
const MAX_STORY_ARTICLES = 150;
const MAX_STORIES = 40;
const LATEST_PER_RACE = 6;

export type SideCounts = Record<BiasSide, number>;

export type OutletRef = {
  key: string;
  name: string;
  biasRating: BiasRating | null;
};

export type OutletCount = OutletRef & { count: number };

export type CandidateCoverage = {
  name: string;
  short: string;
  firstRound: number | null;
  /** Headlines (title + deck) naming the candidate. */
  headlines: number;
  bySide: SideCounts;
  /** Most headlines first. */
  outlets: OutletCount[];
};

export type RaceHeadline = {
  id: number;
  title: string;
  url: string;
  publishedAt: string;
  outlet: OutletRef;
  storyId: number | null;
  /** Indexes into `candidates` the headline names. */
  names: number[];
};

export type RaceCoverage = {
  slug: string;
  municipality: string;
  candidates: [CandidateCoverage, CandidateCoverage];
  latest: RaceHeadline[];
};

export type ElectionStory = {
  id: number;
  title: string;
  articles: number;
  lastPublishedAt: string;
  outlets: OutletRef[];
  bySide: SideCounts;
  /** Side that carries the story almost alone, by the home-page blindspot rule. */
  blindspot: BiasSide | null;
};

export type DailyCoverage = { day: string } & SideCounts;

export type ElectionCoverage = {
  since: string;
  generatedAt: string;
  races: RaceCoverage[];
  stories: ElectionStory[];
  daily: DailyCoverage[];
  /** Election headlines per side over the whole window. */
  totals: SideCounts;
};

type Rows<T> = { rows: T[] };

const BIAS_KEYS = Object.values(BiasRatingKey) as string[];

function asRating(value: string | null): BiasRating | null {
  return value && BIAS_KEYS.includes(value) ? (value as BiasRating) : null;
}

export function emptySides(): SideCounts {
  return { left: 0, center: 0, right: 0 };
}

/** The side holding at least BLINDSPOT_MIN_PERCENT of rated coverage, if any. */
export function blindspotSide(sides: SideCounts): BiasSide | null {
  const rated = sides.left + sides.center + sides.right;
  if (rated < BLINDSPOT_MIN_RATED) return null;
  for (const side of ["left", "right"] as const) {
    if (Math.round((sides[side] / rated) * 100) >= BLINDSPOT_MIN_PERCENT)
      return side;
  }
  return null;
}

function toIso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

export async function fetchElectionCoverage(
  db: Database,
): Promise<ElectionCoverage> {
  const raceValues = sql.join(
    RACES.flatMap((race) =>
      race.candidates.map(
        (candidate, idx) =>
          sql`(${race.slug}, ${idx}::int, ${candidate.match}, ${race.context})`,
      ),
    ),
    sql`, `,
  );
  const headline = sql`(a.title || ' ' || coalesce(a.deck, ''))`;
  const isElection = sql`${headline} ~* ${ELECTION_HEADLINE} and not ${headline} ~* ${FOREIGN} and not ('sport' = any(coalesce(a.categories, '{}')))`;

  const [providers, mentions, stories, daily] = (await Promise.all([
    db.execute(sql`select key, name, bias_rating from news_provider`),
    db.execute(sql`
      with c(race, idx, pat, ctx) as (values ${raceValues})
      select c.race, c.idx, a.id, a.title, a.url, a.published_at,
        a.news_provider_key k, sa.story_id
      from c
      join article a on a.published_at >= ${COVERAGE_SINCE}::date
        and ${headline} ~ c.pat and ${headline} ~* c.ctx
      left join story_article sa on sa.article_id = a.id
      order by a.published_at desc`),
    db.execute(sql`
      with ea as (
        select a.id from article a
        where a.published_at >= ${COVERAGE_SINCE}::date and ${isElection}),
      hits as (
        select sa.story_id, count(*) n from ea
        join story_article sa on sa.article_id = ea.id group by 1)
      select s.id,
        coalesce((select ss.title from story_summary ss where ss.story_id = s.id order by ss.id desc limit 1), s.title) title,
        s.last_article_published_at last_at,
        count(*)::int articles,
        array_agg(a.news_provider_key) keys
      from hits h
      join story s on s.id = h.story_id
      join story_article sa on sa.story_id = s.id
      join article a on a.id = sa.article_id
      where s.merged_into_story_id is null
      group by s.id, s.title, s.last_article_published_at, h.n
      having h.n::float / count(*) >= ${MIN_ELECTION_SHARE}
        and count(*) <= ${MAX_STORY_ARTICLES}
      order by count(distinct a.news_provider_key) desc, count(*) desc
      limit ${MAX_STORIES}`),
    db.execute(sql`
      select to_char(a.published_at at time zone 'Europe/Ljubljana', 'YYYY-MM-DD') d,
        a.news_provider_key k, count(*)::int n
      from article a
      where a.published_at >= ${COVERAGE_SINCE}::date and ${isElection}
      group by 1, 2`),
  ])) as unknown as [
    Rows<{ key: string; name: string; bias_rating: string | null }>,
    Rows<{
      race: string;
      idx: number;
      id: number;
      title: string;
      url: string;
      published_at: unknown;
      k: string;
      story_id: number | null;
    }>,
    Rows<{
      id: number;
      title: string;
      last_at: unknown;
      articles: number;
      keys: string[];
    }>,
    Rows<{ d: string; k: string; n: number }>,
  ];

  const outletBy = new Map<string, OutletRef>(
    providers.rows.map((p) => [
      p.key,
      { key: p.key, name: p.name, biasRating: asRating(p.bias_rating) },
    ]),
  );
  const outlet = (key: string): OutletRef =>
    outletBy.get(key) ?? { key, name: key, biasRating: null };
  const sideOf = (key: string) => biasSide(outlet(key).biasRating);

  const races: RaceCoverage[] = RACES.map((race) => {
    const rows = mentions.rows.filter((r) => r.race === race.slug);
    const candidates = race.candidates.map((candidate, idx) => {
      const mine = rows.filter((r) => Number(r.idx) === idx);
      const bySide = emptySides();
      const perOutlet = new Map<string, number>();
      for (const row of mine) {
        const side = sideOf(row.k);
        if (side) bySide[side]++;
        perOutlet.set(row.k, (perOutlet.get(row.k) ?? 0) + 1);
      }
      return {
        name: candidate.name,
        short: candidate.short,
        firstRound: candidate.firstRound,
        headlines: mine.length,
        bySide,
        outlets: [...perOutlet.entries()]
          .map(([key, count]) => ({ ...outlet(key), count }))
          .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      } satisfies CandidateCoverage;
    }) as [CandidateCoverage, CandidateCoverage];

    const byArticle = new Map<number, RaceHeadline>();
    for (const row of rows) {
      const existing = byArticle.get(row.id);
      if (existing) {
        if (!existing.names.includes(Number(row.idx)))
          existing.names.push(Number(row.idx));
        continue;
      }
      byArticle.set(row.id, {
        id: row.id,
        title: row.title,
        url: row.url,
        publishedAt: toIso(row.published_at),
        outlet: outlet(row.k),
        storyId: row.story_id,
        names: [Number(row.idx)],
      });
    }
    // Rows arrive newest first; keep one headline per story so a busy story
    // does not fill the list.
    const seenStories = new Set<number>();
    const latest: RaceHeadline[] = [];
    for (const item of byArticle.values()) {
      if (item.storyId !== null) {
        if (seenStories.has(item.storyId)) continue;
        seenStories.add(item.storyId);
      }
      item.names.sort((a, b) => a - b);
      latest.push(item);
      if (latest.length >= LATEST_PER_RACE) break;
    }

    return {
      slug: race.slug,
      municipality: race.municipality,
      candidates,
      latest,
    };
  });

  const electionStories: ElectionStory[] = stories.rows.map((row) => {
    const bySide = emptySides();
    for (const key of row.keys) {
      const side = sideOf(key);
      if (side) bySide[side]++;
    }
    const outlets = [...new Set(row.keys)].map(outlet);
    return {
      id: row.id,
      title: row.title,
      articles: row.articles,
      lastPublishedAt: toIso(row.last_at),
      outlets,
      bySide,
      blindspot: blindspotSide(bySide),
    };
  });

  const days = new Map<string, DailyCoverage>();
  const totals = emptySides();
  for (const row of daily.rows) {
    const side = sideOf(row.k);
    if (!side) continue;
    const day = days.get(row.d) ?? { day: row.d, ...emptySides() };
    day[side] += row.n;
    totals[side] += row.n;
    days.set(row.d, day);
  }

  return {
    since: COVERAGE_SINCE,
    generatedAt: new Date().toISOString(),
    races,
    stories: electionStories,
    daily: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)),
    totals,
  };
}
