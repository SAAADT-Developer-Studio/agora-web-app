import { describe, expect, it } from "vitest";
import {
  decodeEmbedding,
  encodeEmbedding,
  hashSearchQuery,
  highlightPattern,
  normalizeSearchQuery,
  prefixTsQuery,
  toSearchResult,
  type RawSearchStoryRow,
} from "~/lib/services/search";

describe("prefixTsQuery", () => {
  it("prefix-matches trimmed stems so inflected forms match", () => {
    expect(prefixTsQuery("Vlada")).toBe("vlad:*");
    expect(prefixTsQuery("predsednik države")).toBe("predsedn:* & drzav:*");
    expect(prefixTsQuery("NSi")).toBe("nsi:*");
  });

  it("drops filler words unless nothing longer is left", () => {
    expect(prefixTsQuery("pingvini na antarktiki")).toBe(
      "pingvi:* & antarkti:*",
    );
    expect(prefixTsQuery("EU")).toBe("eu:*");
  });

  it("keeps only letters and digits, so tsquery syntax cannot leak in", () => {
    expect(prefixTsQuery("golob & !(janša | x):*")).toBe("golo:* & jans:*");
    expect(prefixTsQuery("  ?! ")).toBeNull();
  });
});

describe("caron folding", () => {
  it("matches with or without č/š/ž", () => {
    expect(prefixTsQuery("jansa")).toBe("jans:*");
    expect(prefixTsQuery("Janša")).toBe("jans:*");
    expect(prefixTsQuery("Kučan")).toBe("kuca:*");
  });

  it("highlights the accented form for an unaccented query", () => {
    expect("Sto dni Janše".split(highlightPattern(["jansa"])!)).toEqual([
      "Sto dni ",
      "Janše",
      "",
    ]);
  });
});

describe("query normalization and hashing", () => {
  it("normalizes casing and whitespace for cache keys", () => {
    expect(normalizeSearchQuery("  Vlada   RS \t")).toBe("vlada rs");
    expect(normalizeSearchQuery("VLADA rs")).toBe("vlada rs");
  });

  it("produces deterministic 32-char hex hashes", async () => {
    const a = await hashSearchQuery(normalizeSearchQuery("Vlada RS"));
    const b = await hashSearchQuery(normalizeSearchQuery("  vlada   rs "));
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(a).toBe(b);
  });
});

describe("embedding codec", () => {
  it("round-trips 768-dim embeddings with float32 precision", () => {
    const input = Array.from({ length: 768 }, (_, i) => (i - 384) / 1000);
    const encoded = encodeEmbedding(input);
    const decoded = decodeEmbedding(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded).toHaveLength(768);
    for (let i = 0; i < input.length; i++) {
      expect(decoded![i]).toBeCloseTo(input[i], 5);
    }
  });

  it("rejects corrupt or wrong-length payloads", () => {
    expect(decodeEmbedding("not-base64!!!")).toBeNull();
    expect(decodeEmbedding(encodeEmbedding([0.1, 0.2, 0.3]))).toBeNull();
  });
});

describe("toSearchResult", () => {
  it("hydrates a story row into a lean search result", () => {
    const row: RawSearchStoryRow = {
      story_id: 42,
      story_title: "Fallback &amp; title",
      last_article_published_at: "2026-12-09T12:00:00.000Z",
      matched_article_ids: [2, 1],
      summary_title: "Vlada potrdila &quot;paket&quot;",
      summary_bullets: [{ text: "Kratek povzetek.", article_ids: [1, 2] }],
      members: [
        {
          id: 1,
          title: "Prvi &amp; naslov",
          imageUrl: "https://images.vidik.si/video.mp4",
          category: "politika",
          providerKey: "rtv",
          providerName: "RTV SLO",
          biasRating: "center-left",
          providerRank: 1,
        },
        {
          id: 2,
          title: "Drugi naslov",
          imageUrl: "https://images.vidik.si/photo.jpg",
          category: "politika",
          providerKey: "nova24",
          providerName: "Nova24TV",
          biasRating: "right",
          providerRank: 2,
        },
        {
          id: 3,
          title: null,
          imageUrl: null,
          category: "gospodarstvo",
          providerKey: "rtv",
          providerName: "RTV SLO",
          biasRating: "center-left",
          providerRank: 1,
        },
      ],
    };

    const result = toSearchResult(row);
    expect(result).toEqual({
      id: 42,
      title: 'Vlada potrdila "paket"',
      summary: "Kratek povzetek.",
      categoryLabel: "POLITIKA",
      updatedAt: "2026-12-09T12:00:00.000Z",
      imageUrl: "https://images.vidik.si/photo.jpg",
      bias: {
        left: 2,
        center: 0,
        right: 1,
        unrated: 0,
        total: 3,
        leftPercent: 67,
        centerPercent: 0,
        rightPercent: 33,
      },
      coverageLabel: "3 člankov · 2 vira",
      storyPath: "/zgodba/42",
      matches: [
        {
          id: 2,
          title: "Drugi naslov",
          providerName: "Nova24TV",
          side: "right",
        },
        {
          id: 1,
          title: "Prvi & naslov",
          providerName: "RTV SLO",
          side: "left",
        },
      ],
    });
  });

  it("returns null when a story has no members", () => {
    const row: RawSearchStoryRow = {
      story_id: 99,
      story_title: "Empty",
      last_article_published_at: "2026-12-09T12:00:00.000Z",
      matched_article_ids: [],
      summary_title: null,
      summary_bullets: null,
      members: [],
    };
    expect(toSearchResult(row)).toBeNull();
  });
});
