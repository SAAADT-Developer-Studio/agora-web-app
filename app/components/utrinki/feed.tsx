import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Bookmark, ChevronDown, ChevronUp } from "lucide-react";
import {
  NavigationType,
  useLocation,
  useNavigate,
  useNavigationType,
} from "react-router";
import { toast } from "sonner";
import { cn } from "~/lib/utils";
import { StoryCard } from "~/components/utrinki/story-card";
import { SourcesSheet } from "~/components/utrinki/sources-sheet";
import { SavedSheet } from "~/components/utrinki/saved-sheet";
import { EndCard } from "~/components/utrinki/end-card";
import { LikeButton } from "~/components/utrinki/like-button";
import {
  SWIPE_HINT_CYCLE_MS,
  SWIPE_HINT_CYCLES,
  SwipeHint,
} from "~/components/utrinki/swipe-hint";
import { captureReel, dwellBucket } from "~/lib/utrinki/analytics";
import { readAnonymousUserId } from "~/lib/anonymousUserId";
import { useUtrinkiStore } from "~/lib/utrinki/use-utrinki-store";
import { useSavedStories } from "~/hooks/use-saved-stories";
import {
  isDeprioritized,
  orderFeed,
  readScroll,
  sanitizeHint,
  sanitizeSeen,
  seenEntryFor,
  UTRINKI_KEYS,
  writeScroll,
  type SeenMap,
} from "~/lib/utrinki/store";
import {
  appendUniqueStories,
  isUtrinkiPage,
  parseUtrinkiFocus,
  reelStoryUrl,
  utrinkiDataHref,
  type UtrinkiCategory,
  type UtrinkiPage,
  type UtrinkiStory,
} from "~/lib/utrinki/model";
import {
  documentNavigationForReel,
  documentNavigationType,
  isReelSyncedLocation,
  isReturningToReel,
  markReelMounted,
  noteReelLeftDocument,
  reelMountedBefore,
  shouldPinFocusedStory,
} from "~/lib/utrinki/navigation";

async function shareStory(story: UtrinkiStory) {
  captureReel("reel_share", { story_id: story.id });
  const url = new URL(story.storyPath, window.location.origin).href;
  if (navigator.share) {
    try {
      await navigator.share({ title: story.title, text: story.title, url });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast.success("Povezava je kopirana.");
  } catch {
    toast.error("Povezave ni bilo mogoče kopirati.");
  }
}

/** Read straight from storage: the store hook reports defaults until mount. */
function hintAlreadyShown() {
  try {
    const raw = localStorage.getItem(UTRINKI_KEYS.hint);
    return raw !== null && sanitizeHint(JSON.parse(raw)) !== null;
  } catch {
    return false;
  }
}

function readStoredSeen(): SeenMap {
  try {
    const raw = localStorage.getItem(UTRINKI_KEYS.seen);
    return sanitizeSeen(raw ? JSON.parse(raw) : null);
  } catch {
    return {};
  }
}

/** Which loaded page an on-screen card belongs to, for the scroll restore. */
function chunkPageFor(
  index: number,
  start: number,
  chunks: readonly { length: number }[],
) {
  let cursor = 0;
  for (let i = 0; i < chunks.length; i++) {
    const len = chunks[i]?.length ?? 0;
    if (len === 0) continue;
    if (index < cursor + len) return start + i;
    cursor += len;
  }
  return start + Math.max(chunks.length - 1, 0);
}

/** Start loading the next page this many cards before the end. */
const AUTOLOAD_AHEAD = 3;

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return reduced;
}

