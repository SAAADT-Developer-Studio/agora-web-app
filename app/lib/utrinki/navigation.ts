const REEL_MOUNTED_KEY = "vidik.utrinki.v1.mounted";

/** How long a reel-owned URL update may suppress a loader revalidation. */
const SYNC_WINDOW_MS = 250;

let syncingUntil = 0;

/** The next in-reel URL change came from the reel, not from a link click. */
export function markUtrinkiUrlSync() {
  syncingUntil = Date.now() + SYNC_WINDOW_MS;
}

export function reelIsSyncingUrl() {
  return Date.now() < syncingUntil;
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
  currentPath: string;
  nextPath: string;
  syncing: boolean;
  defaultShouldRevalidate: boolean;
}) {
  if (
    input.syncing &&
    input.currentPath === "/utrinki" &&
    input.nextPath === "/utrinki"
  ) {
    return false;
  }
  return input.defaultShouldRevalidate;
}
