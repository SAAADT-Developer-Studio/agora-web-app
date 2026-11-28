import { describe, expect, it } from "vitest";
import {
  isReturningToReel,
  isUtrinkiZgodbaOnlyChange,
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

  it("does not revalidate a zgodba change, and does revalidate category or page", () => {
    const current = new URL("https://vidik.si/utrinki");
    const next = new URL("https://vidik.si/utrinki?zgodba=7");
    expect(isUtrinkiZgodbaOnlyChange(current, next)).toBe(true);
    expect(
      shouldRevalidateUtrinki({
        current,
        next,
        defaultShouldRevalidate: true,
      }),
    ).toBe(false);
    expect(
      shouldRevalidateUtrinki({
        current: next,
        next: new URL("https://vidik.si/utrinki?zgodba=8"),
        defaultShouldRevalidate: true,
      }),
    ).toBe(false);
    expect(
      shouldRevalidateUtrinki({
        current: new URL("https://vidik.si/utrinki?kategorija=politika"),
        next: new URL("https://vidik.si/utrinki?kategorija=sport"),
        defaultShouldRevalidate: true,
      }),
    ).toBe(true);
    expect(
      shouldRevalidateUtrinki({
        current: new URL("https://vidik.si/utrinki?stran=1&zgodba=7"),
        next: new URL("https://vidik.si/utrinki?stran=2&zgodba=7"),
        defaultShouldRevalidate: true,
      }),
    ).toBe(true);
    expect(
      shouldRevalidateUtrinki({
        current: next,
        next: new URL("https://vidik.si/zgodba/7"),
        defaultShouldRevalidate: true,
      }),
    ).toBe(true);
  });
});
