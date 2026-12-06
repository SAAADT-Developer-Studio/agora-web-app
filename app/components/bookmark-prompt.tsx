import { Bookmark, Check, Share, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  BOOKMARK_KEYS,
  IDLE_AFTER_MS,
  detectPlatform,
  isEligible,
  localDay,
  recordVisit,
  sanitizeDeviceState,
  shouldPrompt,
  type BookmarkDeviceState,
  type BookmarkPlatform,
} from "~/lib/bookmarkPrompt";

/** `?pokazi-zaznamek` shows the card at once, for checking it on previews. */
const PREVIEW_PARAM = "pokazi-zaznamek";
const TICK_MS = 1000;
const PERSIST_EVERY_TICKS = 5;

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function readDevice(): BookmarkDeviceState {
  try {
    const raw = localStorage.getItem(BOOKMARK_KEYS.device);
    return sanitizeDeviceState(raw ? JSON.parse(raw) : null);
  } catch {
    return sanitizeDeviceState(null);
  }
}

function writeDevice(state: BookmarkDeviceState) {
  try {
    localStorage.setItem(BOOKMARK_KEYS.device, JSON.stringify(state));
  } catch {
    // Private mode: the card may come back next visit, which is acceptable.
  }
}

function updateDevice(change: (s: BookmarkDeviceState) => BookmarkDeviceState) {
  writeDevice(change(readDevice()));
}

