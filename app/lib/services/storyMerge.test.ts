import { describe, expect, it } from "vitest";
import { mergeTarget } from "./storyMerge";

describe("mergeTarget", () => {
  it("returns the survivor id", () => {
    expect(mergeTarget(9, 5)).toBe(9);
    expect(mergeTarget("9", 5)).toBe(9);
  });

  it("never redirects to itself or to garbage", () => {
    expect(mergeTarget(5, 5)).toBeNull();
    expect(mergeTarget(null, 5)).toBeNull();
    expect(mergeTarget(undefined, 5)).toBeNull();
    expect(mergeTarget("x", 5)).toBeNull();
  });
});
