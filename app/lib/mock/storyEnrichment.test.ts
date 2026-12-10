import { describe, expect, it } from "vitest";
import type { StoryArticle } from "~/components/story-page";
import { buildMockStoryEnrichment } from "~/lib/mock/storyEnrichment";

function makeArticle(overrides: Partial<StoryArticle> & { id: number }): StoryArticle {
  const providerKey = overrides.newsProviderKey ?? `outlet-${overrides.id}`;
  return {
    id: overrides.id,
    title: overrides.title ?? `Naslov članka ${overrides.id}`,
    url: overrides.url ?? `https://example.si/${overrides.id}`,
    publishedAt: overrides.publishedAt ?? "2026-12-01T12:00:00.000Z",
    summary: overrides.summary ?? "Kratek povzetek članka za testiranje.",
    newsProviderKey: providerKey,
    author: overrides.author ?? null,
    imageUrls: overrides.imageUrls ?? null,
    isPaywalled: overrides.isPaywalled ?? false,
    newsProvider: overrides.newsProvider ?? {
      key: providerKey,
      name: `Medij ${overrides.id}`,
      url: `https://${providerKey}.si`,
      rank: overrides.id,
      biasRating: "center",
      logoUrl: null,
      description: null,
      owner: null,
      editorInChief: null,
      foundedYear: null,
      country: null,
      category: null,
    },
  } as StoryArticle;
}

describe("buildMockStoryEnrichment", () => {
  it("degrades gracefully on a short 2-article story with no bullets", () => {
    const articles = [
      makeArticle({
        id: 2,
        title: "Neurje poškodovalo strehe v Celju",
        publishedAt: "2026-12-01T14:00:00.000Z",
        newsProviderKey: "rtv",
        newsProvider: {
          ...makeArticle({ id: 2 }).newsProvider,
          key: "rtv",
          name: "RTV Slovenija",
          biasRating: "center-left",
          rank: 1,
        },
      }),
      makeArticle({
        id: 1,
        title: "Močan veter v Celju odkril več streh",
        publishedAt: "2026-12-01T12:00:00.000Z",
        newsProviderKey: "24ur",
        newsProvider: {
          ...makeArticle({ id: 1 }).newsProvider,
          key: "24ur",
          name: "24ur",
          biasRating: "center",
          rank: 2,
        },
      }),
    ];

    const enrichment = buildMockStoryEnrichment({
      storyTitle: "Neurje v Celju",
      bullets: [],
      articles,
    });

    expect(enrichment.firstToReportArticleId).toBe(1);
    expect(enrichment.syndicatedGroups).toEqual([]);
    expect(enrichment.subtopics).toEqual([]);
    expect(enrichment.developments).toHaveLength(1);
    expect(enrichment.sideFraming).toHaveLength(3);
    expect(enrichment.sideFraming.find((s) => s.side === "right")?.articleCount).toBe(0);
    expect(enrichment.sideFraming.find((s) => s.side === "right")?.leadArticleId).toBeNull();
  });

  it("detects STA / near-duplicate wire copies and groups articles into subtopics and developments", () => {
    const articles: StoryArticle[] = [
      makeArticle({
        id: 10,
        title: "Petrol opozarja na zapiranje bencinskih servisov zaradi regulacije cen goriv",
        publishedAt: "2026-12-03T16:00:00.000Z",
        newsProviderKey: "delo",
        newsProvider: {
          ...makeArticle({ id: 10 }).newsProvider,
          key: "delo",
          name: "Delo",
          biasRating: "left",
          rank: 2,
        },
      }),
      makeArticle({
        id: 9,
        title: "Petrol opozarja na zapiranje bencinskih servisov zaradi regulacije cen",
        publishedAt: "2026-12-03T15:30:00.000Z",
        author: "STA",
        newsProviderKey: "siol",
        newsProvider: {
          ...makeArticle({ id: 9 }).newsProvider,
          key: "siol",
          name: "Siol.net",
          biasRating: "center",
          rank: 5,
        },
      }),
      makeArticle({
        id: 8,
        title: "Vlada zavrača pritiske Petrola in napoveduje nov model marž",
        publishedAt: "2026-12-03T12:00:00.000Z",
        newsProviderKey: "rtv",
        newsProvider: {
          ...makeArticle({ id: 8 }).newsProvider,
          key: "rtv",
          name: "RTV Slovenija",
          biasRating: "center-left",
          rank: 1,
        },
      }),
      makeArticle({
        id: 7,
        title: "Gospodarska zbornica podpira zahteve Petrola glede regulacije marž",
        publishedAt: "2026-12-02T17:00:00.000Z",
        newsProviderKey: "nova24",
        newsProvider: {
          ...makeArticle({ id: 7 }).newsProvider,
          key: "nova24",
          name: "Nova24TV",
          biasRating: "right",
          rank: 6,
        },
      }),
      makeArticle({
        id: 6,
        title: "Opozicija kritizira vladno politiko trošarin in regulacije goriv",
        publishedAt: "2026-12-02T13:00:00.000Z",
        newsProviderKey: "domovina",
        newsProvider: {
          ...makeArticle({ id: 6 }).newsProvider,
          key: "domovina",
          name: "Domovina",
          biasRating: "center-right",
          rank: 7,
        },
      }),
      makeArticle({
        id: 5,
        title: "Cene bencina in dizla se bodo ob polnoči znižale za več centov",
        publishedAt: "2026-12-01T10:00:00.000Z",
        newsProviderKey: "24ur",
        newsProvider: {
          ...makeArticle({ id: 5 }).newsProvider,
          key: "24ur",
          name: "24ur",
          biasRating: "center",
          rank: 3,
        },
      }),
    ];

    const bullets = [
      {
        text: "Petrol je napovedal zapiranje črpalk zaradi vladne regulacije marž.",
        articleIds: [10, 9],
      },
      {
        text: "Vlada zavrača pritiske, opozicija in gospodarstvo pa zahtevata spremembe.",
        articleIds: [8, 7, 6],
      },
      {
        text: "Cene bencina in dizla so se znižale na vseh servisih.",
        articleIds: [5],
      },
    ];

    const enrichment = buildMockStoryEnrichment({
      storyTitle: "Petrol grozi z zapiranjem črpalk",
      bullets,
      articles,
    });

    expect(enrichment.firstToReportArticleId).toBe(5);
    expect(enrichment.syndicatedGroups).toHaveLength(1);
    expect(enrichment.syndicatedGroups[0]).toMatchObject({
      primaryArticleId: 10,
      duplicateArticleIds: [9],
      wireLabel: "STA",
    });

    expect(enrichment.subtopics.length).toBeGreaterThanOrEqual(2);
    const subtopicArticleIds = new Set(
      enrichment.subtopics.flatMap((st) => st.articleIds),
    );
    expect(subtopicArticleIds.size).toBe(articles.length);

    expect(enrichment.developments).toHaveLength(3);
    expect(enrichment.developments[0].stageLabel).toBe("Najnovejše");
    expect(enrichment.developments[2].stageLabel).toBe("Začetek");
    expect(enrichment.developments[2].keyArticleIds).toContain(5);
  });
});
