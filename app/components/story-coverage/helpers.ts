import type { StoryArticle } from "~/components/story-page";
import { biasSide, type BiasSide } from "~/utils/biasSide";

export type OutletGroup = {
  key: string;
  provider: StoryArticle["newsProvider"];
  side: BiasSide | null;
  /** Newest first. */
  articles: StoryArticle[];
};

function compareNewestFirst(a: StoryArticle, b: StoryArticle) {
  return Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || b.id - a.id;
}

/**
 * Diversity-first ordering: places the newest article from each distinct
 * outlet first so one prolific publisher doesn't push other outlets down,
 * then appends remaining articles newest-first.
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

/** Group articles by outlet, newest outlet and newest article first. */
export function groupArticlesByOutlet(
  articles: StoryArticle[],
): OutletGroup[] {
  const sorted = [...articles].sort(compareNewestFirst);
  const map = new Map<string, OutletGroup>();

  for (const article of sorted) {
    const existing = map.get(article.newsProviderKey);
    if (existing) {
      existing.articles.push(article);
      continue;
    }
    map.set(article.newsProviderKey, {
      key: article.newsProviderKey,
      provider: article.newsProvider,
      side: biasSide(article.newsProvider.biasRating),
      articles: [article],
    });
  }

  return [...map.values()].sort((a, b) =>
    compareNewestFirst(a.articles[0], b.articles[0]),
  );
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

export function formatOutletCount(count: number): string {
  return `${count} ${slPlural(count, {
    one: "medij",
    two: "medija",
    few: "mediji",
    many: "medijev",
  })}`;
}
