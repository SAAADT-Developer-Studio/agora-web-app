import { useEffect, useMemo, useRef } from "react";
import { useLocalStorage } from "~/hooks/use-local-storage";
import {
  UTRINKI_KEYS,
  UTRINKI_SAVED_LIMITS,
  pruneMap,
  rememberSeen,
  sanitizeHidden,
  sanitizeHint,
  sanitizeSaved,
  sanitizeSeen,
  toggleSaved,
  type HiddenMap,
  type SavedMap,
  type SeenMap,
} from "~/lib/utrinki/store";

const EMPTY_SEEN: SeenMap = {};
const EMPTY_HIDDEN: HiddenMap = {};
const EMPTY_SAVED: SavedMap = {};

export function useUtrinkiStore() {
  const [seenRaw, setSeenRaw] = useLocalStorage<unknown>(
    UTRINKI_KEYS.seen,
    EMPTY_SEEN,
  );
  const [hiddenRaw] = useLocalStorage<unknown>(
    UTRINKI_KEYS.hidden,
    EMPTY_HIDDEN,
  );
  const [savedRaw, setSavedRaw] = useLocalStorage<unknown>(
    UTRINKI_KEYS.saved,
    EMPTY_SAVED,
  );
  const [hintRaw, setHintRaw] = useLocalStorage<unknown>(
    UTRINKI_KEYS.hint,
    null,
  );

  const seen = useMemo(() => sanitizeSeen(seenRaw), [seenRaw]);
  const hidden = useMemo(() => sanitizeHidden(hiddenRaw), [hiddenRaw]);
  const saved = useMemo(() => sanitizeSaved(savedRaw), [savedRaw]);
  const hintDismissed = useMemo(
    () => sanitizeHint(hintRaw) !== null,
    [hintRaw],
  );

  const seenRef = useRef(seen);
  const savedRef = useRef(saved);
  seenRef.current = seen;
  savedRef.current = saved;
  // Parsed once, then updated in place. remember() used to re-read storage
  // on every card.
  const seenMemory = useRef<SeenMap | null>(null);

  function storedSeen() {
    if (seenMemory.current) return seenMemory.current;
    try {
      seenMemory.current = sanitizeSeen(
        JSON.parse(localStorage.getItem(UTRINKI_KEYS.seen) ?? "null"),
      );
    } catch {
      seenMemory.current = {};
    }
    return seenMemory.current;
  }

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== UTRINKI_KEYS.seen) return;
      let next: SeenMap = {};
      try {
        const raw =
          event.key === UTRINKI_KEYS.seen
            ? event.newValue
            : localStorage.getItem(UTRINKI_KEYS.seen);
        next = sanitizeSeen(JSON.parse(raw ?? "null"));
      } catch {
        next = {};
      }
      // Another tab may have pruned keys. Drop the cache or those keys
      // come back the next time this tab marks a card.
      seenMemory.current = next;
      seenRef.current = next;
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const pruned = useRef(false);
  useEffect(() => {
    if (pruned.current) return;
    pruned.current = true;
    const now = Date.now();
    // `seen` is the server snapshot until mount. Prune the stored map, or
    // the first effect replaces every earlier visit with an empty one.
    const nextSeen = pruneMap(
      sanitizeSeen(seenRaw),
      (entry) => entry.seenAt,
      now,
    );
    // Saved stories never expire; only the oldest drop past the cap.
    const nextSaved = pruneMap(
      saved,
      (entry) => entry.savedAt,
      now,
      UTRINKI_SAVED_LIMITS,
    );
    if (JSON.stringify(nextSeen) !== JSON.stringify(seenRaw))
      setSeenRaw(nextSeen);
    if (JSON.stringify(nextSaved) !== JSON.stringify(savedRaw))
      setSavedRaw(nextSaved);
  }, [saved, savedRaw, seen, seenRaw, setSavedRaw, setSeenRaw]);

  return {
    seen,
    hidden,
    saved,
    hintDismissed,
    remember(id: number, updatedAt: string) {
      // The ref can still be the empty pre-mount snapshot. Merge it with
      // what is already stored so one new card does not erase the rest.
      const stored = storedSeen();
      // Keys missing from storage were removed (this tab or another). Do not
      // copy them back out of the ref.
      const base: SeenMap = { ...stored };
      for (const [key, entry] of Object.entries(seenRef.current)) {
        const kept = stored[key];
        if (!kept) continue;
        if (entry.seenAt >= kept.seenAt) base[key] = entry;
      }
      const existing = base[String(id)];
      if (existing?.updatedAt === updatedAt) {
        seenRef.current = base;
        seenMemory.current = base;
        return;
      }
      const next = rememberSeen(base, id, updatedAt, Date.now());
      seenRef.current = next;
      seenMemory.current = next;
      setSeenRaw(next);
    },
    toggleSave(story: {
      id: number;
      title: string;
      imageUrl: string | null;
      categoryLabel: string;
      updatedAt: string;
    }) {
      const next = toggleSaved(savedRef.current, story, Date.now());
      savedRef.current = next;
      setSavedRaw(next);
      return Boolean(next[String(story.id)]);
    },
    dismissHint() {
      setHintRaw({ dismissedAt: Date.now() });
    },
  };
}
