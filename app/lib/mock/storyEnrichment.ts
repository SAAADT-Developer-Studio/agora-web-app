/**
 * MOCK: to be computed by the scraper.
 *
 * Story enrichment for the layout experiment on `/zgodba/:storyId`. Every
 * field here is derived deterministically from the story's real member
 * articles (titles, summaries, outlets, publish times) so it looks plausible
 * on any story, but none of it is stored anywhere yet. The scraper would own
 * the real versions (LLM labels, embedding clusters, wire-copy detection);
 * the page reads them through `StoryPageData.enrichment` and must keep
 * working when the field is absent.
 */
import { biasSide, type BiasSide } from "~/utils/biasSide";

type EnrichableArticle = {
  id: number;
  title: string;
  summary: string | null;
  publishedAt: string;
  newsProviderKey: string;
  newsProvider: { biasRating: string | null };
};

/**
 * MOCK: to be computed by the scraper.
 * A distinct turn in the story (a burst of coverage about one thing). The
 * scraper would cluster members by embedding within time windows and have the
 * LLM write `label`; here the label is the burst's most central headline.
 */
export type StoryDevelopment = {
  id: string;
  label: string;
  /** ISO. Oldest and newest member. */
  startAt: string;
  endAt: string;
  /** Newest first. */
  articleIds: number[];
  /** The member that best stands for the development. */
  leadArticleId: number;
  /** Coverage landed after the current summary was written. */
  isAfterSummary: boolean;
};

/**
 * MOCK: to be computed by the scraper.
 * Near-identical headlines from different outlets (mostly STA wire copy).
 * The scraper would compare title + lede embeddings (or STA attribution).
 */
export type StoryEchoGroup = {
  id: string;
  /** The headline the copies share (the earliest copy's). */
  headline: string;
  /** Newest first; the earliest copy is `leadArticleId`. */
  articleIds: number[];
  leadArticleId: number;
  /** "wire": the same text verbatim; "rewrite": the same angle, lightly reworded. */
  kind: "wire" | "rewrite";
};

/**
 * MOCK: to be computed by the scraper.
 * How one side of the spectrum told the story. The scraper would ask the LLM
 * for a one-line framing; here: the side's most central headline plus the
 * words that side uses far more than the others.
 */
export type StorySideFraming = {
  side: BiasSide;
  articleCount: number;
  providerCount: number;
  representativeArticleId: number;
  /** Words this side uses noticeably more than the rest (stemmed, shown as written). */
  distinctiveTerms: string[];
};

export type StoryPickReason =
  | "first"
  | "latest"
  | "detail"
  | "left"
  | "center"
  | "right";

/**
 * MOCK: to be computed by the scraper.
 * A few articles worth opening, each with the reason it was picked.
 */
export type StoryPick = { articleId: number; reason: StoryPickReason };

export type StoryEnrichment = {
  developments: StoryDevelopment[];
  echoGroups: StoryEchoGroup[];
  framing: StorySideFraming[];
  picks: StoryPick[];
  /** The earliest member: the outlet that broke the story. */
  firstReportArticleId: number | null;
};

const STOPWORDS = new Set(
  `in ali pa da je so se bo bodo bi na v za z s k h o po pri od do iz ob
  ki ko ker kot ter tudi še ne ni le že bil bila bilo bili smo ste sem si
  to ta te ti tega temu tem tej teh njih njegov njena njen kaj kdo kako zakaj
  kje kam koliko kdaj zdaj danes jutri včeraj spet znova novi nova novo nove
  več manj zelo vse vsi vseh vsem ga jo jih mu ji jim nas vas naj lahko
  med nad pod pred proti brez preko čez skozi glede zaradi kljub
  the a an of`.split(/\s+/),
);

