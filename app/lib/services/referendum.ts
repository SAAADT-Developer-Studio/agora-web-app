import { sql } from "drizzle-orm";
import type { Database } from "~/lib/db";
import { biasSide, type BiasSide } from "~/utils/biasSide";
import {
  COVERAGE_SINCE,
  DVK_DATA_URL,
  POLLS_OPEN,
} from "~/lib/elections/referendumZiurs";

export type ReferendumResults = {
  /** DVK refresh time as "HH:MM" Slovenian time. */
  updatedAt: string | null;
  turnout: {
    /** "11:00" | "16:00" | "19:00": which snapshot the figures are. */
    at: string | null;
    voters: number;
    eligible: number;
    share: number;
  } | null;
  /** Null until DVK publishes counted votes. */
  count: {
    za: number;
    proti: number;
    /** Ballots counted, including invalid. */
    counted: number;
    /** counted / voters, 0..1; null if turnout is unknown. */
    countedShare: number | null;
  } | null;
};

type SideCounts = Record<BiasSide, number>;

export type ReferendumStory = {
  id: number;
  title: string;
  articles: number;
  bySide: SideCounts;
};

export type ReferendumCoverage = {
  /** Referendum headlines per side since COVERAGE_SINCE. */
  totals: SideCounts;
  stories: ReferendumStory[];
};

export type ReferendumData = {
  results: ReferendumResults | null;
  coverage: ReferendumCoverage | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function int(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/**
 * DVK writes local time with a "Z" suffix. The test files DVK published in
 * advance carry 2021–22 data, so anything before polling day is ignored.
 * On polling day returns "HH:MM"; on later days includes the date ("9. 12. ob 15:00").
 */
function localStamp(datum: unknown): string | null {
  if (typeof datum !== "string") return null;
  const day = POLLS_OPEN.slice(0, 10);
  const date = datum.slice(0, 10);
  if (date < day) return null;
  const time = datum.slice(11, 16);
  if (!time) return null;
  if (date === day) return time;
  const [, month, dayOfMonth] = date.split("-").map(Number);
  if (!month || !dayOfMonth) return time;
  return `${dayOfMonth}. ${month}. ob ${time}`;
}

/** Pure parse of DVK's `udelezba.json` + `rezultati.json`. */
export function parseDvk(
  udelezba: unknown,
  rezultati: unknown,
): ReferendumResults | null {
  const turnoutStamp = isRecord(udelezba) ? localStamp(udelezba.datum) : null;
  const resultStamp = isRecord(rezultati) ? localStamp(rezultati.datum) : null;
  if (!turnoutStamp && !resultStamp) return null;

  let turnout: ReferendumResults["turnout"] = null;
  if (turnoutStamp && isRecord(udelezba) && isRecord(udelezba.slovenija)) {
    const s = udelezba.slovenija;
    const voters = int(s.gl);
    const eligible = int(s.upr);
    if (voters > 0 && eligible > 0) {
      turnout = {
        at:
          typeof udelezba.cas_udelezba === "string"
            ? udelezba.cas_udelezba
            : null,
        voters,
        eligible,
        share: voters / eligible,
      };
    }
  }

  let count: ReferendumResults["count"] = null;
  if (
    resultStamp &&
    isRecord(rezultati) &&
    Array.isArray(rezultati.slovenija)
  ) {
    const rows: unknown[] = rezultati.slovenija;
    // `st` 1 is ZA, 0 is PROTI.
    const votes = (st: number) => {
      const row = rows.find((r: unknown) => isRecord(r) && r.st === st);
      return isRecord(row) ? int(row.gl) : 0;
    };
    const za = votes(1);
    const proti = votes(0);
    const counted = int(rezultati.glas);
    if (za + proti > 0) {
      count = {
        za,
        proti,
        counted,
        countedShare: turnout ? Math.min(1, counted / turnout.voters) : null,
      };
    }
  }

  return {
    updatedAt: resultStamp ?? turnoutStamp,
    turnout,
    count,
  };
}

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(4000),
    headers: { accept: "application/json" },
  });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}

