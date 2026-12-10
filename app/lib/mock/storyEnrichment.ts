import type { StoryArticle, StoryProviderSummary } from "~/components/story-page";
import { formatSlovenianShortDate } from "~/lib/date";
import { biasSide, type BiasSide } from "~/utils/biasSide";
import { groupByDay } from "~/utils/groupByDay";
import type { StoryBullet } from "~/utils/storySummary";

// MOCK: to be computed by the scraper
export type SyndicatedGroup = {
  /** Representative article kept visible in primary lists. */
  primaryArticleId: number;
  /** Near-duplicate / wire-copy articles folded under the primary article. */
  duplicateArticleIds: number[];
  /** Short Slovenian label, e.g. "STA" or "Podobno poročanje". */
  wireLabel: string;
};

// MOCK: to be computed by the scraper
export type SideFramingSummary = {
  side: BiasSide;
  articleCount: number;
  providerCount: number;
  /** Best representative article for this political lean (null if blindspot/silent). */
  leadArticleId: number | null;
  /** Concise Slovenian note describing this side's coverage or explicit absence. */
  framingNote: string;
  /** Up to 3 recurring focal terms distinctive to this side's headlines. */
  focusTerms: string[];
};

// MOCK: to be computed by the scraper
export type StorySubtopic = {
  id: string;
  /** Concise Slovenian sub-topic heading. */
  label: string;
  /** Linked summary bullet index (0-based) if anchored to a bullet. */
  bulletIndex: number | null;
  /** 1–2 highest-signal articles across different outlets/sides worth reading first. */
  leadArticleIds: number[];
  /** All article IDs belonging to this sub-topic, newest first. */
  articleIds: number[];
  /** Article count split by bias side within this sub-topic. */
  biasCounts: Record<BiasSide, number>;
};

// MOCK: to be computed by the scraper
export type StoryDevelopment = {
  id: string;
  /** Calendar day key (YYYY-MM-DD in Europe/Ljubljana). */
  dayKey: string;
  /** ISO timestamp of the newest article in this development phase. */
  latestAt: string;
  /** ISO timestamp of the earliest article in this development phase. */
  earliestAt: string;
  /** Stage label, e.g. "Najnovejše", "Vrhunec poročanja", "Nadaljnji razvoj", "Začetek". */
  stageLabel: string;
  /** Short Slovenian time-window label (date or part of day). */
  periodLabel: string;
  /** Milestone headline derived from the wave's lead article. */
  headline: string;
  /** Concise Slovenian note explaining what changed or which outlets joined in this wave. */
  changeNote: string;
  /** 1–3 key representative articles (diverse sides, non-syndicated preferred). */
  keyArticleIds: number[];
  /** All article IDs in this development wave, newest first. */
  articleIds: number[];
  biasCounts: Record<BiasSide, number>;
};

// MOCK: to be computed by the scraper
export type StoryEnrichment = {
  // MOCK: to be computed by the scraper (earliest original non-wire report in story_article)
  firstToReportArticleId: number | null;
  // MOCK: to be computed by the scraper (near-duplicate / wire-copy clustering via embedding cosine > 0.92 or STA match)
  syndicatedGroups: SyndicatedGroup[];
  // MOCK: to be computed by the scraper (LLM per-side framing analysis grouped by biasSide)
  sideFraming: SideFramingSummary[];
  // MOCK: to be computed by the scraper (intra-story sub-clustering on article embeddings + LLM sub-topic label)
  subtopics: StorySubtopic[];
  // MOCK: to be computed by the scraper (temporal wave detection + LLM "what changed" milestone summary)
  developments: StoryDevelopment[];
};