export function UtrinkiFeed({ page }: { page: UtrinkiPage }) {
  const store = useUtrinkiStore();
  const savedStories = useSavedStories();
  const location = useLocation();
  const navigate = useNavigate();
  const historyAction = useNavigationType();
  const reduced = usePrefersReducedMotion();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState<UtrinkiStory[][]>([page.stories]);
  const [hasMore, setHasMore] = useState(page.hasMore);
  const [activeIndex, setActiveIndex] = useState(0);
  const [seenThisVisit, setSeenThisVisit] = useState<ReadonlySet<number>>(
    () => new Set(),
  );
  const [sourcesId, setSourcesId] = useState<number | null>(null);
  const [savedOpen, setSavedOpen] = useState(false);
  /** Last save, so its bookmark pops and the chip briefly says "Shranjeno". */
  const [justSaved, setJustSaved] = useState<{
    id: number;
    at: number;
  } | null>(null);
  const [readerId, setReaderId] = useState<string | null>();
  const [hintVisible, setHintVisible] = useState(false);
  const hintChecked = useRef(false);
  const [olderStatus, setOlderStatus] = useState<"idle" | "loading" | "error">(
    "idle",
  );
  const [orderSeen, setOrderSeen] = useState(store.seen);
  const [clientReady, setClientReady] = useState(false);
  // False until the post-reorder render. Marks before that stick to the
  // server-first card, which the reader never actually had on screen.
  const [settled, setSettled] = useState(false);
  const blockMark = useRef(true);
  /** Index we have actually settled on. Marks and the URL follow only this. */
  const intendedIndex = useRef(0);
  const positioned = useRef(false);
  const aligned = useRef(false);
  const seenRef = useRef(store.seen);
  seenRef.current = store.seen;
  const openedSeen = useRef<SeenMap>({});
  const mountedBefore = useRef(false);
  // Captured once per mount. A reload stops counting after the reader leaves
  // /utrinki, so Back from a story still returns to that card.
  const documentNav = useRef(
    documentNavigationForReel(documentNavigationType()),
  );
  const rememberRef = useRef(store.remember);
  rememberRef.current = store.remember;
  /** History key whose `?zgodba=` already matches the card the reel wrote. */
  const syncedKey = useRef<string | null>(null);
  const pendingUrl = useRef<string | null>(null);
  const loadedPages = useRef(new Set<number>([page.page]));
  const latestPage = useRef(page.page);
  const requestGen = useRef(0);
  const inflightPage = useRef<number | null>(null);
  const wantMore = useRef(false);
  const dwell = useRef<{
    id: number;
    category: string;
    storyCategory: string | null;
    started: number;
  } | null>(null);

  useEffect(() => {
    try {
      setReaderId(readAnonymousUserId(localStorage));
    } catch {
      setReaderId(null);
    }
  }, []);

  useEffect(() => {
    requestGen.current += 1;
    inflightPage.current = null;
    loadedPages.current = new Set([page.page]);
    latestPage.current = page.page;
    // A loader re-run briefly activates index 0 before the reorder. Hold
    // marks for this commit so that flash is not stored as seen.
    blockMark.current = true;
    positioned.current = false;
    aligned.current = false;
    intendedIndex.current = 0;
    setSettled(false);
    setPages([page.stories]);
    setHasMore(page.hasMore);
    setActiveIndex(0);
    setOlderStatus("idle");
    setSeenThisVisit(new Set());
    const stored = readStoredSeen();
    openedSeen.current = stored;
    setOrderSeen(stored);
    // A new page (or a new ?zgodba= link) starts at its first card.
    scrollerRef.current?.scrollTo?.({ top: 0 });
  }, [page.category, page.page, page.stories, page.hasMore]);

  useLayoutEffect(() => {
    try {
      history.scrollRestoration = "manual";
    } catch {
      // Some embedded browsers refuse the flag. The reel still works.
    }
    mountedBefore.current = reelMountedBefore();
    markReelMounted();
    const stored = readStoredSeen();
    openedSeen.current = stored;
    setOrderSeen(stored);
    setClientReady(true);
  }, []);

  useEffect(() => {
    return () => noteReelLeftDocument();
  }, []);

  const rewoundReload = useRef(false);

  useLayoutEffect(() => {
    setOrderSeen((current) => {
      if (Object.keys(current).length > 0) return current;
      return seenRef.current;
    });
  }, [store.seen]);

  const fetchPage = useCallback(
    async (next: number) => {
      if (
        loadedPages.current.has(next) ||
        next < 0 ||
        inflightPage.current !== null
      ) {
        return;
      }
      const generation = requestGen.current;
      inflightPage.current = next;
      setOlderStatus("loading");
      try {
        const response = await fetch(
          utrinkiDataHref(page.category, next, Boolean(page.draft)),
          { headers: { Accept: "application/json" } },
        );
        if (generation !== requestGen.current) return;
        if (!response.ok) throw new Error("utrinki page failed");
        const body: unknown = await response.json();
        if (generation !== requestGen.current) return;
        if (!isUtrinkiPage(body) || body.category !== page.category) {
          throw new Error("utrinki page failed");
        }
        loadedPages.current.add(body.page);
        latestPage.current = body.page;
        setPages((current) => {
          const appended = appendUniqueStories(current, body.stories);
          if (appended === current) wantMore.current = false;
          return appended;
        });
        // The server clamps past its page cap; a different page back means
        // there is nothing further, so stop instead of asking forever.
        setHasMore(body.hasMore && body.page === next);
        setOlderStatus("idle");
      } catch {
        if (generation !== requestGen.current) return;
        wantMore.current = false;
        setOlderStatus("error");
      } finally {
        if (inflightPage.current === next) inflightPage.current = null;
      }
    },
    [page.category, page.draft],
  );

  const hidden = store.hidden;
  const seenForOrder = useMemo(() => {
    const copy = { ...orderSeen };
    for (const id of seenThisVisit) {
      // Stories already seen before this visit stay at the back. A card
      // watched just now stays put until the next visit.
      if (openedSeen.current[String(id)]) continue;
      delete copy[String(id)];
    }
    return copy;
  }, [orderSeen, seenThisVisit]);
  const focusStory =
    page.focus !== undefined
      ? pages[0]?.find((story) => story.id === page.focus)
      : undefined;
  const reelSync = clientReady && isReelSyncedLocation(location.state);
  const returning = isReturningToReel({
    navigationType: historyAction,
    documentNavigation: documentNav.current ?? undefined,
    mountedBefore: mountedBefore.current,
  });
  const pinFocus =
    focusStory !== undefined &&
    shouldPinFocusedStory({
      reelSync,
      seen: isDeprioritized(
        focusStory.updatedAt,
        seenEntryFor(orderSeen, focusStory.id, focusStory.mergedFrom),
      ),
      returning,
    });
  useLayoutEffect(() => {
    if (rewoundReload.current || !clientReady) return;
    if (documentNav.current !== "reload") return;
    // A reload should open on the next unseen card, not the scroll offset
    // or the ?zgodba= the reel wrote last time.
    rewoundReload.current = true;
    if (pinFocus) return;
    setActiveIndex(0);
    scrollerRef.current?.scrollTo?.({ top: 0 });
  }, [clientReady, pinFocus]);
  const orderedPages = useMemo(
    () =>
      pages.map((chunk, index) => {
        // The saved reel keeps the reader's order and never hides a story.
        const ordered = page.saved
          ? chunk
          : orderFeed(chunk, seenForOrder, hidden);
        // A real deep link stays first. A story the reel wrote into the
        // url does not, once it has been seen, unless Back is returning to it.
        if (index !== 0 || !focusStory || !pinFocus) return ordered;
        if (!chunk.some((story) => story.id === focusStory.id)) return ordered;
        return [
          focusStory,
          ...ordered.filter((story) => story.id !== focusStory.id),
        ];
      }),
    [pages, seenForOrder, hidden, focusStory, pinFocus, page.saved],
  );
  const visible = useMemo(() => orderedPages.flat(), [orderedPages]);

  const progress = useMemo(() => {
    const count = visible.length;
    if (count === 0) return { index: 0, count: 1, end: true };
    if (activeIndex >= count) {
      return { index: count - 1, count, end: true };
    }
    return { index: activeIndex, count, end: false };
  }, [activeIndex, visible.length]);

  const scrollToIndex = useCallback(
    (index: number, behavior?: ScrollBehavior) => {
      const root = scrollerRef.current;
      const target = root?.querySelector<HTMLElement>(
        `[data-feed-index="${index}"]`,
      );
      target?.scrollIntoView({
        block: "start",
        behavior: behavior ?? (reduced ? "auto" : "smooth"),
      });
    },
    [reduced],
  );

  useEffect(() => {
    if (!wantMore.current) return;
    wantMore.current = false;
    const previous = pages.slice(0, -1);
    const index = previous.reduce(
      (sum, chunk) => sum + orderFeed(chunk, seenForOrder, hidden).length,
      0,
    );
    scrollToIndex(index);
    // Scroll once when a requested page arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages.length]);

  useEffect(() => {
    const root = scrollerRef.current;
    if (!root) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const best = entries
          .filter(
            (entry) => entry.isIntersecting && entry.intersectionRatio >= 0.55,
          )
          .slice()
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (!best || !(best.target instanceof HTMLElement)) return;
        const index = Number(best.target.dataset.feedIndex);
        if (Number.isInteger(index)) setActiveIndex(index);
      },
      { root, threshold: [0.55, 0.8] },
    );
    for (const node of root.querySelectorAll("[data-feed-index]")) {
      observer.observe(node);
    }
    return () => observer.disconnect();
  }, [visible.length, hasMore]);

  useLayoutEffect(() => {
    if (!settled || positioned.current) return;
    if (page.focus !== undefined) {
      intendedIndex.current = activeIndex;
      positioned.current = true;
      return;
    }
    // The saved reel always starts at the top; it never resumes the main reel.
    const saved = page.saved ? null : readScroll(sessionStorage);
    const index =
      saved && saved.category === page.category
        ? visible.findIndex((story) => story.id === saved.storyId)
        : -1;
    const savedStory = index >= 0 ? visible[index] : undefined;
    const resume =
      savedStory !== undefined &&
      !isDeprioritized(
        savedStory.updatedAt,
        seenEntryFor(orderSeen, savedStory.id, savedStory.mergedFrom),
      );
    const next = resume ? index : 0;
    intendedIndex.current = next;
    positioned.current = true;
    if (activeIndex !== next) setActiveIndex(next);
    if (!resume) scrollerRef.current?.scrollTo?.({ top: 0 });
  }, [
    settled,
    page.focus,
    page.saved,
    page.category,
    activeIndex,
    visible,
    orderSeen,
  ]);

  useEffect(() => {
    if (!settled || blockMark.current || !positioned.current) return;
    if (page.focus !== undefined || page.saved) return;
    const saved = readScroll(sessionStorage);
    if (!saved || saved.category !== page.category) return;
    const index = visible.findIndex((story) => story.id === saved.storyId);
    const savedStory = index >= 0 ? visible[index] : undefined;
    if (
      savedStory &&
      isDeprioritized(
        savedStory.updatedAt,
        seenEntryFor(orderSeen, savedStory.id, savedStory.mergedFrom),
      )
    ) {
      return;
    }
    if (index >= 0) {
      scrollToIndex(index, "auto");
      return;
    }
    // The saved card is on a later page. Keep asking until it arrives.
    if (
      saved.page > page.page &&
      saved.page < page.page + 4 &&
      hasMore &&
      olderStatus === "idle"
    ) {
      const next = latestPage.current + 1;
      if (next <= saved.page) void fetchPage(next);
    }
    // Restore once per loaded set, after the reorder has settled.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible.map((story) => story.id).join(","), page.category, settled]);

  const flushDwell = () => {
    const current = dwell.current;
    if (!current) return;
    captureReel("reel_view", {
      story_id: current.id,
      dwell_bucket: dwellBucket(Date.now() - current.started),
      category: current.category,
      ...(current.storyCategory
        ? { story_category: current.storyCategory }
        : {}),
    });
    dwell.current = null;
  };

  const visibleRef = useRef(visible);
  const activeIndexRef = useRef(activeIndex);
  visibleRef.current = visible;
  activeIndexRef.current = activeIndex;
  const settledRef = useRef(false);
  settledRef.current = settled && !blockMark.current;
  const activeStoryId = visible[activeIndex]?.id;

  const markSeen = (story: UtrinkiStory) => {
    setSeenThisVisit((current) => {
      if (current.has(story.id)) return current;
      const next = new Set(current);
      next.add(story.id);
      return next;
    });
    rememberRef.current(story.id, story.updatedAt);
  };

  useEffect(() => {
    if (!positioned.current || !aligned.current) return;
    intendedIndex.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    if (!settled || blockMark.current || !positioned.current) return undefined;
    if (activeIndex !== intendedIndex.current) return undefined;
    aligned.current = true;
    const story = visible[activeIndex];
    if (!story) {
      flushDwell();
      return undefined;
    }
    if (dwell.current?.id !== story.id) {
      const hadPrevious = dwell.current !== null;
      flushDwell();
      if (hadPrevious) navigator.vibrate?.(10);
      dwell.current = {
        id: story.id,
        category: page.category,
        storyCategory: story.category,
        started: Date.now(),
      };
    }
    // Seen is separate from the dwell analytics: the card counts as soon as
    // it is shown, and again on the way out (swipe, Back, click-through).
    markSeen(story);
    // The saved reel is not where "back to Utrinki" should resume.
    if (!page.saved) {
      writeScroll(sessionStorage, {
        category: page.category,
        storyId: story.id,
        page: chunkPageFor(activeIndex, page.page, orderedPages),
      });
    }
    return () => {
      markSeen(story);
    };
    // remember identity changes every render; the card on screen is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled, activeIndex, activeStoryId, page.category, page.page]);

  useEffect(() => {
    if (!settled || blockMark.current || !positioned.current) return;
    if (activeIndex !== intendedIndex.current) return;
    if (location.pathname !== "/utrinki") return;
    const story = visible[activeIndex];
    if (!story) return;
    const current = `${location.pathname}${location.search}${location.hash}`;
    let storyInUrl: number | null = null;
    try {
      storyInUrl = parseUtrinkiFocus(new URLSearchParams(location.search));
    } catch {
      storyInUrl = null;
    }
    if (storyInUrl === story.id) {
      syncedKey.current = location.key;
      pendingUrl.current = null;
      return;
    }
    // Back/forward moved the url. Follow that card instead of writing over it.
    if (
      historyAction === NavigationType.Pop &&
      syncedKey.current !== null &&
      location.key !== syncedKey.current &&
      storyInUrl != null
    ) {
      return;
    }
    let next: string;
    try {
      next = reelStoryUrl(new URL(current, "https://vidik.si").href, story.id);
    } catch {
      return;
    }
    if (next === current || pendingUrl.current === next) return;
    pendingUrl.current = next;
    // Replace, so a swipe does not add a history entry. Opening a story is
    // a normal link and still pushes; Back from that story returns here.
    void navigate(next, {
      replace: true,
      preventScrollReset: true,
      state: { utrinkiSync: true },
    });
    // location.key is read inside; the story id and the search are the triggers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    settled,
    activeIndex,
    activeStoryId,
    historyAction,
    location.key,
    location.search,
  ]);

  useEffect(() => {
    if (historyAction !== NavigationType.Pop) return;
    if (syncedKey.current === null || location.key === syncedKey.current) {
      return;
    }
    const storyInUrl = parseUtrinkiFocus(new URLSearchParams(location.search));
    if (storyInUrl == null) return;
    const index = visible.findIndex((story) => story.id === storyInUrl);
    if (index < 0 || index === activeIndex) return;
    setActiveIndex(index);
    scrollToIndex(index, "auto");
  }, [
    activeIndex,
    historyAction,
    location.key,
    location.search,
    scrollToIndex,
    visible,
  ]);

  useEffect(() => {
    const markCurrent = () => {
      if (!settledRef.current) return;
      const story = visibleRef.current[activeIndexRef.current];
      if (story) rememberRef.current(story.id, story.updatedAt);
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        flushDwell();
        markCurrent();
      }
    };
    const onPageHide = () => {
      flushDwell();
      markCurrent();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      flushDwell();
      markCurrent();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Runs after the mark effect, so a reset in this commit can block marks
  // and the following render is the one that records the card on screen.
  useEffect(() => {
    if (!clientReady) return;
    blockMark.current = false;
    setSettled(true);
  }, [
    clientReady,
    orderSeen,
    page.category,
    page.page,
    page.stories,
    page.hasMore,
  ]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.closest("input, textarea")) return;
      if (sourcesId !== null || savedOpen) return;
      const last = visible.length;
      if (
        event.key === "ArrowDown" ||
        event.key === "PageDown" ||
        event.key === "j"
      ) {
        event.preventDefault();
        scrollToIndex(Math.min(activeIndex + 1, last));
      } else if (
        event.key === "ArrowUp" ||
        event.key === "PageUp" ||
        event.key === "k"
      ) {
        event.preventDefault();
        scrollToIndex(Math.max(activeIndex - 1, 0));
      } else if (event.key === "Home") {
        event.preventDefault();
        scrollToIndex(0);
      } else if (event.key === "End") {
        event.preventDefault();
        scrollToIndex(last);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    activeIndex,
    reduced,
    savedOpen,
    scrollToIndex,
    sourcesId,
    visible.length,
  ]);

  // The swipe hint plays once per browser, ever: it is marked as shown the
  // moment it appears, so leaving mid-animation does not bring it back.
  useEffect(() => {
    if (hintChecked.current || visible.length < 2) return undefined;
    hintChecked.current = true;
    if (hintAlreadyShown()) return undefined;
    const show = window.setTimeout(() => {
      store.dismissHint();
      setHintVisible(true);
    }, 700);
    return () => window.clearTimeout(show);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible.length]);

  useEffect(() => {
    if (!hintVisible) return undefined;
    const hide = () => setHintVisible(false);
    const timer = window.setTimeout(
      hide,
      SWIPE_HINT_CYCLE_MS * SWIPE_HINT_CYCLES + 300,
    );
    // Only real input closes it; programmatic scrolls (restore) must not.
    const events = ["keydown", "pointerdown", "touchstart", "wheel"] as const;
    for (const name of events) {
      window.addEventListener(name, hide, { passive: true });
    }
    return () => {
      window.clearTimeout(timer);
      for (const name of events) window.removeEventListener(name, hide);
    };
  }, [hintVisible]);

  const activeStory = visible[activeIndex] ?? visible.at(-1) ?? null;
  const sourcesStory =
    visible.find((story) => story.id === sourcesId) ??
    (sourcesId === activeStory?.id ? activeStory : null);

  // Load the next page before the reader runs out, so the reel never stops
  // on a button. A failed load waits for the retry button on the end card.
  useEffect(() => {
    if (!hasMore || olderStatus !== "idle") return;
    if (activeIndex < visible.length - AUTOLOAD_AHEAD) return;
    void fetchPage(latestPage.current + 1);
  }, [activeIndex, visible.length, hasMore, olderStatus, fetchPage]);

  function loadOlder() {
    wantMore.current = true;
    void fetchPage(latestPage.current + 1);
  }

  function toggleSave(story: UtrinkiStory) {
    const saved = savedStories.toggle({
      id: story.id,
      title: story.title,
      imageUrl: story.imageUrl,
      categoryLabel: story.categoryLabel,
      updatedAt: story.updatedAt,
    });
    captureReel("reel_save", { story_id: story.id, saved });
    // No toast: the bookmark pops and the chip (the way back) says it.
    setJustSaved(saved ? { id: story.id, at: Date.now() } : null);
  }

  useEffect(() => {
    if (!justSaved) return undefined;
    const timer = window.setTimeout(() => setJustSaved(null), 1800);
    return () => window.clearTimeout(timer);
  }, [justSaved]);

  function openSources(story: UtrinkiStory) {
    setSourcesId(story.id);
    captureReel("reel_sheet_open", {
      story_id: story.id,
      sheet: "kako-porocajo",
    });
  }

  function openSaved(story?: UtrinkiStory) {
    setSavedOpen(true);
    if (story) {
      captureReel("reel_sheet_open", {
        story_id: story.id,
        sheet: "shranjeni",
      });
    }
  }

  if (visible.length === 0) {
    return (
      <Shell>
        <EndCard
          hasMore={hasMore}
          loading={olderStatus === "loading"}
          failed={olderStatus === "error"}
          empty={page.stories.length === 0}
          onOlder={loadOlder}
          onFirst={() => scrollToIndex(0)}
        />
      </Shell>
    );
  }

  return (
    <Shell
      backdrop={
        activeIndex < visible.length ? (activeStory?.imageUrl ?? null) : null
      }
      onPrevious={
        activeIndex > 0 ? () => scrollToIndex(activeIndex - 1) : undefined
      }
      onNext={
        activeIndex < visible.length
          ? () => scrollToIndex(activeIndex + 1)
          : undefined
      }
    >
      <h1 className="sr-only">Utrinki</h1>
      <button
        type="button"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-40 focus:rounded-full focus:bg-[#0084e5] focus:px-3 focus:py-2 focus:text-[14px] focus:font-semibold"
        onClick={() => scrollToIndex(Math.min(activeIndex + 1, visible.length))}
      >
        Naslednji sklop
      </button>
      <div
        ref={scrollerRef}
        className={
          reduced
            ? "h-full overflow-y-auto overscroll-y-contain [scrollbar-width:none]"
            : "h-full snap-y snap-mandatory overflow-y-auto overscroll-y-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        }
        aria-label="Utrinki"
        tabIndex={0}
      >
        <p className="sr-only" aria-live="polite">
          {activeStory
            ? `${activeStory.title}. Sklop ${progress.end ? progress.count : progress.index + 1} od ${progress.count}.`
            : "Konec sklopa."}
        </p>
        {visible.map((story, index) => {
          const near = Math.abs(index - activeIndex) <= 1;
          return (
            <div
              key={story.id}
              data-feed-index={index}
              data-story-id={story.id}
              className="h-full"
            >
              <StoryCard
                story={story}
                saved={savedStories.isSaved(story.id)}
                justSaved={justSaved?.id === story.id}
                near={near}
                onOpenSources={() => openSources(story)}
                onToggleSave={() => toggleSave(story)}
                onShare={() => void shareStory(story)}
                onOpenStory={() =>
                  captureReel("reel_open_story", { story_id: story.id })
                }
                likeButton={
                  <LikeButton
                    storyId={story.id}
                    readerId={readerId}
                    near={near}
                    draft={page.draft}
                  />
                }
              />
            </div>
          );
        })}
        <div data-feed-index={visible.length} className="h-full">
          <EndCard
            hasMore={hasMore}
            loading={olderStatus === "loading"}
            failed={olderStatus === "error"}
            onOlder={loadOlder}
            onFirst={() => scrollToIndex(0)}
          />
        </div>
      </div>
      {hintVisible && <SwipeHint reduced={reduced} />}
      <SourcesSheet
        story={sourcesId === null ? null : sourcesStory}
        onClose={() => setSourcesId(null)}
        onOpenStory={() => {
          if (sourcesStory) {
            captureReel("reel_open_story", { story_id: sourcesStory.id });
          }
        }}
      />
      {/* Polite: screen readers hear the save without a toast. */}
      <p className="sr-only" aria-live="polite">
        {justSaved ? "Shranjeno." : ""}
      </p>
      {savedStories.count > 0 && (
        <button
          type="button"
          onClick={() => openSaved(activeStory ?? undefined)}
          aria-label={`Shranjeno (${savedStories.count})`}
          title="Shranjeno"
          className={cn(
            "motion-safe:animate-in motion-safe:fade-in absolute top-5 left-5 z-20 flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-bold text-white backdrop-blur-md transition-[background-color,box-shadow] duration-300 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none",
            justSaved
              ? "bg-[#0084e5]/90 shadow-[0_0_0_4px_rgba(0,132,229,0.3)]"
              : "bg-black/45 hover:bg-black/60",
          )}
        >
          <Bookmark size={14} fill="currentColor" aria-hidden />
          {justSaved && (
            <span
              key={justSaved.at}
              className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-left-1 whitespace-nowrap"
            >
              Shranjeno ·
            </span>
          )}
          <span
            key={`count-${justSaved?.at ?? 0}`}
            className={cn(
              "tabular-nums",
              justSaved && "motion-safe:animate-in motion-safe:zoom-in-50",
            )}
          >
            {savedStories.count}
          </span>
        </button>
      )}
      <SavedSheet
        open={savedOpen}
        saved={savedStories.saved}
        onClose={() => setSavedOpen(false)}
        onUnsave={(id) => {
          savedStories.unsave(id);
          captureReel("reel_save", { story_id: id, saved: false });
        }}
        onOpen={(id) => captureReel("reel_open_story", { story_id: id })}
      />
    </Shell>
  );
}

/**
 * Fills the space under the site header in the header's own colours. On
 * desktop the reel is a column over a blurred copy of the current photo,
 * with up/down buttons beside it.
 */
function Shell({
  children,
  backdrop = null,
  onPrevious,
  onNext,
}: {
  children: ReactNode;
  /** Photo of the story on screen; desktop only. */
  backdrop?: string | null;
  onPrevious?: () => void;
  onNext?: () => void;
}) {
  return (
    <div className="bg-surface text-surface-text relative min-h-0 flex-1 overflow-hidden [font-family:'Source_Sans_3','Source_Sans_Pro',Inter,system-ui,sans-serif] md:bg-[#111]">
      {backdrop && (
        <img
          key={backdrop}
          src={backdrop}
          alt=""
          aria-hidden
          className="motion-safe:animate-in motion-safe:fade-in pointer-events-none absolute -top-16 -left-16 hidden h-[calc(100%+8rem)] w-[calc(100%+8rem)] max-w-none object-cover blur-[60px] brightness-[0.55] saturate-[1.3] motion-safe:duration-500 md:block"
        />
      )}
      <div className="md:bg-surface relative mx-auto h-full w-full max-w-[430px] md:shadow-[0_0_60px_rgba(0,0,0,0.4)]">
        {children}
      </div>
      {(onPrevious || onNext) && (
        <div className="absolute top-1/2 left-[calc(50%+235px)] hidden -translate-y-1/2 flex-col gap-3 md:flex">
          <ReelArrow label="Prejšnji sklop" onClick={onPrevious}>
            <ChevronUp className="size-6" aria-hidden />
          </ReelArrow>
          <ReelArrow label="Naslednji sklop" onClick={onNext}>
            <ChevronDown className="size-6" aria-hidden />
          </ReelArrow>
        </div>
      )}
    </div>
  );
}

function ReelArrow({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={!onClick}
      className="grid size-12 place-items-center rounded-full bg-white/90 text-[#222] shadow-[0_6px_18px_rgba(0,0,0,0.25)] transition hover:bg-white focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black/40 focus-visible:outline-none disabled:opacity-35"
    >
      {children}
    </button>
  );
}

export type { UtrinkiCategory };