export async function fetchReferendumResults(): Promise<ReferendumResults | null> {
  const [udelezba, rezultati] = await Promise.all([
    getJson(`${DVK_DATA_URL}/udelezba.json`),
    getJson(`${DVK_DATA_URL}/rezultati.json`),
  ]);
  return parseDvk(udelezba, rezultati);
}

/** Headline (title + deck) about this referendum; foreign votes excluded. */
const REFERENDUM_HEADLINE = String.raw`(ziurs|interventn\w* zakon\w*|\mreferend\w*)`;
const FOREIGN = String.raw`(švic|italij|hrvašk|avstrij|madžar|moldav|britan|škotsk|kazahst|venezuel|irsk|ukrajin|rusij)`;
const MAX_STORIES = 4;

function empty(): SideCounts {
  return { left: 0, center: 0, right: 0 };
}
/**
 * Larger stories are catch-all clusters. The campaign story itself held 369
 * articles on polling day, so the cap is looser than the elections one.
 */
const MAX_STORY_ARTICLES = 600;

export async function fetchReferendumCoverage(
  db: Database,
): Promise<ReferendumCoverage> {
  const headline = sql`(a.title || ' ' || coalesce(a.deck, ''))`;
  const isReferendum = sql`${headline} ~* ${REFERENDUM_HEADLINE} and not ${headline} ~* ${FOREIGN} and not ('sport' = any(coalesce(a.categories, '{}')))`;

  const [providers, perOutlet, stories] = (await Promise.all([
    db.execute(sql`select key, bias_rating from news_provider`),
    db.execute(sql`
      select a.news_provider_key k, count(*)::int n
      from article a
      where a.published_at >= ${COVERAGE_SINCE}::date and ${isReferendum}
      group by 1`),
    db.execute(sql`
      with ra as (
        select a.id from article a
        where a.published_at >= ${COVERAGE_SINCE}::date and ${isReferendum}),
      hits as (
        select sa.story_id, count(*) n from ra
        join story_article sa on sa.article_id = ra.id group by 1)
      select s.id,
        coalesce((select ss.title from story_summary ss where ss.story_id = s.id order by ss.id desc limit 1), s.title) title,
        count(*)::int articles,
        array_agg(a.news_provider_key) keys
      from hits h
      join story s on s.id = h.story_id
      join story_article sa on sa.story_id = s.id
      join article a on a.id = sa.article_id
      where s.merged_into_story_id is null
      group by s.id, s.title, s.last_article_published_at, h.n
      having h.n::float / count(*) >= 0.2 and count(*) <= ${MAX_STORY_ARTICLES}
      order by (s.last_article_published_at > now() - interval '2 days') desc, h.n desc
      limit ${MAX_STORIES}`),
  ])) as unknown as [
    { rows: { key: string; bias_rating: string | null }[] },
    { rows: { k: string; n: number }[] },
    { rows: { id: number; title: string; articles: number; keys: string[] }[] },
  ];

  const ratingOf = new Map(providers.rows.map((p) => [p.key, p.bias_rating]));
  const sideOf = (key: string) => biasSide(ratingOf.get(key) ?? null);

  const totals = empty();
  for (const row of perOutlet.rows) {
    const side = sideOf(row.k);
    if (side) totals[side] += Number(row.n);
  }

  // Stories active in the last two days first, most referendum headlines first.
  const picked = stories.rows.map((row) => {
    const bySide = empty();
    for (const key of row.keys) {
      const side = sideOf(key);
      if (side) bySide[side] += 1;
    }
    return {
      id: Number(row.id),
      title: row.title,
      articles: Number(row.articles),
      bySide,
    };
  });

  return { totals, stories: picked };
}
