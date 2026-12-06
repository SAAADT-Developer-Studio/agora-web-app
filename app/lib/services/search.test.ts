import { describe, expect, it } from "vitest";
import { prefixTsQuery } from "~/lib/services/search";

describe("prefixTsQuery", () => {
  it("prefix-matches trimmed stems so inflected forms match", () => {
    expect(prefixTsQuery("Vlada")).toBe("vlad:*");
    expect(prefixTsQuery("predsednik države")).toBe("predsedn:* & držav:*");
    expect(prefixTsQuery("NSi")).toBe("nsi:*");
  });

  it("drops filler words unless nothing longer is left", () => {
    expect(prefixTsQuery("pingvini na antarktiki")).toBe(
      "pingvi:* & antarkti:*",
    );
    expect(prefixTsQuery("EU")).toBe("eu:*");
  });

  it("keeps only letters and digits, so tsquery syntax cannot leak in", () => {
    expect(prefixTsQuery("golob & !(janša | x):*")).toBe("golo:* & janš:*");
    expect(prefixTsQuery("  ?! ")).toBeNull();
  });
});
