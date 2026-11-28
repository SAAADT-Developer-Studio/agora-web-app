import { useMemo } from "react";
import { toast } from "sonner";
import { useLocalStorage } from "~/hooks/use-local-storage";
import {
  UTRINKI_KEYS,
  sanitizeSaved,
  toggleSaved,
  type SavedEntry,
  type SavedMap,
} from "~/lib/utrinki/store";

const EMPTY_SAVED: SavedMap = {};

export type SaveableStory = Parameters<typeof toggleSaved>[1];

/** Saved stories, newest save first. */
export function savedInOrder(saved: SavedMap) {
  return Object.entries(saved)
    .map(([id, entry]) => ({ id: Number(id), ...entry }))
    .sort((a, b) => b.savedAt - a.savedAt);
}

/** Read storage, not the render snapshot: another tab may have changed it. */
function readCurrent(fallback: SavedMap) {
  try {
    const stored = localStorage.getItem(UTRINKI_KEYS.saved);
    return stored ? sanitizeSaved(JSON.parse(stored)) : {};
  } catch {
    return fallback;
  }
}

/**
 * Stories saved on this device. Utrinki and `/zgodba/` pages share one list
 * (story ids are the same namespace), stored under the original Utrinki key
 * so earlier saves carry over.
 */
export function useSavedStories() {
  const [raw, setRaw] = useLocalStorage<unknown>(
    UTRINKI_KEYS.saved,
    EMPTY_SAVED,
  );
  const saved = useMemo(() => sanitizeSaved(raw), [raw]);
  const ordered = useMemo(() => savedInOrder(saved), [saved]);

  function restore(id: number, entry: SavedEntry) {
    setRaw({ ...readCurrent(saved), [String(id)]: entry });
  }

  return {
    saved,
    ordered,
    count: ordered.length,
    isSaved: (id: number) => Boolean(saved[String(id)]),
    /** Returns whether the story is saved afterwards. */
    toggle(story: SaveableStory) {
      const next = toggleSaved(readCurrent(saved), story, Date.now());
      setRaw(next);
      return Boolean(next[String(story.id)]);
    },
    /** Removes a saved story and offers to put it back where it was. */
    unsave(id: number) {
      const current = readCurrent(saved);
      const entry = current[String(id)];
      if (!entry) return;
      const next = { ...current };
      delete next[String(id)];
      setRaw(next);
      toast("Odstranjeno iz shranjenih.", {
        action: { label: "Razveljavi", onClick: () => restore(id, entry) },
      });
    },
  };
}