const SLOVENIAN_STOPWORDS = new Set([
  "avgust",
  "avgusta",
  "april",
  "aprila",
  "bila",
  "bile",
  "bili",
  "bilo",
  "bodo",
  "brez",
  "cent",
  "centa",
  "centi",
  "centov",
  "četrtek",
  "četrtka",
  "danes",
  "december",
  "decembra",
  "drug",
  "druga",
  "druge",
  "drugi",
  "drugo",
  "evra",
  "evro",
  "evrov",
  "februar",
  "februarja",
  "foto",
  "glede",
  "imajo",
  "januar",
  "januarja",
  "julij",
  "julija",
  "junij",
  "junija",
  "jutri",
  "kadar",
  "kako",
  "kateri",
  "katero",
  "kdaj",
  "kjer",
  "kmalu",
  "konec",
  "lahko",
  "leta",
  "leto",
  "liter",
  "litrov",
  "ljudi",
  "ljudje",
  "maja",
  "manj",
  "marec",
  "marca",
  "mediji",
  "medijev",
  "mesec",
  "mesecev",
  "mora",
  "morajo",
  "morda",
  "naprej",
  "nato",
  "nedelja",
  "nedelje",
  "nedeljo",
  "nekaj",
  "neki",
  "niso",
  "niti",
  "nova",
  "nove",
  "november",
  "novembra",
  "novi",
  "novo",
  "novic",
  "novice",
  "okoli",
  "oktober",
  "oktobra",
  "ostaja",
  "petek",
  "petka",
  "podatki",
  "polnoč",
  "polnoči",
  "ponedeljek",
  "ponedeljka",
  "pove",
  "povedal",
  "povedala",
  "prav",
  "pravi",
  "pravijo",
  "pred",
  "prej",
  "preko",
  "prihodnji",
  "proti",
  "prva",
  "prve",
  "prvi",
  "prvo",
  "samo",
  "september",
  "septembra",
  "sicer",
  "skupaj",
  "slovenija",
  "slovenije",
  "sloveniji",
  "slovenijo",
  "slovenski",
  "slovenskih",
  "sobota",
  "sobote",
  "soboto",
  "spet",
  "sreda",
  "srede",
  "sredo",
  "sta",
  "stvari",
  "svoj",
  "svoja",
  "svoje",
  "svoji",
  "svojo",
  "tako",
  "teden",
  "tedna",
  "tednov",
  "tega",
  "temu",
  "toda",
  "torek",
  "torka",
  "torej",
  "tudi",
  "tukaj",
  "vendar",
  "vceraj",
  "včeraj",
  "več",
  "vedno",
  "veliko",
  "video",
  "vsaj",
  "vsak",
  "vseh",
  "vsem",
  "vsega",
  "zakaj",
  "zaradi",
  "zdaj",
  "zelo",
  "znova",
  "živo",
]);

const TIME_ZONE = "Europe/Ljubljana";

const ljubljanaHourFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  hourCycle: "h23",
  hour: "2-digit",
});

function getLjubljanaHour(iso: string): number {
  const hour = Number(ljubljanaHourFormatter.format(new Date(iso)));
  return Number.isNaN(hour) ? 12 : hour % 24;
}

/**
 * Simple deterministic Slovenian word normalization:
 * lowercases, strips punctuation, removes stopwords and short tokens,
 * and folds inflections via a 6-character stem while keeping surface forms.
 */
