import { describe, expect, it } from "vitest";
import { highlightPattern, prefixTsQuery } from "~/lib/services/search";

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
