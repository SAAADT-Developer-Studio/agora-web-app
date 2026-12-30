// @vitest-environment happy-dom
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RenderClockProvider } from "~/components/render-clock";
import StoryPage, {
  type StoryArticle,
  type StoryPageData,
} from "~/components/story-page";
import type { RelatedStory } from "~/lib/seo/story";
import { getBiasDistribution } from "~/utils/getBiasDistribution";

const RENDERED_AT = "2026-12-29T12:00:00.000Z";

function article(
  id: number,
  outlet: string,
  overrides: Partial<StoryArticle> = {},
): StoryArticle {
  return {
    id,
    title: `Naslov članka ${id}`,
    url: `https://${outlet}.si/${id}`,
    publishedAt: "2026-12-28T09:15:00.000Z",
    summary: `Povzetek članka ${id}.`,
    newsProviderKey: outlet,
    author: null,
    imageUrls: [`https://${outlet}.si/${id}.jpg`],
    isPaywalled: false,
    newsProvider: {
      key: outlet,
      name: outlet.toUpperCase(),
      url: `https://${outlet}.si`,
      rank: 1,
      biasRating: "center",
    } as StoryArticle["newsProvider"],
    ...overrides,
  };
}

function related(id: number, similarity?: number): RelatedStory {
  return {
    to: `/zgodba/${id}`,
    storyId: id,
    title: `Zgodba ${id}`,
    image: null,
    numberOfArticles: 3,
    providerCount: 2,
    lastPublishedAt: "2026-12-29T09:00:00.000Z",
    ...(similarity === undefined ? {} : { similarity }),
  };
}

function pageData(
  articles: StoryArticle[],
  overrides: Partial<StoryPageData> = {},
): StoryPageData {
  const outlets = new Map(
    articles.map((a) => [a.newsProviderKey, a.newsProvider]),
  );
  return {
    story: {
      id: 7,
      title: "Eksplozija na bankomatu",
      bullets: [
        { text: "Storilci so pobegnili.", articleIds: [articles[0].id] },
      ],
      isDeveloping: false,
      publishedAt: "2026-12-28T09:00:00.000Z",
      modifiedAt: "2026-12-28T10:00:00.000Z",
    },
    articles,
    totalArticleCount: articles.length,
    oldestArticleAt: articles[articles.length - 1].publishedAt,
    newestArticleAt: articles[0].publishedAt,
    biasDistribution: getBiasDistribution(articles),
    allProviders: [...outlets.values()].map((provider) => ({
      ...provider,
      articleCount: 1,
    })),
    mentions: [],
    uniqueCategories: ["kriminal"],
    primaryCategory: { key: "kriminal", name: "Kriminal", path: "/kriminal" },
    images: [],
    related: [101, 102, 103, 104, 105, 106, 107, 108, 109].map((id) =>
      related(id),
    ),
    topicStories: [],
    ...overrides,
  };
}

function renderPage(data: StoryPageData) {
  return render(
    <MemoryRouter>
      <RenderClockProvider renderedAt={RENDERED_AT}>
        <StoryPage data={data} />
      </RenderClockProvider>
    </MemoryRouter>,
  );
}

const region = (name: string) => screen.getByRole("region", { name });
const storyLinks = (name: string) =>
  within(region(name))
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"))
    .filter((href) => href?.startsWith("/zgodba/"));

const capture = vi.fn();