/** Lowercased words with a crude Slovenian stem (first five letters). */
export function titleTokens(text: string): Map<string, string> {
  const tokens = new Map<string, string>();
  for (const raw of text.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (raw.length < 3 || STOPWORDS.has(raw) || /^\d+$/.test(raw)) continue;
    const stem = raw.slice(0, 5);
    if (!tokens.has(stem)) tokens.set(stem, raw);
  }
  return tokens;
}

function jaccard(a: Set<string>, b: Set<string>) {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const t of a) if (b.has(t)) shared += 1;
  return shared / (a.size + b.size - shared);
}

function normalizedTitle(title: string) {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** The member whose title shares the most with the others. */
function medoid<T extends { id: number }>(
  items: T[],
  stems: Map<number, Set<string>>,
): T {
  let best = items[0];
  let bestScore = -1;
  for (const item of items) {
    const own = stems.get(item.id)!;
    let score = 0;
    for (const other of items) {
      if (other !== item) score += jaccard(own, stems.get(other.id)!);
    }
    // Ties go to the earlier item (items are newest first: later index).
    if (score >= bestScore) {
      best = item;
      bestScore = score;
    }
  }
  return best;
}

/** Days further apart than this are separate developments even on one topic. */
const DEVELOPMENT_GAP_MS = 48 * 60 * 60 * 1000;
/** Overlap of two days' most frequent title words that makes them one development. */
const DEVELOPMENT_JOIN = 0.34;
const DEVELOPMENT_TERMS = 6;
const MAX_DEVELOPMENTS = 7;
/** Copies further apart than this are a recurring headline, not an echo. */
const ECHO_WINDOW_MS = 36 * 60 * 60 * 1000;
const ECHO_WIRE = 0.85;
const ECHO_REWRITE = 0.6;
const MAX_PICKS = 5;

/**
 * MOCK: to be computed by the scraper.
 * `articles` must be newest first (as the loader sorts them).
 */
export function mockStoryEnrichment(
  articles: EnrichableArticle[],
  summaryCreatedAt: string | null,
): StoryEnrichment {
  if (articles.length === 0) {
    return {
      developments: [],
      echoGroups: [],
      framing: [],
      picks: [],
      firstReportArticleId: null,
    };
  }
  const stems = new Map<number, Set<string>>();
  const words = new Map<number, Map<string, string>>();
  for (const a of articles) {
    const tokens = titleTokens(a.title);
    words.set(a.id, tokens);
    stems.set(a.id, new Set(tokens.keys()));
  }
  const byId = new Map(articles.map((a) => [a.id, a]));
  const oldestFirst = [...articles].reverse();

  return {
    developments: buildDevelopments(oldestFirst, stems, summaryCreatedAt),
    echoGroups: buildEchoGroups(oldestFirst, stems),
    framing: buildFraming(articles, stems, words),
    picks: buildPicks(articles, stems, byId),
    firstReportArticleId: oldestFirst[0].id,
  };
}

/** Time between the end of one run of articles and the start of the next. */
function gapMs(before: EnrichableArticle[], after: EnrichableArticle[]) {
  return Date.parse(after[0].publishedAt) - Date.parse(before.at(-1)!.publishedAt);
}

const dayKey = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Ljubljana",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function buildDevelopments(
  oldestFirst: EnrichableArticle[],
  stems: Map<number, Set<string>>,
  summaryCreatedAt: string | null,
): StoryDevelopment[] {
  type Unit = { items: EnrichableArticle[] };
  const topTerms = (unit: Unit) => {
    const counts = new Map<string, number>();
    for (const a of unit.items) {
      for (const t of stems.get(a.id)!) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    return new Set(
      [...counts]
        .sort((a, b) => b[1] - a[1])
        .slice(0, DEVELOPMENT_TERMS)
        .map(([t]) => t),
    );
  };

  // Start from calendar days (Ljubljana), the rhythm news actually moves in.
  let units: Unit[] = [];
  for (const article of oldestFirst) {
    const key = dayKey.format(new Date(article.publishedAt));
    const last = units.at(-1);
    if (last && dayKey.format(new Date(last.items[0].publishedAt)) === key) {
      last.items.push(article);
    } else {
      units.push({ items: [article] });
    }
  }

  // Neighbouring days about the same thing are one development.
  const merged: Unit[] = [];
  for (const unit of units) {
    const prev = merged.at(-1);
    if (
      prev &&
      (unit.items.length === 1 ||
        (gapMs(prev.items, unit.items) <= DEVELOPMENT_GAP_MS &&
          jaccard(topTerms(prev), topTerms(unit)) >= DEVELOPMENT_JOIN))
    ) {
      prev.items.push(...unit.items);
    } else {
      merged.push(unit);
    }
  }
  units = merged;

  // Too many turns stop being a summary: fold the smallest into its closer
  // neighbour until the timeline fits.
  while (units.length > MAX_DEVELOPMENTS) {
    let smallest = 0;
    for (let i = 1; i < units.length; i++) {
      if (units[i].items.length < units[smallest].items.length) smallest = i;
    }
    const left = units[smallest - 1];
    const right = units[smallest + 1];
    const target =
      !right ||
      (left &&
        jaccard(topTerms(left), topTerms(units[smallest])) >=
          jaccard(topTerms(right), topTerms(units[smallest])))
        ? smallest - 1
        : smallest + 1;
    const [a, b] = [Math.min(target, smallest), Math.max(target, smallest)];
    units.splice(a, 2, { items: [...units[a].items, ...units[b].items] });
  }

  const summaryAt = summaryCreatedAt ? Date.parse(summaryCreatedAt) : null;
  return units
    .map((unit, index): StoryDevelopment => {
      const lead = medoid(unit.items, stems);
      const startAt = unit.items[0].publishedAt;
      const endAt = unit.items.at(-1)!.publishedAt;
      return {
        id: `razvoj-${index + 1}`,
        label: lead.title,
        startAt,
        endAt,
        articleIds: [...unit.items].reverse().map((a) => a.id),
        leadArticleId: lead.id,
        isAfterSummary: summaryAt != null && Date.parse(startAt) > summaryAt,
      };
    })
    .reverse();
}

function buildEchoGroups(
  oldestFirst: EnrichableArticle[],
  stems: Map<number, Set<string>>,
): StoryEchoGroup[] {
  const groups: {
    lead: EnrichableArticle;
    items: EnrichableArticle[];
    wire: boolean;
  }[] = [];
  for (const article of oldestFirst) {
    const own = stems.get(article.id)!;
    const norm = normalizedTitle(article.title);
    let home: (typeof groups)[number] | null = null;
    let wire = false;
    for (const group of groups) {
      if (
        Date.parse(article.publishedAt) - Date.parse(group.lead.publishedAt) >
        ECHO_WINDOW_MS
      ) {
        continue;
      }
      const sameText = normalizedTitle(group.lead.title) === norm;
      const overlap = jaccard(own, stems.get(group.lead.id)!);
      if (sameText || overlap >= ECHO_REWRITE) {
        home = group;
        wire = sameText || overlap >= ECHO_WIRE;
        break;
      }
    }
    if (home) {
      home.items.push(article);
      home.wire &&= wire;
    } else {
      groups.push({ lead: article, items: [article], wire: true });
    }
  }
  return groups
    .filter(
      (g) => new Set(g.items.map((a) => a.newsProviderKey)).size >= 2,
    )
    .map((g, index) => ({
      id: `echo-${index}`,
      headline: g.lead.title,
      articleIds: [...g.items].reverse().map((a) => a.id),
      leadArticleId: g.lead.id,
      kind: g.wire ? ("wire" as const) : ("rewrite" as const),
    }));
}

function buildFraming(
  articles: EnrichableArticle[],
  stems: Map<number, Set<string>>,
  words: Map<number, Map<string, string>>,
): StorySideFraming[] {
  const sides: BiasSide[] = ["left", "center", "right"];
  const bySide = new Map<BiasSide, EnrichableArticle[]>();
  for (const a of articles) {
    const side = biasSide(a.newsProvider.biasRating);
    if (!side) continue;
    bySide.set(side, [...(bySide.get(side) ?? []), a]);
  }
  const share = (items: EnrichableArticle[]) => {
    const counts = new Map<string, number>();
    for (const a of items) {
      for (const t of stems.get(a.id)!) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    return counts;
  };
  const usedTitles = new Set<string>();
  return sides.flatMap((side): StorySideFraming[] => {
    const items = bySide.get(side) ?? [];
    if (items.length === 0) return [];
    const rest = articles.filter(
      (a) => biasSide(a.newsProvider.biasRating) !== side,
    );
    const mine = share(items);
    const theirs = share(rest);
    const spelled = new Map<string, string>();
    for (const a of items) {
      for (const [stem, word] of words.get(a.id)!) {
        if (!spelled.has(stem)) spelled.set(stem, word);
      }
    }
    const distinctive = [...mine]
      .filter(([, n]) => n >= 2 || items.length <= 3)
      .map(([t, n]) => {
        const own = n / items.length;
        const other = rest.length ? (theirs.get(t) ?? 0) / rest.length : 0;
        return { t, lift: own - other, own };
      })
      .filter((x) => x.lift > 0.05)
      .sort((a, b) => b.lift - a.lift || b.own - a.own)
      .slice(0, 4);
    const distinctiveTerms = distinctive.map((x) => spelled.get(x.t)!);
    // The headline that carries most of the side's own words, and not one
    // another side already stands behind.
    const central = medoid(items, stems);
    const candidates = items.filter(
      (a) => !usedTitles.has(normalizedTitle(a.title)),
    );
    const representative =
      [...(candidates.length ? candidates : items)].sort(
        (a, b) =>
          distinctive.reduce((n, x) => n + (stems.get(b.id)!.has(x.t) ? x.lift : 0), 0) -
            distinctive.reduce((n, x) => n + (stems.get(a.id)!.has(x.t) ? x.lift : 0), 0) ||
          Number(b.id === central.id) - Number(a.id === central.id),
      )[0];
    usedTitles.add(normalizedTitle(representative.title));
    return [
      {
        side,
        articleCount: items.length,
        providerCount: new Set(items.map((a) => a.newsProviderKey)).size,
        representativeArticleId: representative.id,
        distinctiveTerms,
      },
    ];
  });
}

function buildPicks(
  articles: EnrichableArticle[],
  stems: Map<number, Set<string>>,
  byId: Map<number, EnrichableArticle>,
): StoryPick[] {
  const picks: StoryPick[] = [];
  const taken = new Set<number>();
  const usedOutlets = new Set<string>();
  const add = (article: EnrichableArticle | undefined, reason: StoryPickReason) => {
    if (!article || taken.has(article.id) || picks.length >= MAX_PICKS) return;
    taken.add(article.id);
    usedOutlets.add(article.newsProviderKey);
    picks.push({ articleId: article.id, reason });
  };
  // Single-article stories have nothing to pick between.
  if (articles.length < 3) return [];

  // The newest article already tops every list, so it isn't a pick.
  add(articles.at(-1), "first");
  const detailed = articles
    .filter((a) => !taken.has(a.id))
    .sort((a, b) => (b.summary?.length ?? 0) - (a.summary?.length ?? 0))[0];
  if (detailed?.summary && detailed.summary.length > 280) add(detailed, "detail");

  for (const side of ["left", "right", "center"] as const) {
    const pool = articles.filter(
      (a) =>
        biasSide(a.newsProvider.biasRating) === side &&
        !taken.has(a.id) &&
        !usedOutlets.has(a.newsProviderKey),
    );
    if (pool.length === 0) continue;
    // The side's most central headline among its newer half.
    add(byId.get(medoid(pool.slice(0, Math.max(3, Math.ceil(pool.length / 2))), stems).id), side);
  }
  return picks;
}
