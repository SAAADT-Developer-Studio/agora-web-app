import { describe, expect, it } from "vitest";
import type { ArticleType } from "~/lib/services/ranking";
import {
  absoluteImages,
  pickRelatedStories,
  primaryStoryCategory,
  storyDescription,
  truncateAtWord,
} from "./story";
import { newsSitemapXml } from "./sitemap";

describe("truncateAtWord", () => {
  it("leaves short text alone", () => {
    expect(truncateAtWord("  Kratko   besedilo ", 50)).toBe("Kratko besedilo");
  });

  it("cuts at a word boundary with an ellipsis", () => {
    const out = truncateAtWord("ena dva tri štiri pet šest sedem", 20);
    expect(out).toBe("ena dva tri štiri…");
    expect(out.length).toBeLessThanOrEqual(20);
  });
});

describe("storyDescription", () => {
  it("joins bullets until the snippet is full", () => {
    const description = storyDescription({
      title: "Vlada sprejela proračun",
      bullets: [
        "Vlada je sprejela predlog proračuna za leto 2027, ki predvideva višje izdatke za zdravstvo",
        "Opozicija napoveduje ustavno presojo",
        "Sindikati zahtevajo višje plače",
      ],
      providers: ["24ur", "RTV SLO"],
    });
    expect(description).toBe(
      "Vlada je sprejela predlog proračuna za leto 2027, ki predvideva višje izdatke za zdravstvo. Opozicija napoveduje ustavno presojo. Sindikati zahtevajo višje plače.",
    );
  });

  it("adds the outlets when the summary is short", () => {
    expect(
      storyDescription({
        title: "Neurje",
        bullets: ["Neurje je odkrilo strehe"],
        providers: ["24ur", "Delo", "Večer", "N1", "Mladina"],
      }),
    ).toBe("Neurje je odkrilo strehe. Viri: 24ur, Delo, Večer, N1 in drugi.");
  });

  it("falls back to the outlets without a summary", () => {
    expect(
      storyDescription({ title: "Neurje", bullets: [], providers: ["24ur"] }),
    ).toBe("Poročanje o temi »Neurje«. Vir: 24ur.");
    expect(
      storyDescription({
        title: "Neurje",
        bullets: [],
        providers: ["Dnevnik", "RTV"],
      }),
    ).toBe("Primerjava poročanja medijev o temi »Neurje«. Viri: Dnevnik, RTV.");
  });

  it("never exceeds 200 characters", () => {
    const description = storyDescription({
      title: "x",
      bullets: ["beseda ".repeat(60)],
      providers: [],
    });
    expect(description.length).toBeLessThanOrEqual(200);
    expect(description.endsWith("…")).toBe(true);
  });
});

describe("primaryStoryCategory", () => {
  it("picks the most common first category", () => {
    expect(
      primaryStoryCategory([
        { categories: ["sport"] },
        { categories: ["politika", "sport"] },
        { categories: ["politika"] },
      ]),
    ).toBe("politika");
  });

  it("skips unknown keys and ties go to the newest", () => {
    expect(
      primaryStoryCategory([
        { categories: ["neznano", "kultura"] },
        { categories: ["sport"] },
        { categories: null },
      ]),
    ).toBe("kultura");
    expect(primaryStoryCategory([{ categories: [] }])).toBeNull();
  });
});

function listing(id: number, extra: Partial<ArticleType> = {}): ArticleType {
  return {
    id: String(id),
    title: `Zgodba ${id}`,
    image: { src: `https://images.example/${id}.jpg`, alt: "" },
    tags: [],
    biasDistribution: {
      leftPercent: 0,
      centerPercent: 0,
      rightPercent: 0,
      leftCount: 0,
      centerCount: 0,
      rightCount: 0,
      totalCount: 0,
    },
    numberOfArticles: 3,
    providerKeys: ["a", "b"],
    to: `/zgodba/${id}`,
    ...extra,
  } as ArticleType;
}

describe("pickRelatedStories", () => {
  it("drops the story itself, duplicates and clanek links", () => {
    const related = pickRelatedStories(
      [
        [listing(1), listing(2), listing(3, { to: undefined })],
        [
          listing(2),
          listing(4, { image: { src: "/assets/fallback.png", alt: "" } }),
        ],
      ],
      1,
      5,
    );
    expect(related.map((r) => r.to)).toEqual(["/zgodba/2", "/zgodba/4"]);
    expect(related[1].image).toBeNull();
    expect(related[0].providerCount).toBe(2);
    expect(related.map((r) => r.storyId)).toEqual([2, 4]);
  });

  it("stops at the limit", () => {
    const lists = [[1, 2, 3, 4, 5].map((id) => listing(id))];
    expect(pickRelatedStories(lists, 9, 2)).toHaveLength(2);
  });
});

describe("absoluteImages", () => {
  it("keeps unique http(s) URLs only", () => {
    expect(
      absoluteImages([
        "https://a/1.jpg",
        "/assets/fallback.png",
        "data:image/png;base64,xx",
        null,
        "https://a/1.jpg",
      ]),
    ).toEqual(["https://a/1.jpg"]);
  });
});

describe("newsSitemapXml", () => {
  it("writes Google News entries with escaped titles", () => {
    const body = newsSitemapXml(
      [
        {
          loc: new URL("https://vidik.si/zgodba/7"),
          title: "Rast & padec <BDP>",
          publicationDate: new Date("2026-11-27T10:00:00Z"),
        },
      ],
      { name: "Vidik", language: "sl" },
    );
    expect(body).toContain(
      'xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"',
    );
    expect(body).toContain(
      "<url><loc>https://vidik.si/zgodba/7</loc><news:news><news:publication><news:name>Vidik</news:name><news:language>sl</news:language></news:publication><news:publication_date>2026-11-27T10:00:00.000Z</news:publication_date><news:title>Rast &amp; padec &lt;BDP&gt;</news:title></news:news></url>",
    );
  });
});
