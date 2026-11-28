import { describe, expect, it } from "vitest";
import {
  SAVED_IDS_CAP,
  parseSavedIds,
  savedReelHref,
  savedStoriesHref,
} from "~/lib/utrinki/model";
import { isUnindexedPath } from "~/lib/seo/unindexed";

describe("saved stories", () => {
  it("keeps unique positive ids in order", () => {
    expect(parseSavedIds("3,1,3,abc,-2,0,1.5,,7")).toEqual([3, 1, 7]);
    expect(parseSavedIds(null)).toEqual([]);
    expect(parseSavedIds("")).toEqual([]);
  });

  it("caps how many ids one request takes", () => {
    const raw = Array.from({ length: 150 }, (_, i) => i + 1).join(",");
    expect(parseSavedIds(raw)).toHaveLength(SAVED_IDS_CAP);
  });

  it("builds reel and data links with readable commas", () => {
    expect(savedReelHref([5, 2])).toBe("/utrinki?shranjeni=5,2");
    expect(savedReelHref([5, 2], 2)).toBe("/utrinki?shranjeni=5,2&zgodba=2");
    expect(savedStoriesHref([5, 2])).toBe("/api/shranjeno?ids=5,2");
  });

  it("keeps the saved-stories API out of search", () => {
    expect(isUnindexedPath("/api/shranjeno")).toBe(true);
    expect(isUnindexedPath("/shranjeno")).toBe(false);
  });
});
