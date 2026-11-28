import { describe, expect, it } from "vitest";
import { groupMergedFrom, mergeTarget } from "./storyMerge";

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

describe("groupMergedFrom", () => {
  it("groups absorbed story ids under the survivor", () => {
    const grouped = groupMergedFrom([
      { id: 100, survivor: 200 },
      { id: 150, survivor: 200 },
      { id: 100, survivor: 200 },
      { id: 300, survivor: 300 },
    ]);

    expect(grouped.get(200)).toEqual([100, 150]);
    expect(grouped.get(300)).toBeUndefined();
  });
});
