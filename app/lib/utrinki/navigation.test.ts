import { describe, expect, it } from "vitest";
import {
  isReturningToReel,
  shouldPinFocusedStory,
  shouldRevalidateUtrinki,
} from "~/lib/utrinki/navigation";

describe("utrinki focus and history", () => {
  it("pins a real deep link and a return, not a seen story the reel wrote", () => {
    expect(
      shouldPinFocusedStory({ reelSync: false, seen: true, returning: false }),
    ).toBe(true);
    expect(
      shouldPinFocusedStory({ reelSync: true, seen: false, returning: false }),
    ).toBe(true);
    expect(
      shouldPinFocusedStory({ reelSync: true, seen: true, returning: false }),
    ).toBe(false);
    expect(
      shouldPinFocusedStory({ reelSync: true, seen: true, returning: true }),
    ).toBe(true);
  });

  it("treats back/forward as a return and a reload as a fresh open", () => {
    expect(
      isReturningToReel({
        navigationType: "POP",
        documentNavigation: "reload",
        mountedBefore: true,
      }),
    ).toBe(false);
    expect(
      isReturningToReel({
        navigationType: "POP",
        documentNavigation: "back_forward",
        mountedBefore: false,
      }),
    ).toBe(true);
    expect(
      isReturningToReel({
        navigationType: "POP",
        documentNavigation: "navigate",
        mountedBefore: true,
      }),
    ).toBe(true);
    expect(
      isReturningToReel({
        navigationType: "PUSH",
        documentNavigation: "navigate",
        mountedBefore: true,
      }),
    ).toBe(false);
  });

  it("skips a loader reload only while the reel is writing its own url", () => {
    expect(
      shouldRevalidateUtrinki({
        currentPath: "/utrinki",
        nextPath: "/utrinki",
        syncing: true,
        defaultShouldRevalidate: true,
      }),
    ).toBe(false);
    expect(
      shouldRevalidateUtrinki({
        currentPath: "/utrinki",
        nextPath: "/zgodba/7",
        syncing: true,
        defaultShouldRevalidate: true,
      }),
    ).toBe(true);
    expect(
      shouldRevalidateUtrinki({
        currentPath: "/utrinki",
        nextPath: "/utrinki",
        syncing: false,
        defaultShouldRevalidate: true,
      }),
    ).toBe(true);
  });
});
