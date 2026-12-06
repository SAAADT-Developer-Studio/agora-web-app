/**
 * When to ask a reader to bookmark Vidik.
 *
 * Only *engaged* time counts: the tab is visible and the reader scrolled,
 * tapped, clicked or typed in the last `IDLE_AFTER_MS`. A tab left open in
 * the background never qualifies. Time adds up across pages in one browser
 * session (sessionStorage), so a reader who opens three stories qualifies the
 * same as one who stays on a single page.
 */

export const BOOKMARK_KEYS = {
  device: "vidik.bookmark.v1",
  session: "vidik.bookmark.v1.session",
} as const;

/** Interactions older than this stop the engagement clock. */
export const IDLE_AFTER_MS = 30_000;
/** A first-time reader has to stay a while. */
export const FIRST_VISIT_ENGAGED_MS = 120_000;
/** Someone back on another day has already shown intent. */
export const RETURNING_ENGAGED_MS = 45_000;
/** After "Ne zdaj", wait this long before asking again. */
export const DISMISS_COOLDOWN_MS = 21 * 24 * 60 * 60 * 1000;
/** Never ask more often than this, whatever the reader does. */
export const MAX_SHOWS = 3;
/**
 * Landing on `/` with no referrer on this many different days means the
 * reader types the address or already has a bookmark.
 */
export const DIRECT_DAYS_ENOUGH = 3;
const MAX_DAYS_KEPT = 10;

export type BookmarkDeviceState = {
  /** Local calendar days (YYYY-MM-DD) with a visit, newest last. */
  visitDays: string[];
  /** Days the reader landed on `/` with no referrer. */
  directDays: string[];
  shownCount: number;
  dismissedAt: number | null;
  /** The reader bookmarked or installed. Never ask again. */
  doneAt: number | null;
};

export const EMPTY_DEVICE_STATE: BookmarkDeviceState = {
  visitDays: [],
  directDays: [],
  shownCount: 0,
  dismissedAt: null,
  doneAt: null,
};

function stringDays(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((d): d is string => typeof d === "string")
    .slice(-MAX_DAYS_KEPT);
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Storage is user-editable; anything unexpected falls back to defaults. */
export function sanitizeDeviceState(value: unknown): BookmarkDeviceState {
  if (!value || typeof value !== "object") return { ...EMPTY_DEVICE_STATE };
  const v = value as Record<string, unknown>;
  return {
    visitDays: stringDays(v.visitDays),
    directDays: stringDays(v.directDays),
    shownCount: finiteOrNull(v.shownCount) ?? 0,
    dismissedAt: finiteOrNull(v.dismissedAt),
    doneAt: finiteOrNull(v.doneAt),
  };
}

export function localDay(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDay(days: string[], day: string) {
  return days.includes(day) ? days : [...days, day].slice(-MAX_DAYS_KEPT);
}

/**
 * Note a page load. `direct` is a landing on `/` with an empty referrer,
 * which is what opening a bookmark or typing vidik.si looks like.
 */
export function recordVisit(
  state: BookmarkDeviceState,
  { day, direct }: { day: string; direct: boolean },
): BookmarkDeviceState {
  return {
    ...state,
    visitDays: addDay(state.visitDays, day),
    directDays: direct ? addDay(state.directDays, day) : state.directDays,
  };
}

export function isReturning(state: BookmarkDeviceState, today: string) {
  return state.visitDays.some((d) => d !== today);
}

export function engagedMsNeeded(state: BookmarkDeviceState, today: string) {
  return isReturning(state, today)
    ? RETURNING_ENGAGED_MS
    : FIRST_VISIT_ENGAGED_MS;
}

/** Whether the reader may be asked at all, before counting engaged time. */
export function isEligible(state: BookmarkDeviceState, now: number) {
  if (state.doneAt != null) return false;
  if (state.shownCount >= MAX_SHOWS) return false;
  if (state.directDays.length >= DIRECT_DAYS_ENOUGH) return false;
  if (
    state.dismissedAt != null &&
    now - state.dismissedAt < DISMISS_COOLDOWN_MS
  )
    return false;
  return true;
}

export function shouldPrompt(
  state: BookmarkDeviceState,
  engagedMs: number,
  now: Date,
) {
  return (
    isEligible(state, now.getTime()) &&
    engagedMs >= engagedMsNeeded(state, localDay(now))
  );
}

/**
 * Where the reader adds a bookmark. `star` is the ☆ at the right end of the
 * address bar (Chrome, Edge, Firefox, Opera). Desktop Safari has no star;
 * its bookmark lives under the Share button.
 */
export type BookmarkPlatform = "star" | "safari" | "ios" | "android";

export function detectPlatform(nav: {
  userAgent: string;
  maxTouchPoints?: number;
}): BookmarkPlatform {
  const ua = nav.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return "ios";
  // iPadOS reports a Mac user agent; touch support gives it away.
  if (/Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1) return "ios";
  if (/Android/.test(ua)) return "android";
  if (/Safari\//.test(ua) && !/Chrome|Chromium|Edg\/|OPR\//.test(ua))
    return "safari";
  return "star";
}
