import { describe, expect, it } from "vitest";
import {
  DISMISS_COOLDOWN_MS,
  EMPTY_DEVICE_STATE,
  FIRST_VISIT_ENGAGED_MS,
  RETURNING_ENGAGED_MS,
  detectPlatform,
  recordVisit,
  sanitizeDeviceState,
  shouldPrompt,
} from "./bookmarkPrompt";

const now = new Date(2026, 11, 6, 12, 0, 0);
const today = "2026-12-06";

describe("shouldPrompt", () => {
  it("waits two minutes of engaged time on a first visit", () => {
    const state = recordVisit(EMPTY_DEVICE_STATE, {
      day: today,
      direct: false,
    });
    expect(shouldPrompt(state, FIRST_VISIT_ENGAGED_MS - 1, now)).toBe(false);
    expect(shouldPrompt(state, FIRST_VISIT_ENGAGED_MS, now)).toBe(true);
  });

  it("asks a reader back from an earlier day sooner", () => {
    let state = recordVisit(EMPTY_DEVICE_STATE, {
      day: "2026-12-01",
      direct: false,
    });
    state = recordVisit(state, { day: today, direct: false });
    expect(shouldPrompt(state, RETURNING_ENGAGED_MS, now)).toBe(true);
  });

  it("never asks again after the reader bookmarked", () => {
    const state = { ...EMPTY_DEVICE_STATE, doneAt: now.getTime() - 1e12 };
    expect(shouldPrompt(state, 1e9, now)).toBe(false);
  });

  it("waits out the cooldown after a dismissal", () => {
    const recent = {
      ...EMPTY_DEVICE_STATE,
      dismissedAt: now.getTime() - DISMISS_COOLDOWN_MS + 1,
    };
    const old = {
      ...EMPTY_DEVICE_STATE,
      dismissedAt: now.getTime() - DISMISS_COOLDOWN_MS,
    };
    expect(shouldPrompt(recent, 1e9, now)).toBe(false);
    expect(shouldPrompt(old, 1e9, now)).toBe(true);
  });

  it("stops after three showings", () => {
    expect(
      shouldPrompt({ ...EMPTY_DEVICE_STATE, shownCount: 3 }, 1e9, now),
    ).toBe(false);
  });

  it("skips readers who come straight to the home page on three days", () => {
    let state = EMPTY_DEVICE_STATE;
    for (const day of ["2026-12-01", "2026-12-03", today]) {
      state = recordVisit(state, { day, direct: true });
    }
    expect(shouldPrompt(state, 1e9, now)).toBe(false);
  });
});

describe("recordVisit", () => {
  it("keeps each day once", () => {
    let state = recordVisit(EMPTY_DEVICE_STATE, { day: today, direct: true });
    state = recordVisit(state, { day: today, direct: true });
    expect(state.visitDays).toEqual([today]);
    expect(state.directDays).toEqual([today]);
  });
});

describe("sanitizeDeviceState", () => {
  it("falls back to defaults for junk", () => {
    expect(sanitizeDeviceState("nope")).toEqual(EMPTY_DEVICE_STATE);
    expect(
      sanitizeDeviceState({ visitDays: [1, "2026-12-01"], shownCount: "x" }),
    ).toEqual({ ...EMPTY_DEVICE_STATE, visitDays: ["2026-12-01"] });
  });
});

describe("detectPlatform", () => {
  it("tells platforms apart", () => {
    expect(
      detectPlatform({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)" }),
    ).toBe("ios");
    expect(
      detectPlatform({
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
        maxTouchPoints: 5,
      }),
    ).toBe("ios");
    expect(
      detectPlatform({ userAgent: "Mozilla/5.0 (Linux; Android 15)" }),
    ).toBe("android");
    expect(
      detectPlatform({
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
      }),
    ).toBe("mac");
    expect(detectPlatform({ userAgent: "Mozilla/5.0 (Windows NT 10.0)" })).toBe(
      "desktop",
    );
  });
});
