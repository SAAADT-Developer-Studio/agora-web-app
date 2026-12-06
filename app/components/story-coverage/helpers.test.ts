import { describe, expect, it } from "vitest";
import type { StoryArticle } from "~/components/story-page";
import {
  formatArticleCount,
  formatOlderCount,
  formatOutletCount,
  groupArticlesByOutlet,
  orderByOutletDiversity,
  selectKeyPicks,
} from "./helpers";

function makeArticle(
  overrides: Partial<StoryArticle> & {
    id: number;
    newsProviderKey: string;
    publishedAt: string;
    biasRating?: string | null;
    rank?: number;
  },
): StoryArticle {
  const {
    id,
    newsProviderKey,
    publishedAt,
    biasRating = "center",
    rank = 1,
    ...rest
  } = overrides;
  return {
    id,
    title: `Članek ${id}`,
    url: `https://example.si/${id}`,
    publishedAt,
    summary: `Povzetek ${id}`,
    newsProviderKey,
    author: null,
    imageUrls: null,
    isPaywalled: false,
    newsProvider: {
      key: newsProviderKey,
      name: newsProviderKey.toUpperCase(),
      url: `https://${newsProviderKey}.si`,
      rank,
      biasRating,
    },
    ...rest,
  };
}

describe("orderByOutletDiversity", () => {
  it("puts the newest article per outlet first, then remaining chronologically", () => {
    const articles = [
      makeArticle({ id: 1, newsProviderKey: "rtv", publishedAt: "2026-12-06T16:00:00Z" }),
      makeArticle({ id: 2, newsProviderKey: "rtv", publishedAt: "2026-12-06T15:00:00Z" }),
      makeArticle({ id: 3, newsProviderKey: "delo", publishedAt: "2026-12-06T14:00:00Z" }),
      makeArticle({ id: 4, newsProviderKey: "24ur", publishedAt: "2026-12-06T13:00:00Z" }),
      makeArticle({ id: 5, newsProviderKey: "delo", publishedAt: "2026-12-06T12:00:00Z" }),
    ];

    expect(orderByOutletDiversity(articles).map((a) => a.id)).toEqual([
      1, 3, 4, 2, 5,
    ]);
  });
});

describe("groupArticlesByOutlet", () => {
  const sample = [
    makeArticle({
      id: 1,
      newsProviderKey: "rtv",
      publishedAt: "2026-12-06T16:00:00Z",
      biasRating: "center-left",
    }),
    makeArticle({
      id: 2,
      newsProviderKey: "finance",
      publishedAt: "2026-12-06T15:00:00Z",
      biasRating: "center-right",
    }),
    makeArticle({
      id: 3,
      newsProviderKey: "finance",
      publishedAt: "2026-12-06T12:00:00Z",
      biasRating: "center-right",
    }),
    makeArticle({
      id: 4,
      newsProviderKey: "finance",
      publishedAt: "2026-12-06T10:00:00Z",
      biasRating: "center-right",
    }),
    makeArticle({
      id: 5,
      newsProviderKey: "delo",
      publishedAt: "2026-12-06T14:00:00Z",
      biasRating: "left",
    }),
  ];

  it("groups articles newest-first within each outlet and sorts by recency", () => {
    const groups = groupArticlesByOutlet(sample, "recent");
    expect(groups.map((g) => g.key)).toEqual(["rtv", "finance", "delo"]);
    expect(groups[1].articles.map((a) => a.id)).toEqual([2, 3, 4]);
  });

  it("sorts by article count when requested", () => {
    const groups = groupArticlesByOutlet(sample, "count");
    expect(groups.map((g) => g.key)).toEqual(["finance", "rtv", "delo"]);
  });

  it("sorts from left to right along the spectrum", () => {
    const groups = groupArticlesByOutlet(sample, "spectrum");
    expect(groups.map((g) => g.key)).toEqual(["delo", "rtv", "finance"]);
  });
});

describe("selectKeyPicks", () => {
  it("picks 4 distinct roles using newest, mentions, opposing bias, and earliest", () => {
    const articles = [
      makeArticle({
        id: 10,
        newsProviderKey: "rtv",
        publishedAt: "2026-12-06T16:00:00Z",
        biasRating: "center-left",
      }),
      makeArticle({
        id: 9,
        newsProviderKey: "24ur",
        publishedAt: "2026-12-06T15:00:00Z",
        biasRating: "center-left",
      }),
      makeArticle({
        id: 8,
        newsProviderKey: "finance",
        publishedAt: "2026-12-06T14:00:00Z",
        biasRating: "center-right",
      }),
      makeArticle({
        id: 7,
        newsProviderKey: "sta",
        publishedAt: "2026-12-05T09:00:00Z",
        biasRating: "center",
      }),
    ];
    const mentions = new Map([[9, 4]]);

    const picks = selectKeyPicks(articles, mentions, []);
    expect(picks.map((p) => p.article.id)).toEqual([10, 9, 8, 7]);
    expect(picks[0].role).toBe("Zadnji razvoj");
    expect(picks[1].role).toContain("Največ odzivov");
    expect(picks[2].role).toBe("Drugi zorni kot");
    expect(picks[3].role).toBe("Prvi vir");
  });

  it("falls back to most-cited bullet article when there are no mentions", () => {
    const articles = [
      makeArticle({
        id: 10,
        newsProviderKey: "rtv",
        publishedAt: "2026-12-06T16:00:00Z",
        biasRating: "center-left",
      }),
      makeArticle({
        id: 9,
        newsProviderKey: "n1info",
        publishedAt: "2026-12-06T15:00:00Z",
        biasRating: "center",
      }),
    ];

    const picks = selectKeyPicks(articles, new Map(), [
      { text: "Točka 1", articleIds: [9] },
    ]);
    expect(picks.map((p) => p.article.id)).toEqual([10, 9]);
    expect(picks[1].role).toBe("Ključni vir povzetka");
  });
});

describe("Slovenian pluralization helpers", () => {
  it("handles singular, dual, few, and genitive plural", () => {
    expect(formatArticleCount(1)).toBe("1 članek");
    expect(formatArticleCount(2)).toBe("2 članka");
    expect(formatArticleCount(3)).toBe("3 članki");
    expect(formatArticleCount(5)).toBe("5 člankov");
    expect(formatArticleCount(12)).toBe("12 člankov");
    expect(formatArticleCount(21)).toBe("21 člankov");
    expect(formatArticleCount(101)).toBe("101 članek");

    expect(formatOlderCount(1)).toBe("+1 starejši");
    expect(formatOlderCount(2)).toBe("+2 starejša");
    expect(formatOlderCount(3)).toBe("+3 starejši");
    expect(formatOlderCount(5)).toBe("+5 starejših");

    expect(formatOutletCount(1)).toBe("1 medij");
    expect(formatOutletCount(2)).toBe("2 medija");
    expect(formatOutletCount(4)).toBe("4 mediji");
    expect(formatOutletCount(8)).toBe("8 medijev");
  });
});