function extractTokens(text: string): { stem: string; surface: string }[] {
  const words = text
    .toLowerCase()
    .replace(/[«»„“"'()[\]:;,.!?–—/\\|]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  const result: { stem: string; surface: string }[] = [];
  for (const word of words) {
    if (word.length < 4) continue;
    if (/^\d+$/.test(word)) continue;
    if (SLOVENIAN_STOPWORDS.has(word)) continue;
    const stem = word.length > 6 ? word.slice(0, 6) : word;
    result.push({ stem, surface: word });
  }
  return result;
}

function tokenStemSet(text: string): Set<string> {
  return new Set(extractTokens(text).map((t) => t.stem));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function hasStaMarker(article: StoryArticle): boolean {
  const author = article.author ?? "";
  const summary = article.summary ?? "";
  return (
    /\bSTA\b/.test(author) ||
    /Slovenska tiskovna agencija/i.test(author) ||
    /\(STA\)|\bSTA\b/.test(summary.slice(0, 140))
  );
}

function countByBiasSide(articles: readonly StoryArticle[]): Record<BiasSide, number> {
  const counts: Record<BiasSide, number> = { left: 0, center: 0, right: 0 };
  for (const article of articles) {
    const side = biasSide(article.newsProvider.biasRating);
    if (side) counts[side] += 1;
  }
  return counts;
}

function providerRankScore(article: StoryArticle): number {
  // Lower is better: better provider rank, has summary, has image.
  const summaryBonus = article.summary && article.summary.trim().length > 20 ? -8 : 0;
  const imageBonus = article.imageUrls && article.imageUrls.length > 0 ? -3 : 0;
  const staPenalty = hasStaMarker(article) ? 6 : 0;
  return article.newsProvider.rank + summaryBonus + imageBonus + staPenalty;
}

function slInflect(
  count: number,
  one: string,
  two: string,
  few: string,
  many: string,
): string {
  const mod100 = Math.abs(count) % 100;
  if (mod100 === 1) return one;
  if (mod100 === 2) return two;
  if (mod100 === 3 || mod100 === 4) return few;
  return many;
}

/**
 * Derive a concise, natural Slovenian label from a bullet sentence or headline
 * without awkward mid-word cuts or splitting inside Slovenian decimal numbers (e.g. 1,395).
 */
function conciseClause(text: string, maxLen = 64): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean.replace(/[.!?]+$/, "");

  // Prefer breaking at an early colon, semicolon, or em-dash if long enough.
  const pauseIdx = clean.search(/[:;–—]/);
  if (pauseIdx >= 20 && pauseIdx <= maxLen) {
    return clean.slice(0, pauseIdx).trim();
  }

  // Only break at a clause comma followed by whitespace (never decimal commas like 1,395).
  const commaMatch = /,\s+/.exec(clean);
  if (commaMatch && commaMatch.index >= 24 && commaMatch.index <= maxLen) {
    return clean.slice(0, commaMatch.index).trim();
  }

  const cut = clean.slice(0, maxLen - 1);
  const lastSpace = cut.lastIndexOf(" ");
  const base = lastSpace > maxLen * 0.55 ? cut.slice(0, lastSpace) : cut;
  return `${base.replace(/[\s,;:.–-]+$/, "")}…`;
}

/**
 * MOCK: to be computed by the scraper.
 * Detects near-duplicate / STA wire-copy groups deterministically from title
 * token Jaccard similarity and STA attribution markers.
 */
function detectSyndicatedGroups(articles: readonly StoryArticle[]): SyndicatedGroup[] {
  if (articles.length < 3) return [];

  const titleSets = new Map<number, Set<string>>();
  for (const article of articles) {
    titleSets.set(article.id, tokenStemSet(article.title));
  }

  const EIGHTEEN_HOURS_MS = 18 * 60 * 60 * 1000;
  const visited = new Set<number>();
  const groups: SyndicatedGroup[] = [];

  for (let i = 0; i < articles.length; i++) {
    const seed = articles[i];
    if (visited.has(seed.id)) continue;

    const seedTime = Date.parse(seed.publishedAt);
    const seedTokens = titleSets.get(seed.id)!;
    if (seedTokens.size < 3) continue;

    const members: StoryArticle[] = [seed];
    const seenProviders = new Set([seed.newsProviderKey]);

    for (let j = i + 1; j < articles.length; j++) {
      const candidate = articles[j];
      if (visited.has(candidate.id)) continue;
      if (seenProviders.has(candidate.newsProviderKey)) continue;

      const timeDiff = Math.abs(seedTime - Date.parse(candidate.publishedAt));
      if (timeDiff > EIGHTEEN_HOURS_MS) continue;

      const sim = jaccard(seedTokens, titleSets.get(candidate.id)!);
      const bothSta = hasStaMarker(seed) && hasStaMarker(candidate) && sim >= 0.34;
      if (sim >= 0.52 || bothSta) {
        members.push(candidate);
        seenProviders.add(candidate.newsProviderKey);
      }
    }

    if (members.length >= 2) {
      for (const m of members) visited.add(m.id);
      const sorted = [...members].sort(
        (a, b) =>
          providerRankScore(a) - providerRankScore(b) ||
          Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
      );
      const primary = sorted[0];
      const isSta = members.some(hasStaMarker);
      groups.push({
        primaryArticleId: primary.id,
        duplicateArticleIds: sorted.slice(1).map((m) => m.id),
        wireLabel: isSta ? "STA" : "Podobno poročanje",
      });
    }
  }

  return groups;
}

/**
 * MOCK: to be computed by the scraper.
 * Finds the earliest original (preferring non-wire) article in the story.
 */
function detectFirstToReport(articles: readonly StoryArticle[]): number | null {
  if (articles.length < 2) return null;
  const chronological = [...articles].sort(
    (a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt),
  );
  const earliestTime = Date.parse(chronological[0].publishedAt);
  // If an original (non-STA) report landed within 10 minutes of the earliest wire copy, credit it.
  const nonStaEarly = chronological.find(
    (a) =>
      !hasStaMarker(a) && Date.parse(a.publishedAt) - earliestTime <= 10 * 60 * 1000,
  );
  return (nonStaEarly ?? chronological[0]).id;
}

/**
 * MOCK: to be computed by the scraper.
 * Synthesizes per-side framing summaries (left / center / right) from real
 * headlines and outlets without inventing external claims.
 */
function buildSideFraming(
  articles: readonly StoryArticle[],
  duplicateIds: ReadonlySet<number>,
): SideFramingSummary[] {
  const sides: BiasSide[] = ["left", "center", "right"];
  const articlesBySide = new Map<BiasSide, StoryArticle[]>();
  for (const side of sides) {
    articlesBySide.set(
      side,
      articles.filter((a) => biasSide(a.newsProvider.biasRating) === side),
    );
  }

  // Compute global stem frequencies across all articles so we can surface terms
  // that are disproportionately emphasized by a given side.
  const globalStemCounts = new Map<string, number>();
  for (const article of articles) {
    const seen = new Set<string>();
    for (const { stem } of extractTokens(article.title)) {
      if (seen.has(stem)) continue;
      seen.add(stem);
      globalStemCounts.set(stem, (globalStemCounts.get(stem) ?? 0) + 1);
    }
  }

  return sides.map((side) => {
    const group = articlesBySide.get(side) ?? [];
    const uniqueProviders = Array.from(
      new Map(group.map((a) => [a.newsProviderKey, a.newsProvider])).values(),
    );

    if (group.length === 0) {
      return {
        side,
        articleCount: 0,
        providerCount: 0,
        leadArticleId: null,
        framingNote: "Mediji te usmeritve o tej zgodbi niso poročali.",
        focusTerms: [],
      };
    }

    // Prefer a non-duplicate, high-ranked, recent article with a summary.
    const ranked = [...group].sort((a, b) => {
      const dupDiff = Number(duplicateIds.has(a.id)) - Number(duplicateIds.has(b.id));
      if (dupDiff !== 0) return dupDiff;
      const scoreDiff = providerRankScore(a) - providerRankScore(b);
      if (Math.abs(scoreDiff) > 4) return scoreDiff;
      return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
    });
    const lead = ranked[0];

    // Find distinctive terms emphasized in this side's headlines.
    const sideStemCounts = new Map<string, { count: number; surface: string }>();
    for (const article of group) {
      const seen = new Set<string>();
      for (const { stem, surface } of extractTokens(article.title)) {
        if (seen.has(stem)) continue;
        seen.add(stem);
        const existing = sideStemCounts.get(stem);
        if (existing) existing.count += 1;
        else sideStemCounts.set(stem, { count: 1, surface });
      }
    }

    const totalArticles = Math.max(articles.length, 1);
    const focusTerms = [...sideStemCounts.entries()]
      .filter(([stem, entry]) => {
        const minCount = group.length >= 3 ? 2 : 1;
        if (entry.count < minCount) return false;
        // Skip terms present in >75% of all articles across the story (shared topic words).
        const globalShare = (globalStemCounts.get(stem) ?? 0) / totalArticles;
        return globalShare < 0.75 || group.length <= 3;
      })
      .map(([stem, entry]) => {
        const sideRate = entry.count / group.length;
        const globalRate = (globalStemCounts.get(stem) ?? 1) / totalArticles;
        const lift = sideRate / (globalRate + 0.08);
        return { surface: entry.surface, score: lift * Math.log2(entry.count + 1.5) };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((t) => t.surface);

    const providerNames = uniqueProviders
      .slice(0, 2)
      .map((p) => p.name)
      .join(", ");
    const restCount = uniqueProviders.length - Math.min(uniqueProviders.length, 2);
    const outletText =
      restCount > 0 ? `${providerNames} in še ${restCount}` : providerNames;

    const framingNote = `${outletText} (${group.length} ${slInflect(group.length, "članek", "članka", "članki", "člankov")}).`;

    return {
      side,
      articleCount: group.length,
      providerCount: uniqueProviders.length,
      leadArticleId: lead.id,
      framingNote,
      focusTerms,
    };
  });
}

/**
 * Pick 1–2 highest-signal lead articles from a subset, preferring unique
 * outlets, non-duplicate wire copies, and contrasting bias sides.
 */
function pickLeadArticles(
  candidates: readonly StoryArticle[],
  duplicateIds: ReadonlySet<number>,
  maxLeads = 2,
): number[] {
  if (candidates.length === 0) return [];
  const ranked = [...candidates].sort((a, b) => {
    const dupDiff = Number(duplicateIds.has(a.id)) - Number(duplicateIds.has(b.id));
    if (dupDiff !== 0) return dupDiff;
    const rankDiff = providerRankScore(a) - providerRankScore(b);
    if (Math.abs(rankDiff) > 5) return rankDiff;
    return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
  });

  const picked: StoryArticle[] = [ranked[0]];
  if (maxLeads <= 1 || ranked.length === 1) return picked.map((a) => a.id);

  const firstSide = biasSide(ranked[0].newsProvider.biasRating);
  const firstProvider = ranked[0].newsProviderKey;

  // Prefer a second article from a different outlet AND different bias side.
  const contrasting = ranked.find(
    (a) =>
      a.id !== ranked[0].id &&
      a.newsProviderKey !== firstProvider &&
      biasSide(a.newsProvider.biasRating) !== firstSide,
  );
  if (contrasting) {
    picked.push(contrasting);
  } else {
    const otherOutlet = ranked.find(
      (a) => a.id !== ranked[0].id && a.newsProviderKey !== firstProvider,
    );
    if (otherOutlet) picked.push(otherOutlet);
  }

  return picked.slice(0, maxLeads).map((a) => a.id);
}

/**
 * MOCK: to be computed by the scraper.
 * Clusters articles into 2–5 semantic sub-topics anchored on the story's
 * summary bullets (or title-token overlap when no bullets exist).
 */
function buildSubtopics(
  articles: readonly StoryArticle[],
  bullets: readonly StoryBullet[],
  duplicateIds: ReadonlySet<number>,
): StorySubtopic[] {
  // Short stories do not benefit from artificial sub-topic boxes.
  if (articles.length < 5) return [];

  const articleTokenMap = new Map<number, Set<string>>();
  for (const article of articles) {
    articleTokenMap.set(
      article.id,
      tokenStemSet(`${article.title} ${article.summary ?? ""}`),
    );
  }

  // Case 1: Anchor sub-topics on existing summary bullets when they match well,
  // and cluster any unmatched newer wave (e.g. developing stories that moved past older bullets)
  // into their own titled sub-topics so 40 articles never collapse into an outdated bullet.
  if (bullets.length >= 2) {
    const bulletBuckets: {
      id: string;
      label: string;
      bulletIndex: number | null;
      tokens: Set<string>;
      explicitIds: Set<number>;
      members: StoryArticle[];
    }[] = bullets.slice(0, 5).map((bullet, index) => ({
      id: `bullet-${index}`,
      label: conciseClause(bullet.text, 64),
      bulletIndex: index,
      tokens: tokenStemSet(bullet.text),
      explicitIds: new Set(bullet.articleIds),
      members: [],
    }));
    const otherMembers: StoryArticle[] = [];

    for (const article of articles) {
      // 1. Direct citation match from the LLM bullet.
      const cited = bulletBuckets.find((b) => b.explicitIds.has(article.id));
      if (cited) {
        cited.members.push(article);
        continue;
      }

      // 2. Strong token overlap with bullet text (title tokens weighted higher).
      const titleTokens = tokenStemSet(article.title);
      const bodyTokens = articleTokenMap.get(article.id)!;
      let bestBucket: (typeof bulletBuckets)[number] | null = null;
      let bestScore = 0;
      for (const bucket of bulletBuckets) {
        const titleSim = jaccard(titleTokens, bucket.tokens);
        const bodySim = jaccard(bodyTokens, bucket.tokens);
        const score = titleSim * 0.7 + bodySim * 0.3;
        if (score > bestScore) {
          bestScore = score;
          bestBucket = bucket;
        }
      }

      if (bestBucket && bestScore >= 0.14) {
        bestBucket.members.push(article);
      } else {
        otherMembers.push(article);
      }
    }

    const nonEmpty = bulletBuckets.filter((b) => b.members.length > 0);

    // If many articles didn't tightly match the existing bullets, split those into
    // 1–2 fresh topical clusters derived from their own lead headlines!
    if (otherMembers.length >= 8) {
      const freshClusters: {
        seed: StoryArticle;
        tokens: Set<string>;
        members: StoryArticle[];
      }[] = [];
      for (const article of otherMembers) {
        const tokens = tokenStemSet(article.title);
        let best: (typeof freshClusters)[number] | null = null;
        let bestSim = 0;
        for (const c of freshClusters) {
          const sim = jaccard(tokens, c.tokens);
          if (sim > bestSim) {
            bestSim = sim;
            best = c;
          }
        }
        if (best && bestSim >= 0.18) {
          best.members.push(article);
          for (const t of tokens) best.tokens.add(t);
        } else if (freshClusters.length < 2) {
          freshClusters.push({
            seed: article,
            tokens: new Set(tokens),
            members: [article],
          });
        } else {
          (best ?? freshClusters[freshClusters.length - 1]).members.push(article);
        }
      }

      // Put fresh clusters FIRST so the newest developments lead the sub-topic list.
      const freshBuckets = freshClusters.map((c, idx) => {
        const leads = pickLeadArticles(c.members, duplicateIds, 1);
        const leadArticle =
          c.members.find((a) => a.id === leads[0]) ?? c.seed;
        return {
          id: `fresh-${idx}`,
          label: conciseClause(leadArticle.title, 64),
          bulletIndex: null as number | null,
          tokens: c.tokens,
          explicitIds: new Set<number>(),
          members: c.members,
        };
      });
      nonEmpty.unshift(...freshBuckets);
    } else if (otherMembers.length > 0) {
      if (otherMembers.length <= 2 && nonEmpty.length > 0) {
        nonEmpty[nonEmpty.length - 1].members.push(...otherMembers);
      } else {
        nonEmpty.push({
          id: "other-coverage",
          label: "Širši odzivi in ostalo poročanje",
          bulletIndex: null,
          tokens: new Set<string>(),
          explicitIds: new Set<number>(),
          members: otherMembers,
        });
      }
    }

    if (nonEmpty.length >= 2) {
      // Keep at most 5 sub-topics by folding tiny 1-article leftovers if >5.
      const capped = nonEmpty.slice(0, 5);
      if (nonEmpty.length > 5) {
        for (const extra of nonEmpty.slice(5)) {
          capped[capped.length - 1].members.push(...extra.members);
        }
      }
      return capped.map((bucket) => {
        const sortedMembers = [...bucket.members].sort(
          (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
        );
        return {
          id: bucket.id,
          label: bucket.label,
          bulletIndex: bucket.bulletIndex,
          leadArticleIds: pickLeadArticles(sortedMembers, duplicateIds, 2),
          articleIds: sortedMembers.map((a) => a.id),
          biasCounts: countByBiasSide(sortedMembers),
        };
      });
    }
  }

  // Case 2: Fallback title-token clustering when there are fewer than 2 bullets.
  const clusters: {
    id: string;
    seed: StoryArticle;
    tokens: Set<string>;
    members: StoryArticle[];
  }[] = [];

  for (const article of articles) {
    const tokens = tokenStemSet(article.title);
    let bestCluster: (typeof clusters)[number] | null = null;
    let bestSim = 0;
    for (const cluster of clusters) {
      const sim = jaccard(tokens, cluster.tokens);
      if (sim > bestSim) {
        bestSim = sim;
        bestCluster = cluster;
      }
    }

    if (bestCluster && bestSim >= 0.18) {
      bestCluster.members.push(article);
      for (const t of tokens) bestCluster.tokens.add(t);
    } else if (clusters.length < 4) {
      clusters.push({
        id: `topic-${clusters.length}`,
        seed: article,
        tokens: new Set(tokens),
        members: [article],
      });
    } else {
      // Fold into the closest existing cluster (or the last one).
      (bestCluster ?? clusters[clusters.length - 1]).members.push(article);
    }
  }

  if (clusters.length < 2) return [];

  return clusters.map((cluster) => {
    const sortedMembers = [...cluster.members].sort(
      (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
    );
    const leads = pickLeadArticles(sortedMembers, duplicateIds, 2);
    const leadArticle =
      sortedMembers.find((a) => a.id === leads[0]) ?? cluster.seed;
    return {
      id: cluster.id,
      label: conciseClause(leadArticle.title, 58),
      bulletIndex: null,
      leadArticleIds: leads,
      articleIds: sortedMembers.map((a) => a.id),
      biasCounts: countByBiasSide(sortedMembers),
    };
  });
}

/**
 * MOCK: to be computed by the scraper.
 * Groups articles into chronological development waves (by day, or time-of-day
 * waves on dense single-day stories) with milestone notes and key articles.
 */
function buildDevelopments(
  articles: readonly StoryArticle[],
  duplicateIds: ReadonlySet<number>,
  firstToReportArticleId: number | null,
): StoryDevelopment[] {
  if (articles.length === 0) return [];

  const newestFirst = [...articles].sort(
    (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
  );
  const byDay = groupByDay(newestFirst);

  type RawWave = {
    id: string;
    dayKey: string;
    periodLabel: string;
    items: StoryArticle[];
  };

  let rawWaves: RawWave[];

  if (byDay.length === 1 && newestFirst.length >= 10) {
    // High-volume single-day breaking story: split into evening / afternoon / morning waves.
    const buckets: Record<"evening" | "afternoon" | "morning", StoryArticle[]> = {
      evening: [],
      afternoon: [],
      morning: [],
    };
    for (const article of newestFirst) {
      const hour = getLjubljanaHour(article.publishedAt);
      if (hour >= 17) buckets.evening.push(article);
      else if (hour >= 11) buckets.afternoon.push(article);
      else buckets.morning.push(article);
    }
    const dayDate = formatSlovenianShortDate(byDay[0].date);
    rawWaves = (
      [
        { key: "evening", label: `${dayDate} · večer`, items: buckets.evening },
        { key: "afternoon", label: `${dayDate} · popoldne`, items: buckets.afternoon },
        { key: "morning", label: `${dayDate} · dopoldne`, items: buckets.morning },
      ] as const
    )
      .filter((w) => w.items.length > 0)
      .map((w) => ({
        id: `${byDay[0].dayKey}-${w.key}`,
        dayKey: byDay[0].dayKey,
        periodLabel: w.label,
        items: w.items,
      }));
  } else if (byDay.length > 6) {
    // Long multi-week story: keep 5 newest days crisp and fold older history into one opening chapter.
    const recentDays = byDay.slice(0, 5).map((group) => ({
      id: `day-${group.dayKey}`,
      dayKey: group.dayKey,
      periodLabel: formatSlovenianShortDate(group.date),
      items: group.items,
    }));
    const olderGroups = byDay.slice(5);
    const olderItems = olderGroups.flatMap((g) => g.items);
    const earliestDay = olderGroups[olderGroups.length - 1];
    const latestOlderDay = olderGroups[0];
    rawWaves = [
      ...recentDays,
      {
        id: `day-earlier-${earliestDay.dayKey}`,
        dayKey: earliestDay.dayKey,
        periodLabel: `${formatSlovenianShortDate(earliestDay.date)} – ${formatSlovenianShortDate(latestOlderDay.date)}`,
        items: olderItems,
      },
    ];
  } else {
    rawWaves = byDay.map((group) => ({
      id: `day-${group.dayKey}`,
      dayKey: group.dayKey,
      periodLabel: formatSlovenianShortDate(group.date),
      items: group.items,
    }));
  }

  // Walk chronologically (oldest -> newest) to know which outlets first joined in each wave.
  const chronological = [...rawWaves].reverse();
  // Measure peak volume among middle waves only (excluding folded opening history).
  const middleWaves = chronological.slice(1, -1);
  const peakCount =
    middleWaves.length > 0
      ? Math.max(...middleWaves.map((w) => w.items.length))
      : 0;
  const seenOutlets = new Set<string>();

  const builtChronological: StoryDevelopment[] = chronological.map((wave, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === chronological.length - 1;
    const isPeak =
      chronological.length >= 3 &&
      !isFirst &&
      !isLast &&
      peakCount >= 4 &&
      wave.items.length === peakCount;

    const stageLabel =
      chronological.length === 1
        ? "Aktualno"
        : isLast
          ? "Najnovejše"
          : isFirst
            ? "Začetek"
            : isPeak
              ? "Vrhunec poročanja"
              : "Nadaljnji razvoj";

    const waveProviders = Array.from(
      new Map(wave.items.map((a) => [a.newsProviderKey, a.newsProvider])).values(),
    );
    const newlyJoined = waveProviders.filter((p) => !seenOutlets.has(p.key));
    for (const p of waveProviders) seenOutlets.add(p.key);

    const keyIds = pickLeadArticles(wave.items, duplicateIds, wave.items.length >= 6 ? 3 : 2);
    // Guarantee the first-to-report article is highlighted in the opening wave.
    if (
      isFirst &&
      firstToReportArticleId != null &&
      wave.items.some((a) => a.id === firstToReportArticleId) &&
      !keyIds.includes(firstToReportArticleId)
    ) {
      keyIds.unshift(firstToReportArticleId);
      if (keyIds.length > 3) keyIds.pop();
    }

    const leadArticle =
      wave.items.find((a) => a.id === keyIds[0]) ?? wave.items[0];
    const earliestArticle = wave.items[wave.items.length - 1];
    const latestArticle = wave.items[0];

    let changeNote: string;
    if (isFirst) {
      const opener =
        wave.items.find((a) => a.id === firstToReportArticleId) ?? earliestArticle;
      const otherOutlets = Math.max(0, waveProviders.length - 1);
      changeNote =
        otherOutlets > 0
          ? `Prvo poročanje: ${opener.newsProvider.name}; sledilo je še ${otherOutlets} ${slInflect(otherOutlets, "medij", "medija", "mediji", "medijev")}.`
          : `Zgodbo je odprl medij ${opener.newsProvider.name}.`;
    } else if (newlyJoined.length > 0) {
      const joinedNames = newlyJoined
        .slice(0, 3)
        .map((p) => p.name)
        .join(", ");
      const moreJoined = newlyJoined.length - Math.min(newlyJoined.length, 3);
      const verb =
        newlyJoined.length === 1
          ? "V poročanje se je vključil medij"
          : "V poročanje so se vključili";
      changeNote = `${verb} ${joinedNames}${moreJoined > 0 ? ` in še ${moreJoined}` : ""} (${wave.items.length} ${slInflect(wave.items.length, "članek", "članka", "članki", "člankov")}).`;
    } else {
      changeNote = `${waveProviders.length} ${slInflect(waveProviders.length, "medij je objavil", "medija sta objavila", "mediji so objavili", "medijev je objavilo")} ${wave.items.length} ${slInflect(wave.items.length, "nadaljevanje", "nadaljevanji", "nadaljevanja", "nadaljevanj")}.`;
    }

    return {
      id: wave.id,
      dayKey: wave.dayKey,
      latestAt: latestArticle.publishedAt,
      earliestAt: earliestArticle.publishedAt,
      stageLabel,
      periodLabel: wave.periodLabel,
      headline: leadArticle.title,
      changeNote,
      keyArticleIds: keyIds,
      articleIds: wave.items.map((a) => a.id),
      biasCounts: countByBiasSide(wave.items),
    };
  });

  // Return newest wave first by default (UI offers "Od začetka" toggle).
  return [...builtChronological].reverse();
}

/**
 * Deterministically computes plausible scraper-ready enrichment metadata from
 * real story articles and summary bullets.
 *
 * MOCK: All fields returned here are intended to be computed asynchronously by
 * the scraper pipeline (embeddings, LLM framing/sub-topic analysis, wire dedup).
 */
export function buildMockStoryEnrichment(input: {
  storyTitle: string;
  bullets: readonly StoryBullet[];
  articles: readonly StoryArticle[];
  allProviders?: readonly StoryProviderSummary[];
}): StoryEnrichment {
  const { bullets, articles } = input;
  const syndicatedGroups = detectSyndicatedGroups(articles);
  const duplicateIds = new Set(
    syndicatedGroups.flatMap((group) => group.duplicateArticleIds),
  );
  const firstToReportArticleId = detectFirstToReport(articles);
  const sideFraming = buildSideFraming(articles, duplicateIds);
  const subtopics = buildSubtopics(articles, bullets, duplicateIds);
  const developments = buildDevelopments(
    articles,
    duplicateIds,
    firstToReportArticleId,
  );

  return {
    firstToReportArticleId,
    syndicatedGroups,
    sideFraming,
    subtopics,
    developments,
  };
}