function readEngagedMs() {
  try {
    const n = Number(sessionStorage.getItem(BOOKMARK_KEYS.session));
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function writeEngagedMs(ms: number) {
  try {
    sessionStorage.setItem(BOOKMARK_KEYS.session, String(ms));
  } catch {
    // Without storage the count restarts on a full reload only.
  }
}

function isInstalledApp() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

const ACTIVITY_EVENTS = [
  "scroll",
  "pointerdown",
  "pointermove",
  "keydown",
  "touchstart",
  "wheel",
] as const;

/**
 * A corner card asking engaged readers to bookmark Vidik (or add it to the
 * home screen on phones). See `~/lib/bookmarkPrompt` for when it appears.
 */
export function BookmarkPrompt() {
  const [view, setView] = useState<"hidden" | "open" | "thanks">("hidden");
  const [platform, setPlatform] = useState<BookmarkPlatform>("desktop");
  const installEvent = useRef<InstallPromptEvent | null>(null);
  const [canInstall, setCanInstall] = useState(false);

  // Chrome on Android offers a real "add to home screen" dialog.
  useEffect(() => {
    const onInstallable = (e: Event) => {
      installEvent.current = e as InstallPromptEvent;
      setCanInstall(true);
    };
    const onInstalled = () =>
      updateDevice((s) => ({ ...s, doneAt: Date.now() }));
    window.addEventListener("beforeinstallprompt", onInstallable);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onInstallable);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  // The engagement clock. Runs once per full page load; the layout survives
  // client navigations, so moving between stories keeps it going.
  useEffect(() => {
    setPlatform(detectPlatform(navigator));

    if (new URLSearchParams(location.search).has(PREVIEW_PARAM)) {
      setView("open");
      return;
    }
    if (isInstalledApp()) return;

    const now = new Date();
    const direct = location.pathname === "/" && document.referrer === "";
    const device = recordVisit(readDevice(), { day: localDay(now), direct });
    writeDevice(device);
    if (!isEligible(device, now.getTime())) return;

    let engagedMs = readEngagedMs();
    let lastActivity = Date.now();
    let ticks = 0;
    const onActivity = () => {
      lastActivity = Date.now();
    };
    const persist = () => writeEngagedMs(engagedMs);

    const stop = () => {
      clearInterval(timer);
      for (const name of ACTIVITY_EVENTS) {
        window.removeEventListener(name, onActivity);
      }
      window.removeEventListener("pagehide", persist);
    };

    const timer = setInterval(() => {
      const active =
        document.visibilityState === "visible" &&
        Date.now() - lastActivity < IDLE_AFTER_MS;
      if (!active) return;

      engagedMs += TICK_MS;
      ticks += 1;
      if (ticks % PERSIST_EVERY_TICKS === 0) persist();

      const latest = readDevice();
      if (!shouldPrompt(latest, engagedMs, new Date())) {
        if (!isEligible(latest, Date.now())) stop();
        return;
      }
      stop();
      persist();
      writeDevice({ ...latest, shownCount: latest.shownCount + 1 });
      setView("open");
      window.posthog?.capture("bookmark_prompt_shown", {
        engaged_seconds: Math.round(engagedMs / 1000),
        show_number: latest.shownCount + 1,
        path: location.pathname,
      });
    }, TICK_MS);

    for (const name of ACTIVITY_EVENTS) {
      window.addEventListener(name, onActivity, { passive: true });
    }
    window.addEventListener("pagehide", persist);
    return stop;
  }, []);

  function finish(method: string) {
    updateDevice((s) => ({ ...s, doneAt: Date.now() }));
    window.posthog?.capture("bookmark_prompt_done", { method, platform });
    setView("thanks");
  }

  function dismiss() {
    updateDevice((s) => ({ ...s, dismissedAt: Date.now() }));
    window.posthog?.capture("bookmark_prompt_dismiss", { platform });
    setView("hidden");
  }

  async function install() {
    const event = installEvent.current;
    if (!event) return;
    installEvent.current = null;
    setCanInstall(false);
    await event.prompt();
    const { outcome } = await event.userChoice;
    if (outcome === "accepted") finish("install");
  }

  // Pressing the bookmark shortcut while the card is up counts as done.
  useEffect(() => {
    if (view !== "open") return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") {
        finish("shortcut");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (view !== "thanks") return;
    const t = setTimeout(() => setView("hidden"), 2500);
    return () => clearTimeout(t);
  }, [view]);

  if (view === "hidden") return null;

  return (
    <aside
      aria-labelledby="bookmark-prompt-title"
      className="bg-surface-light text-surface-light-text border-primary/10 animate-in fade-in slide-in-from-bottom-4 fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 rounded-2xl border p-4 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.35)] duration-500 motion-reduce:animate-none sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[360px]"
    >
      {view === "thanks" ? (
        <p
          role="status"
          className="flex items-center gap-2.5 text-[15px] font-semibold"
        >
          <Check className="text-vidikgreen size-5" />
          Hvala! Se beremo jutri.
        </p>
      ) : (
        <>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Zapri"
            className="text-primary/50 hover:text-primary hover:bg-primary/5 absolute top-2.5 right-2.5 cursor-pointer rounded-full p-1.5 transition-colors"
          >
            <X className="size-4" />
          </button>
          <div className="flex gap-3 pr-6">
            <span className="bg-electricblue/10 text-electricblue flex size-10 shrink-0 items-center justify-center rounded-xl">
              <Bookmark className="size-5" />
            </span>
            <div>
              <h2
                id="bookmark-prompt-title"
                className="text-[15px] leading-5 font-bold"
              >
                {platform === "ios" || platform === "android"
                  ? "Imejte Vidik na začetnem zaslonu"
                  : "Shranite Vidik med zaznamke"}
              </h2>
              <p className="text-primary/70 mt-1 text-sm leading-5">
                <Instructions platform={platform} canInstall={canInstall} />
              </p>
            </div>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={dismiss}
              className="text-primary/70 hover:bg-primary/5 cursor-pointer rounded-md px-3 py-1.5 text-sm font-semibold transition-colors"
            >
              Ne zdaj
            </button>
            {platform === "android" && canInstall ? (
              <button
                type="button"
                onClick={install}
                className="bg-primary text-primary-text cursor-pointer rounded-md px-3.5 py-1.5 text-sm font-semibold transition-opacity hover:opacity-90"
              >
                Dodaj
              </button>
            ) : (
              <button
                type="button"
                onClick={() => finish("confirmed")}
                className="bg-primary text-primary-text cursor-pointer rounded-md px-3.5 py-1.5 text-sm font-semibold transition-opacity hover:opacity-90"
              >
                Opravljeno
              </button>
            )}
          </div>
        </>
      )}
    </aside>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="border-primary/20 bg-surface text-primary mx-0.5 inline-flex min-w-6 items-center justify-center rounded border border-b-2 px-1.5 font-sans text-xs font-semibold">
      {children}
    </kbd>
  );
}

function Instructions({
  platform,
  canInstall,
}: {
  platform: BookmarkPlatform;
  canInstall: boolean;
}) {
  switch (platform) {
    case "ios":
      return (
        <>
          Tapnite{" "}
          <Share
            aria-label="Deli"
            className="text-electricblue inline size-4 -translate-y-px"
          />{" "}
          in nato »Dodaj na začetni zaslon«. Novice iz vseh vidikov boste imeli
          en dotik stran.
        </>
      );
    case "android":
      return canInstall ? (
        <>Novice iz vseh vidikov boste odprli z enim dotikom.</>
      ) : (
        <>
          Odprite meni <strong className="text-primary">⋮</strong> in tapnite ☆
          ali »Dodaj na začetni zaslon«.
        </>
      );
    default:
      return (
        <>
          Pritisnite <Kbd>{platform === "mac" ? "⌘" : "Ctrl"}</Kbd>
          <Kbd>D</Kbd> in novice iz vseh vidikov boste imeli en klik stran.
        </>
      );
  }
}
