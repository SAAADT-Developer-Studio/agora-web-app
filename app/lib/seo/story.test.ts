import { describe, expect, it } from "vitest";
import type { ArticleType } from "~/lib/services/ranking";
import {
  absoluteImages,
  capStoryArticles,
  cleanSeoText,
  coverageVerdict,
  pickRelatedStories,
  primaryStoryCategory,
  selectRepresentativeSources,
  storyArticleBody,
  storyDescription,
  truncateAtWord,
} from "./story";
import { itemListJsonLd } from "./jsonLd";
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

  it("includes the second bullet instead of dropping it when bullet 1 is short", () => {
    const description = storyDescription({
      title: "Umrl je Ivo Mohorič",
      bullets: [
        "Umrl je Ivo Mohorič, priznani slovenski zdravnik in psihoterapevt.",
        "Mohorič se je po končanem študiju medicine posvetil tudi različnim oblikam zdravljenja, vključno s psihoterapijo, hipnozo in akupunkturo.",
      ],
      providers: ["Lokalec", "Siol"],
    });
    expect(description).toContain("posvetil tudi različnim oblikam");
    expect(description.length).toBeLessThanOrEqual(200);
    expect(description.length).toBeGreaterThan(150);
  });

  it("falls back to article summaries when story bullets are empty", () => {
    const description = storyDescription({
      title: "Prva bolezen, ki jo povzroča plastika\u200b",
      bullets: [],
      articleSummaries: [
        "Znanstveniki so odkrili novo bolezen, imenovano plastikoza, ki jo povzroča mikroplastika in ne virusi ali bakterije.",
      ],
      providers: ["Dnevnik"],
    });
    expect(description).toContain("plastikoza");
    expect(description).not.toContain("Poročanje o temi");
    expect(description).not.toContain("\u200b");
  });
});

describe("cleanSeoText", () => {
  it("strips zero-width characters and decodes entities without changing case", () => {
    expect(
      cleanSeoText("  golob &quot;18-krat&quot; obveščen\u200b\uFEFF  "),
    ).toBe('golob "18-krat" obveščen');
  });
});

describe("storyArticleBody", () => {
  it("falls back to unique article summaries when bullets are absent", () => {
    expect(
      storyArticleBody({
        bullets: [],
        articleSummaries: [
          "Povzetek ena\u200b",
          "Povzetek ena",
          "Povzetek dva",
          null,
        ],
      }),
    ).toBe("Povzetek ena\nPovzetek dva");
  });
});

describe("selectRepresentativeSources", () => {
  it("picks one newest article per publisher first, then fills up to limit", () => {
    const items = [
      { id: 1, newsProviderKey: "a" },
      { id: 2, newsProviderKey: "a" },
      { id: 3, newsProviderKey: "b" },
      { id: 4, newsProviderKey: "c" },
      { id: 5, newsProviderKey: "b" },
    ];
    expect(selectRepresentativeSources(items, 4).map((x) => x.id)).toEqual([
      1, 3, 4, 2,
    ]);
  });
});

describe("capStoryArticles", () => {
  it("keeps the cap plus referenced bullet anchor articles", () => {
    const items = Array.from({ length: 10 }, (_, i) => ({ id: i + 1 }));
    expect(
      capStoryArticles(items, new Set([2, 9]), 4).map((x) => x.id),
    ).toEqual([1, 2, 3, 4, 9]);
  });
});

describe("coverageVerdict", () => {
  it("calls out blindspots and balanced coverage", () => {
    expect(
      coverageVerdict({
        leftPercent: 83,
        centerPercent: 17,
        rightPercent: 0,
        ratedCount: 6,
        providerCount: 6,
        providerNames: ["Delo", "Dnevnik", "24ur"],
      }),
    ).toContain("Spregledano na desni");

    expect(
      coverageVerdict({
        leftPercent: 50,
        centerPercent: 25,
        rightPercent: 25,
        ratedCount: 4,
        providerCount: 4,
        providerNames: ["Delo", "Siol", "Reporter", "24ur"],
      }),
    ).toBe(
      "O zgodbi poroča 4 medijev: 50 % levih, 25 % sredinskih in 25 % desnih (Delo, Siol, Reporter, 24ur).",
    );
  });
});

describe("itemListJsonLd", () => {
  it("emits an ordered ItemList with absolute URLs", () => {
    const ld = itemListJsonLd({
      name: "Politika",
      url: "https://vidik.si/politika",
      items: [{ name: "Zgodba 1\u200b", path: "/zgodba/1" }],
    });
    expect(ld["@type"]).toBe("ItemList");
    expect(ld.itemListElement[0]).toEqual({
      "@type": "ListItem",
      position: 1,
      name: "Zgodba 1",
      url: "https://vidik.si/zgodba/1",
    });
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
  };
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

  it("diversifies the lead related story deterministically by storyId to avoid A<->B loops", () => {
    const pool = [10, 11, 12, 13, 14, 15].map((id) => listing(id));
    const forA = pickRelatedStories([pool], 10, 3, { diversify: true });
    const forB = pickRelatedStories([pool], 11, 3, { diversify: true });
    expect(forA[0].storyId).not.toBe(forB[0].storyId);
    expect(forA).toHaveLength(3);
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
