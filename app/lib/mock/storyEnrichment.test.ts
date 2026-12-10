import { describe, expect, it } from "vitest";
import { mockStoryEnrichment } from "./storyEnrichment";

const outlets = {
  delo: "center-left",
  siol: "center",
  n1: "left",
  nova24: "right",
  rtv: "center-left",
} as const;

function article(
  id: number,
  title: string,
  publishedAt: string,
  outlet: keyof typeof outlets,
  summary: string | null = null,
) {
  return {
    id,
    title,
    summary,
    publishedAt,
    newsProviderKey: outlet,
    newsProvider: { biasRating: outlets[outlet] },
  };
}

// Newest first, as the loader passes them.
const articles = [
  article(9, "Bencin in dizel sta se podražila", "2026-12-08T07:00:00Z", "siol"),
  article(8, "Od torka višje cene goriva", "2026-12-07T12:00:00Z", "delo"),
  article(7, "Od torka višje cene goriva", "2026-12-07T11:00:00Z", "rtv"),
  article(6, "V torek podražitev goriv", "2026-12-06T10:00:00Z", "nova24"),
  article(5, "Bencin najcenejši v skoraj letu dni", "2026-11-30T09:00:00Z", "n1"),
  article(4, "Bencin najcenejši v skoraj letu dni", "2026-11-30T08:00:00Z", "siol", "x".repeat(400)),
  article(3, "V torek se obeta nova pocenitev goriv", "2026-11-28T08:00:00Z", "nova24"),
  article(2, "V torek se obeta nova pocenitev goriv", "2026-11-28T07:00:00Z", "delo"),
  article(1, "Petrol grozi z zapiranjem črpalk", "2026-11-20T08:00:00Z", "n1"),
];

describe("mockStoryEnrichment", () => {
  it("is deterministic", () => {
    expect(mockStoryEnrichment(articles, null)).toEqual(
      mockStoryEnrichment(articles, null),
    );
  });

  it("puts every article in exactly one development, newest first", () => {
    const { developments } = mockStoryEnrichment(articles, null);
    const ids = developments.flatMap((d) => d.articleIds);
    expect([...ids].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(Date.parse(developments[0].endAt)).toBeGreaterThan(
      Date.parse(developments.at(-1)!.endAt),
    );
    for (const d of developments) expect(d.articleIds).toContain(d.leadArticleId);
  });

  it("marks developments that started after the summary", () => {
    const { developments } = mockStoryEnrichment(
      articles,
      "2026-12-01T00:00:00Z",
    );
    expect(developments[0].isAfterSummary).toBe(true);
    expect(developments.at(-1)!.isAfterSummary).toBe(false);
  });

  it("groups same-day copies across outlets, not a headline that recurs a week later", () => {
    const { echoGroups } = mockStoryEnrichment(articles, null);
    const sets = echoGroups.map((g) => [...g.articleIds].sort((a, b) => a - b));
    expect(sets).toContainEqual([7, 8]);
    expect(sets).toContainEqual([4, 5]);
    expect(sets).toContainEqual([2, 3]);
    expect(echoGroups.find((g) => g.articleIds.includes(7))?.kind).toBe("wire");
  });

  it("picks the first report and one article per side", () => {
    const { picks, firstReportArticleId } = mockStoryEnrichment(articles, null);
    expect(firstReportArticleId).toBe(1);
    expect(picks.find((p) => p.reason === "first")?.articleId).toBe(1);
    expect(picks.find((p) => p.reason === "detail")?.articleId).toBe(4);
    expect(new Set(picks.map((p) => p.articleId)).size).toBe(picks.length);
  });

  it("stays empty-handed on tiny stories", () => {
    const tiny = mockStoryEnrichment(articles.slice(0, 2), null);
    expect(tiny.picks).toEqual([]);
    expect(mockStoryEnrichment([], null).developments).toEqual([]);
  });
});
