import { beforeEach, describe, expect, it, vi } from "vitest";

const findFirst = vi.fn();
const resolveMergedStoryId = vi.fn();

vi.mock("~/lib/appContext", () => ({
  getAppContext: () => ({
    db: { query: { story: { findFirst } } },
    kvCache: { get: async () => null },
    measurer: { time: (_label: string, fn: () => unknown) => fn() },
    cloudflare: { env: {} },
  }),
}));

vi.mock("~/lib/services/storyMerge", () => ({
  resolveMergedStoryId: (...args: unknown[]) => resolveMergedStoryId(...args),
}));

import { loader } from "~/routes/story";

type LoaderArgs = Parameters<typeof loader>[0];

function load(storyId: string, search = "") {
  return loader({
    params: { storyId },
    context: {},
    request: new Request(`https://vidik.si/zgodba/${storyId}${search}`),
  } as unknown as LoaderArgs);
}

/** The loader throws its redirects and 404s as Responses. */
async function thrownResponse(storyId: string, search = ""): Promise<Response> {
  try {
    await load(storyId, search);
  } catch (error) {
    if (error instanceof Response) return error;
    throw error;
  }
  throw new Error("expected the loader to throw a Response");
}

const liveStory = {
  id: 7,
  title: "Neurje",
  lastArticlePublishedAt: new Date().toISOString(),
  createdAt: new Date().toISOString(),
  storySummaries: [],
  storyArticles: [
    {
      article_articleId: {
        id: 1,
        title: "Neurje odkrilo strehe",
        url: "https://example.si/1",
        publishedAt: new Date().toISOString(),
        summary: null,
        categories: ["lokalno"],
        newsProviderKey: "a",
        imageUrls: ["https://example.si/1.jpg"],
        author: null,
        isPaywalled: false,
        newsProvider: {
          key: "a",
          name: "A",
          url: "https://example.si",
          rank: 1,
          biasRating: "center",
        },
        articleSocialPosts: [],
      },
    },
  ],
};

beforeEach(() => {
  findFirst.mockReset();
  resolveMergedStoryId.mockReset();
});

describe("story loader", () => {
  it("301s a merged story to the story that absorbed it", async () => {
    findFirst.mockResolvedValue({ ...liveStory, id: 5, storyArticles: [] });
    resolveMergedStoryId.mockResolvedValue(9);

    const response = await thrownResponse("5");
    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe("/zgodba/9");
    expect(response.headers.get("Cache-Control")).toBe(
      "public, max-age=300, s-maxage=300",
    );
    expect(resolveMergedStoryId).toHaveBeenCalledWith(expect.anything(), 5);
  });

  it("keeps the query string on redirects", async () => {
    findFirst.mockResolvedValue({ ...liveStory, id: 5, storyArticles: [] });
    resolveMergedStoryId.mockResolvedValue(9);
    expect(
      (await thrownResponse("5", "?utm_source=facebook")).headers.get(
        "Location",
      ),
    ).toBe("/zgodba/9?utm_source=facebook");
    expect(
      (await thrownResponse("007", "?ref=x")).headers.get("Location"),
    ).toBe("/zgodba/7?ref=x");
  });

  it("404s an empty story with nowhere to go", async () => {
    findFirst.mockResolvedValue({ ...liveStory, storyArticles: [] });
    resolveMergedStoryId.mockResolvedValue(null);
    expect((await thrownResponse("7")).status).toBe(404);
  });

  it("404s a story id that never existed", async () => {
    findFirst.mockResolvedValue(undefined);
    resolveMergedStoryId.mockResolvedValue(null);
    expect((await thrownResponse("123")).status).toBe(404);
  });

  it("renders a live story without the merge lookup", async () => {
    findFirst.mockResolvedValue(liveStory);
    const result = await load("7");
    expect(resolveMergedStoryId).not.toHaveBeenCalled();
    expect(result.data.story.id).toBe(7);
    expect(result.data.primaryCategory?.key).toBe("lokalno");
  });

  it("dates a story from its publication on Vidik and tracks summary updates", async () => {
    const sourcePublishedAt = "2026-11-25T12:00:00.000Z";
    const createdAt = "2026-11-26T12:00:00.000Z";
    const summaryCreatedAt = "2026-11-27T12:00:00.000Z";
    const story = {
      ...liveStory,
      createdAt,
      lastArticlePublishedAt: sourcePublishedAt,
      storyArticles: [
        {
          article_articleId: {
            ...liveStory.storyArticles[0].article_articleId,
            publishedAt: sourcePublishedAt,
          },
        },
      ],
    };
    findFirst.mockResolvedValueOnce(story).mockResolvedValueOnce({
      ...story,
      storySummaries: [
        { title: story.title, bullets: [], createdAt: summaryCreatedAt },
      ],
    });

    expect((await load("7")).data.story).toMatchObject({
      publishedAt: createdAt,
      modifiedAt: createdAt,
    });
    expect((await load("7")).data.story).toMatchObject({
      publishedAt: createdAt,
      modifiedAt: summaryCreatedAt,
    });
  });

  it("301s leading zeros to the plain id before touching the database", async () => {
    const response = await thrownResponse("007");
    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe("/zgodba/7");
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("404s non-numeric and out-of-range ids", async () => {
    expect((await thrownResponse("abc")).status).toBe(404);
    expect((await thrownResponse("2147483648")).status).toBe(404);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("caps serialized articles on mega-stories while keeping total counts accurate", async () => {
    const manyArticles = Array.from({ length: 185 }, (_, index) => ({
      article_articleId: {
        ...liveStory.storyArticles[0].article_articleId,
        id: index + 1,
        title: `Članek ${index + 1}`,
        url: `https://example.si/${index + 1}`,
        publishedAt: new Date(
          Date.parse("2026-12-01T12:00:00.000Z") - index * 60_000,
        ).toISOString(),
        newsProviderKey: `outlet-${index % 5}`,
        newsProvider: {
          ...liveStory.storyArticles[0].article_articleId.newsProvider,
          key: `outlet-${index % 5}`,
          name: `Medij ${index % 5}`,
          rank: index % 5,
        },
      },
    }));
    findFirst.mockResolvedValue({ ...liveStory, storyArticles: manyArticles });

    const result = await load("7");
    expect(result.data.totalArticleCount).toBe(185);
    expect(result.data.articles.length).toBe(150);
    expect(result.data.allProviders.length).toBe(5);
  });
});