beforeEach(() => {
  capture.mockClear();
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal("posthog", { capture });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("a story from one outlet", () => {
  it("links the article right under the summary", () => {
    renderPage(pageData([article(1, "delo")]));

    const link = screen.getByRole("link", { name: /Preberi celoten članek/ });
    expect(link.getAttribute("href")).toBe(
      "https://delo.si/1?utm_source=vidik&utm_medium=referral",
    );
    // The photo caption and shared links point at this anchor.
    expect(link.id).toBe("article-1");

    const summary = region("Na kratko");
    const next = region("Naslednja zgodba");
    const follows = Node.DOCUMENT_POSITION_FOLLOWING;
    expect(summary.compareDocumentPosition(link) & follows).toBeTruthy();
    expect(link.compareDocumentPosition(next) & follows).toBeTruthy();
  });

  it("drops everything that compares outlets", () => {
    renderPage(pageData([article(1, "delo")]));

    expect(screen.queryByText("Kako so poročali mediji")).toBeNull();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.queryByText("Pristranskost virov")).toBeNull();
    // No outlet chip under the bullets either.
    expect(within(region("Na kratko")).queryByText("DELO")).toBeNull();
    // The outlet keeps its own rating.
    expect(within(region("Vir")).getByText("center")).toBeTruthy();
  });

  it("does not repeat a headline or summary the page already shows", () => {
    const data = pageData([article(1, "delo")]);
    renderPage({
      ...data,
      story: { ...data.story, title: "Naslov članka 1", bullets: [] },
    });
    expect(screen.getAllByText("Povzetek članka 1.")).toHaveLength(1);
    expect(within(region("Vir")).queryByText("Naslov članka 1")).toBeNull();
  });

  it("lists every article when the outlet published several", () => {
    renderPage(
      pageData([article(1, "delo"), article(2, "delo"), article(3, "delo")]),
    );
    expect(
      within(region("Vir"))
        .getAllByRole("link")
        .map((link) => link.id),
    ).toEqual(["article-1", "article-2", "article-3"]);
    expect(screen.getAllByText("Preberi celoten članek")).toHaveLength(1);
  });

  it("says when the article is behind a paywall", () => {
    renderPage(pageData([article(1, "delo", { isPaywalled: true })]));
    expect(within(region("Vir")).getByText("Plačljiv članek")).toBeTruthy();
  });
});

describe("a story from several outlets", () => {
  it("keeps the comparison", () => {
    renderPage(pageData([article(1, "delo"), article(2, "vecer")]));
    expect(region("Kako so poročali mediji")).toBeTruthy();
    expect(screen.getByRole("tablist")).toBeTruthy();
    expect(within(region("Na kratko")).getByText("DELO")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Vir" })).toBeNull();
  });
});

describe("stories linked from a story", () => {
  const articles = [article(1, "delo"), article(2, "vecer")];

  it("leads with the same topic when there are matches", () => {
    renderPage(
      pageData(articles, {
        topicStories: [related(40, 0.71), related(41, 0.66)],
      }),
    );
    expect(storyLinks("Več o tem")).toEqual(["/zgodba/40", "/zgodba/41"]);
    expect(screen.queryByText("Naslednja zgodba")).toBeNull();
    expect(storyLinks("Več zgodb")).toEqual(
      [101, 102, 103, 104, 105, 106].map((id) => `/zgodba/${id}`),
    );
  });

  it("falls back to the category without matches", () => {
    renderPage(pageData(articles));
    expect(screen.queryByText("Več o tem")).toBeNull();
    expect(storyLinks("Naslednja zgodba")).toEqual(
      [101, 102, 103].map((id) => `/zgodba/${id}`),
    );
    expect(storyLinks("Več zgodb")).toEqual(
      [104, 105, 106, 107, 108, 109].map((id) => `/zgodba/${id}`),
    );
  });

  it("never links the same story twice", () => {
    renderPage(pageData(articles, { topicStories: [related(102, 0.7)] }));
    expect(storyLinks("Več zgodb")).not.toContain("/zgodba/102");
  });

  it("fills in once a slow search finishes", async () => {
    let finish: (stories: RelatedStory[]) => void = () => undefined;
    const topicStories = new Promise<RelatedStory[]>((resolve) => {
      finish = resolve;
    });
    await act(async () => {
      renderPage(pageData(articles, { topicStories }));
    });
    // The page itself is already readable.
    expect(region("Na kratko")).toBeTruthy();
    expect(screen.queryByText("Več o tem")).toBeNull();

    await act(async () => {
      finish([related(40, 0.71)]);
      await topicStories;
    });
    expect(storyLinks("Več o tem")).toEqual(["/zgodba/40"]);
    expect(region("Več zgodb")).toBeTruthy();
  });

  it("survives a stream that breaks off", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const topicStories = Promise.reject(new Error("Server Timeout"));
    topicStories.catch(() => undefined);
    await act(async () => {
      renderPage(pageData(articles, { topicStories }));
    });
    expect(storyLinks("Naslednja zgodba")).toHaveLength(3);
    vi.mocked(console.error).mockRestore();
  });

  it("dates older stories instead of counting days", () => {
    renderPage(
      pageData(articles, {
        topicStories: [
          { ...related(40, 0.7), lastPublishedAt: "2026-12-01T12:00:00.000Z" },
        ],
      }),
    );
    expect(region("Več o tem").textContent).toContain("2 vira · 1. dec.");
  });

  it("sends readers to stories, not to the reel", () => {
    renderPage(pageData(articles));
    expect(document.querySelector('a[href^="/utrinki"]')).toBeNull();
  });

  it("reports why a clicked story was linked", async () => {
    renderPage(pageData(articles, { topicStories: [related(40, 0.71)] }));
    await userEvent.click(screen.getByRole("link", { name: /Zgodba 40/ }));
    expect(capture).toHaveBeenCalledWith("related_story_click", {
      module: "next_up",
      relation: "topic",
      position: 0,
      from_story_id: 7,
      to_story_id: 40,
      similarity: 0.71,
      story_category: "kriminal",
    });

    await userEvent.click(screen.getByRole("link", { name: /Zgodba 101/ }));
    expect(capture).toHaveBeenLastCalledWith(
      "related_story_click",
      expect.objectContaining({
        module: "more_stories",
        relation: "category",
        to_story_id: 101,
      }),
    );
    expect(capture.mock.lastCall?.[1]).not.toHaveProperty("similarity");
  });
});
