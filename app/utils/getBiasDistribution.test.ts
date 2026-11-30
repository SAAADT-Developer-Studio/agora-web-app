import { describe, expect, it } from "vitest";
import { getBiasDistribution } from "./getBiasDistribution";

const rated = (...ratings: (string | null)[]) =>
  ratings.map((biasRating) => ({ newsProvider: { biasRating } }));

describe("getBiasDistribution", () => {
  it("keeps the three shares at 100 % when plain rounding would not", () => {
    // 7 left, 1 right of 8 → 87.5 / 12.5; Math.round gives 88 + 13 = 101.
    const d = getBiasDistribution(
      rated(...Array<string>(7).fill("left"), "right"),
    );
    expect(d.leftPercent + d.centerPercent + d.rightPercent).toBe(100);
  });

  it("ignores unrated outlets in the shares", () => {
    const d = getBiasDistribution(rated("left", "center", null));
    expect(d).toMatchObject({
      leftPercent: 50,
      centerPercent: 50,
      rightPercent: 0,
      totalCount: 2,
    });
  });

  it("is all zeros with no rated articles", () => {
    const d = getBiasDistribution(rated(null));
    expect(d.leftPercent + d.centerPercent + d.rightPercent).toBe(0);
  });
});
