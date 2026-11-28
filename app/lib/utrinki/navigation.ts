const REEL_MOUNTED_KEY = "vidik.utrinki.v1.mounted";
/**
 * Survives SPA navigations in this document and resets on refresh, because a
 * new page load evaluates the module again. sessionStorage would not.
 */
let reloadIgnored = false;

/**
 * `/utrinki` → `/utrinki` where every query param except `zgodba` is unchanged.
 * Category and page changes still need a loader run.
 */
export function isUtrinkiZgodbaOnlyChange(current: URL, next: URL) {
  if (current.pathname !== "/utrinki" || next.pathname !== "/utrinki") {
    return false;
  }
  return searchWithout(current, "zgodba") === searchWithout(next, "zgodba");
}

function searchWithout(url: URL, key: string) {
  const params = new URLSearchParams(url.search);
  params.delete(key);
  params.sort();
  return params.toString();
}

/** History state the reel sets when it writes `?zgodba=` itself. */
export function isReelSyncedLocation(state: unknown) {
  return (
    typeof state === "object" &&
    state !== null &&
    "utrinkiSync" in state &&
    (state as { utrinkiSync?: unknown }).utrinkiSync === true
  );
}

export function reelMountedBefore() {
  try {
    return sessionStorage.getItem(REEL_MOUNTED_KEY) === "1";
  } catch {
    return false;
  }
}

export function markReelMounted() {
  try {
    sessionStorage.setItem(REEL_MOUNTED_KEY, "1");
  } catch {
    // Session storage can throw in private mode. Back still works.
  }
}

export function documentNavigationType() {
  try {
    const entry = performance.getEntriesByType("navigation").at(0);
    if (!entry || !("type" in entry)) return undefined;
    return typeof entry.type === "string" ? entry.type : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A document reload should open on the next unseen card, but only for that
 * first landing. After the reader leaves /utrinki (opens a story) and comes
 * back, Back is a return even if the document itself was loaded with F5.
 */
export function documentNavigationForReel(type: string | undefined) {
  if (type !== "reload") return type;
  return reloadIgnored ? undefined : "reload";
}

/** Call when the reel unmounts. Ignores the document reload after a real leave. */
export function noteReelLeftDocument() {
  try {
    if (
      typeof window !== "undefined" &&
      window.location.pathname !== "/utrinki"
    ) {
      reloadIgnored = true;
    }
  } catch {
    // Location can throw in a torn-down document. Back still works.
  }
}

/** A new document starts with the flag clear. Tests use this to simulate F5. */
export function resetDocumentNavigationForTests() {
  reloadIgnored = false;
}

/**
 * Back/forward into the reel, including a full document back/forward.
 * A reload passed from `documentNavigationForReel` is the first landing only.
 */
export function isReturningToReel(input: {
  navigationType: string;
  documentNavigation: string | undefined;
  mountedBefore: boolean;
}) {
  if (input.documentNavigation === "reload") return false;
  if (input.documentNavigation === "back_forward") return true;
  return input.mountedBefore && input.navigationType === "POP";
}

/**
 * A real deep link stays first even when that story was seen.
 * A `?zgodba=` the reel wrote itself does not, unless the reader is coming
 * back to that card (Back from the story, or back/forward in history).
 */
export function shouldPinFocusedStory(input: {
  reelSync: boolean;
  seen: boolean;
  returning: boolean;
}) {
  if (!input.reelSync || !input.seen) return true;
  return input.returning;
}

export function shouldRevalidateUtrinki(input: {
  current: URL;
  next: URL;
  defaultShouldRevalidate: boolean;
}) {
  // Swipes and back/forward only change `?zgodba=`. A new category or page
  // still has to load. Reloading on a swipe hands the reel a new story list.
  if (isUtrinkiZgodbaOnlyChange(input.current, input.next)) return false;
  return input.defaultShouldRevalidate;
}
