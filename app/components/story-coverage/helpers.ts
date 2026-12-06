import type { StoryArticle } from "~/components/story-page";
import { biasSide, type BiasSide } from "~/utils/biasSide";
import type { StoryBullet } from "~/utils/storySummary";

export type OutletSortMode = "recent" | "count" | "spectrum";

export type OutletGroup = {
  key: string;
  provider: StoryArticle["newsProvider"];
  side: BiasSide | null;
  biasOrder: number;
  /** Newest first. */
  articles: StoryArticle[];
};

export type KeyPick = {
  role: string;
  article: StoryArticle;
};

const BIAS_ORDER: Record<string, number> = {
  left: 1,
  "center-left": 2,
  center: 3,
  "center-right": 4,
  right: 5,
};

function compareNewestFirst(a: StoryArticle, b: StoryArticle) {
  return Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || b.id - a.id;
}

/**
 * Diversity-first ordering for a spectrum column: places the newest article
 * from each distinct outlet first so one prolific publisher doesn't push
 * other outlets below the fold, then appends remaining articles newest-first.
 */
export function orderByOutletDiversity(articles: StoryArticle[]): StoryArticle[] {
  const sorted = [...articles].sort(compareNewestFirst);
  const seen = new Set<string>();
  const firstPass: StoryArticle[] = [];
  const rest: StoryArticle[] = [];

  for (const article of sorted) {
    if (!seen.has(article.newsProviderKey)) {
      seen.add(article.newsProviderKey);
      firstPass.push(article);
    } else {
      rest.push(article);
    }
  }

  return [...firstPass, ...rest];
}

/** Group articles by outlet (newest article first within each outlet). */
export function groupArticlesByOutlet(
  articles: StoryArticle[],
  sortMode: OutletSortMode = "recent",
): OutletGroup[] {
  const sorted = [...articles].sort(compareNewestFirst);
  const map = new Map<string, OutletGroup>();

  for (const article of sorted) {
    const existing = map.get(article.newsProviderKey);
    if (existing) {
      existing.articles.push(article);
      continue;
    }
    const rating = article.newsProvider.biasRating ?? "";
    map.set(article.newsProviderKey, {
      key: article.newsProviderKey,
      provider: article.newsProvider,
      side: biasSide(article.newsProvider.biasRating),
      biasOrder: BIAS_ORDER[rating] ?? 6,
      articles: [article],
    });
  }

  return [...map.values()].sort((a, b) => {
    if (sortMode === "count") {
      return (
        b.articles.length - a.articles.length ||
        compareNewestFirst(a.articles[0], b.articles[0])
      );
    }
    if (sortMode === "spectrum") {
      return (
        a.biasOrder - b.biasOrder ||
        compareNewestFirst(a.articles[0], b.articles[0])
      );
    }
    return compareNewestFirst(a.articles[0], b.articles[0]);
  });
}

/**
 * Automatically pick up to 4 distinct high-signal articles from existing
 * story metadata: newest development, most discussed (or most cited in
 * Na kratko), another bias perspective, and the earliest breaking source.
 */
