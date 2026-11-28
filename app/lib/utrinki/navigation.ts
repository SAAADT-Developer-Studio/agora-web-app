const REEL_MOUNTED_KEY = "vidik.utrinki.v1.mounted";

/** Same document, only the query changed (`?zgodba=`, back/forward, swipe). */
export function isUtrinkiSearchChange(current: URL, next: URL) {
  return current.pathname === "/utrinki" && next.pathname === "/utrinki";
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
 * Back/forward into the reel, including a full document back/forward.
 * A reload is not a return: the reader should land on the next unseen card.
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
  // Swipes and back/forward only change the query. Reloading the loader
  // hands the reel a new `page.stories` and resets it to the first card.
  if (isUtrinkiSearchChange(input.current, input.next)) return false;
  return input.defaultShouldRevalidate;
}
