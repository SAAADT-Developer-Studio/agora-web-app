// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import StoryPage, {
  type StoryArticle,
  type StoryPageData,
} from "~/components/story-page";
import { TooltipProvider } from "~/components/ui/tooltip";
import { buildMockStoryEnrichment } from "~/lib/mock/storyEnrichment";

vi.mock("embla-carousel-react", () => ({
  default: () => [() => {}, undefined],
}));

vi.mock("embla-carousel-autoplay", () => ({
  default: () => ({}),
}));

function makeArticle(
  id: number,
  providerKey: string,
  providerName: string,
  biasRating: string,
  title: string,
  publishedAt: string,
): StoryArticle {
  return {
    id,
    title,
    url: `https://example.si/${id}`,
    publishedAt,
    summary: `Povzetek za članek ${id}.`,
    newsProviderKey: providerKey,
    author: null,
    imageUrls: null,
    isPaywalled: false,
    newsProvider: {
      key: providerKey,
      name: providerName,
      url: `https://${providerKey}.si`,
      rank: id,
      biasRating,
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

function makeStoryData(articles: StoryArticle[], withBullets = true): StoryPageData {
  const bullets = withBullets
    ? [
        {
          text: "Petrol opozarja na zapiranje servisov zaradi regulacije marž.",
          articleIds: articles[0] ? [articles[0].id] : [],
        },
        {
          text: "Vlada zavrača pritiske in napoveduje analizo cen goriv.",
          articleIds: articles[1] ? [articles[1].id] : [],
        },
      ]
    : [];

  const providers = Array.from(
    new Map(
      articles.map((a) => [
        a.newsProviderKey,
        {
          ...a.newsProvider,
          articleCount: articles.filter(
            (x) => x.newsProviderKey === a.newsProviderKey,
          ).length,
        },
      ]),
    ).values(),
  );

  const enrichment = buildMockStoryEnrichment({
    storyTitle: "Petrol grozi z zapiranjem črpalk",
    bullets,
    articles,
    allProviders: providers,
  });

  return {
    story: {
      id: 17178,
      title: "Petrol grozi z zapiranjem črpalk",
      bullets,
      isDeveloping: true,
      publishedAt: "2026-12-01T10:00:00.000Z",
      modifiedAt: "2026-12-03T16:00:00.000Z",
    },
    articles,
    totalArticleCount: articles.length,
    oldestArticleAt: articles[articles.length - 1].publishedAt,
    newestArticleAt: articles[0].publishedAt,
    biasDistribution: {
      leftPercent: 34,
      centerPercent: 33,
      rightPercent: 33,
      leftCount: 2,
      centerCount: 2,
      rightCount: 2,
      totalCount: articles.length,
    },
    allProviders: providers,
    mentions: [],
    uniqueCategories: ["gospodarstvo"],
    primaryCategory: {
      key: "gospodarstvo",
      name: "Gospodarstvo",
      path: "/gospodarstvo",
    },
    images: [],
    related: [],
    enrichment,
  };
}

const longStoryArticles = [
  makeArticle(101, "delo", "Delo", "left", "Petrol napoveduje zapiranje manjših črpalk", "2026-12-03T16:00:00.000Z"),
  makeArticle(102, "rtv", "RTV Slovenija", "center-left", "Vlada zavrača pritiske Petrola glede marž", "2026-12-03T14:00:00.000Z"),
  makeArticle(103, "24ur", "24ur", "center", "Cene goriv se znova znižujejo ob polnoči", "2026-12-02T15:00:00.000Z"),
  makeArticle(104, "siol", "Siol.net", "center", "Petrol in vlada še brez dogovora o regulaciji", "2026-12-02T12:00:00.000Z"),
  makeArticle(105, "nova24", "Nova24TV", "right", "Gospodarstvo opozarja na posledice vladne regulacije", "2026-12-01T18:00:00.000Z"),
  makeArticle(106, "domovina", "Domovina", "center-right", "Zakaj regulacija marž skrbi energetske družbe", "2026-12-01T10:00:00.000Z"),
];

function renderPage(data: StoryPageData, initialEntry = "/zgodba/17178") {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <TooltipProvider>
        <StoryPage data={data} />
      </TooltipProvider>
    </MemoryRouter>,
  );
}

afterEach(cleanup);

describe("StoryPage layout variants", () => {
  it("renders all three variants, preserves #article-:id anchors, and updates ?postavitev=", () => {
    const replaceState = vi.spyOn(window.history, "replaceState");
    const data = makeStoryData(longStoryArticles, true);
    const { container } = renderPage(data, "/zgodba/17178?postavitev=a");

    // Variant A active by default
    expect(screen.getByText("Na kratko")).toBeTruthy();
    expect(screen.getByText("Kako zgodbo poudarjajo različne strani")).toBeTruthy();
    for (const a of longStoryArticles) {
      expect(container.querySelector(`#article-${a.id}`)).toBeTruthy();
    }

    // Switch to Variant B (Po medijih)
    fireEvent.click(screen.getByRole("tab", { name: /Po medijih/i }));
    expect(screen.getByText("Pregled po medijih")).toBeTruthy();
    expect(replaceState).toHaveBeenLastCalledWith(
      window.history.state,
      "",
      expect.objectContaining({
        search: expect.stringContaining("postavitev=b"),
      }),
    );
    for (const a of longStoryArticles) {
      expect(container.querySelector(`#article-${a.id}`)).toBeTruthy();
    }

    // Switch to Variant C (Po razvoju)
    fireEvent.click(screen.getByRole("tab", { name: /Po razvoju/i }));
    expect(screen.getByText("Razvoj dogodka")).toBeTruthy();
    expect(replaceState).toHaveBeenLastCalledWith(
      window.history.state,
      "",
      expect.objectContaining({
        search: expect.stringContaining("postavitev=c"),
      }),
    );
    for (const a of longStoryArticles) {
      expect(container.querySelector(`#article-${a.id}`)).toBeTruthy();
    }

    replaceState.mockRestore();
  });

  it("degrades gracefully on a short 2-article story with no bullets", () => {
    const shortData = makeStoryData(longStoryArticles.slice(0, 2), false);

    renderPage(shortData, "/zgodba/17178?postavitev=a");
    expect(screen.getByText("Na kratko")).toBeTruthy();
    expect(screen.queryByText("Kako zgodbo poudarjajo različne strani")).toBeNull();
    expect(screen.getByText("Poročanje medijev")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Po medijih/i }));
    expect(screen.getByText("Pregled po medijih")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Po razvoju/i }));
    expect(screen.getByText("Razvoj dogodka")).toBeTruthy();
  });
});