export function selectKeyPicks(
  articles: StoryArticle[],
  mentionCounts: Map<number, number>,
  bullets: StoryBullet[],
): KeyPick[] {
  if (articles.length === 0) return [];

  const sorted = [...articles].sort(compareNewestFirst);
  const picks: KeyPick[] = [];
  const usedIds = new Set<number>();
  const usedOutlets = new Set<string>();

  const take = (role: string, article: StoryArticle | undefined) => {
    if (!article || usedIds.has(article.id)) return;
    usedIds.add(article.id);
    usedOutlets.add(article.newsProviderKey);
    picks.push({ role, article });
  };

  // 1. Newest update
  const newest = sorted[0];
  take("Zadnji razvoj", newest);

  // 2. Most Reddit mentions, else most cited in summary bullets
  const mostMentioned = sorted
    .filter((a) => !usedIds.has(a.id) && (mentionCounts.get(a.id) ?? 0) > 0)
    .sort(
      (a, b) =>
        (mentionCounts.get(b.id) ?? 0) - (mentionCounts.get(a.id) ?? 0) ||
        compareNewestFirst(a, b),
    )[0];

  if (mostMentioned) {
    const count = mentionCounts.get(mostMentioned.id) ?? 0;
    take(`Največ odzivov (${formatMentionCount(count)})`, mostMentioned);
  } else {
    const citationCounts = new Map<number, number>();
    for (const bullet of bullets) {
      for (const id of bullet.articleIds) {
        citationCounts.set(id, (citationCounts.get(id) ?? 0) + 1);
      }
    }
    const mostCited = sorted
      .filter((a) => !usedIds.has(a.id) && (citationCounts.get(a.id) ?? 0) > 0)
      .sort(
        (a, b) =>
          (citationCounts.get(b.id) ?? 0) - (citationCounts.get(a.id) ?? 0) ||
          compareNewestFirst(a, b),
      )[0];
    if (mostCited) {
      take("Ključni vir povzetka", mostCited);
    }
  }

  // 3. Another political perspective (prefer opposite side, then center)
  const leadSide = biasSide(newest.newsProvider.biasRating);
  const preferredSides: BiasSide[] =
    leadSide === "left"
      ? ["right", "center"]
      : leadSide === "right"
        ? ["left", "center"]
        : ["right", "left"];

  let otherAngle: StoryArticle | undefined;
  for (const targetSide of preferredSides) {
    const candidates = sorted.filter(
      (a) =>
        !usedIds.has(a.id) && biasSide(a.newsProvider.biasRating) === targetSide,
    );
    if (candidates.length > 0) {
      // Prefer a higher-rank (lower number) outlet we haven't already featured
      otherAngle = [...candidates].sort((a, b) => {
        const aNew = usedOutlets.has(a.newsProviderKey) ? 1 : 0;
        const bNew = usedOutlets.has(b.newsProviderKey) ? 1 : 0;
        return (
          aNew - bNew ||
          a.newsProvider.rank - b.newsProvider.rank ||
          compareNewestFirst(a, b)
        );
      })[0];
      break;
    }
  }
  if (otherAngle) {
    take("Drugi zorni kot", otherAngle);
  }

  // 4. Earliest breaking source
  const oldest = sorted[sorted.length - 1];
  if (oldest && !usedIds.has(oldest.id)) {
    take("Prvi vir", oldest);
  }

  return picks;
}

/** Slovenian nominative/dual/plural/genitive helper. */
export function slPlural(
  count: number,
  forms: { one: string; two: string; few: string; many: string },
): string {
  const mod100 = Math.abs(count) % 100;
  if (mod100 === 1) return forms.one;
  if (mod100 === 2) return forms.two;
  if (mod100 === 3 || mod100 === 4) return forms.few;
  return forms.many;
}

export function formatArticleCount(count: number): string {
  return `${count} ${slPlural(count, {
    one: "članek",
    two: "članka",
    few: "članki",
    many: "člankov",
  })}`;
}

export function formatOlderCount(count: number): string {
  return `+${count} ${slPlural(count, {
    one: "starejši",
    two: "starejša",
    few: "starejši",
    many: "starejših",
  })}`;
}

export function formatOutletCount(count: number): string {
  return `${count} ${slPlural(count, {
    one: "medij",
    two: "medija",
    few: "mediji",
    many: "medijev",
  })}`;
}

export function formatMentionCount(count: number): string {
  return `${count} ${slPlural(count, {
    one: "objava",
    two: "objavi",
    few: "objave",
    many: "objav",
  })}`;
}

export function matchesArticleQuery(article: StoryArticle, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    article.title.toLowerCase().includes(q) ||
    article.newsProvider.name.toLowerCase().includes(q) ||
    (article.summary?.toLowerCase().includes(q) ?? false)
  );
}
