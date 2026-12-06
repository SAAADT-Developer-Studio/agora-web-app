import { Check, Lock, Plus, Share, Star } from "lucide-react";
import { cn } from "~/lib/utils";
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

/** Gap between the bottom of the sticky header and the card. */
const HEADER_GAP_PX = 12;

/**
 * A card asking engaged readers to bookmark Vidik. See `~/lib/bookmarkPrompt`
 * for when it appears.
 *
 * Desktop points at the browser's star. Phones only get it when Chrome on
 * Android offers its one-tap install dialog: the iOS route (⋯ → Deli →
 * scroll → Dodaj na začetni zaslon) is too many steps to talk someone
 * through in a card, and a bottom card on a phone covers what they read.
 */
export function BookmarkPrompt() {
  const [view, setView] = useState<"hidden" | "open" | "thanks">("hidden");
  const [platform, setPlatform] = useState<BookmarkPlatform>("star");
  const installEvent = useRef<InstallPromptEvent | null>(null);
  const [top, setTop] = useState(68);

  // Chrome on Android offers a real "add to home screen" dialog.
  useEffect(() => {
    const onInstallable = (e: Event) => {
      installEvent.current = e as InstallPromptEvent;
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
    const detected = detectPlatform(navigator);
    setPlatform(detected);

    if (new URLSearchParams(location.search).has(PREVIEW_PARAM)) {
      setView("open");
      return;
    }
    if (isInstalledApp() || detected === "ios") return;
    /** Android waits until Chrome hands over its install dialog. */
    const canShow = () =>
      detected !== "android" || installEvent.current !== null;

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
      if (!canShow()) return;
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

  // The header has a category row under the logo row, so its height varies.
  // Anchor the card to its real bottom edge.
  useEffect(() => {
    if (view === "hidden") return;
    const place = () => {
      const header = document.querySelector("header");
      if (header) setTop(header.getBoundingClientRect().bottom + HEADER_GAP_PX);
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [view]);

  if (view === "hidden") return null;

  const mobile = platform === "ios" || platform === "android";

  return (
    <aside
      aria-labelledby="bookmark-prompt-title"
      className={cn(
        // Light: a white sheet lifted by shadow. Dark: shadows vanish on
        // the gray page, so a hairline edge does the lifting instead.
        "bg-surface-light dark:bg-surface text-surface-text animate-in fade-in fixed z-20 rounded-2xl shadow-[0_12px_32px_-8px_rgba(0,0,0,0.22)] duration-500 ease-out motion-reduce:animate-none dark:shadow-[0_16px_40px_-12px_rgba(0,0,0,0.6)] dark:ring-1 dark:ring-white/12",
        mobile
          ? "slide-in-from-bottom-4 inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] p-4"
          : "slide-in-from-top-2 right-5 w-[360px] p-5",
      )}
      style={mobile ? undefined : { top }}
    >
      {/* Desktop: a notch pointing up at the browser's toolbar. */}
      {!mobile && (
        <span
          aria-hidden
          className="bg-surface-light dark:bg-surface absolute -top-[6px] right-9 size-3 rotate-45 rounded-tl-[3px] dark:border-t dark:border-l dark:border-white/12"
        />
      )}

      {view === "thanks" ? (
        <p
          role="status"
          className="flex items-center gap-2.5 text-base font-semibold"
        >
          <Check className="text-vidikgreen size-5" />
          Hvala! Se beremo jutri.
        </p>
      ) : (
        <>
          {mobile ? (
            <div className="flex items-center gap-3.5">
              <AppIcon />
              <div className="min-w-0">
                <h2
                  id="bookmark-prompt-title"
                  className="text-[17px] leading-6 font-bold"
                >
                  Dodajte Vidik na začetni zaslon
                </h2>
                <p className="text-primary/75 mt-0.5 text-[15px] leading-[22px]">
                  Odprete ga z enim dotikom, kot aplikacijo.
                </p>
              </div>
            </div>
          ) : (
            <>
              <AddressBarPicture platform={platform} />
              <h2
                id="bookmark-prompt-title"
                className="mt-4 text-[17px] leading-6 font-bold"
              >
                Shranite Vidik med zaznamke
              </h2>
              <p className="text-primary/75 mt-1 text-[15px] leading-[22px]">
                <Instructions
                  platform={platform === "safari" ? "safari" : "star"}
                />
              </p>
            </>
          )}
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={dismiss}
              className="text-primary/70 hover:bg-primary/5 focus-visible:outline-electricblue h-11 flex-1 cursor-pointer rounded-xl text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              Ne zdaj
            </button>
            {mobile ? (
              <button
                type="button"
                onClick={install}
                className="bg-electricblue focus-visible:outline-electricblue h-11 flex-[1.4] cursor-pointer rounded-xl text-[15px] font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                Dodaj
              </button>
            ) : (
              <button
                type="button"
                onClick={() => finish("confirmed")}
                className="bg-electricblue focus-visible:outline-electricblue h-11 flex-[1.4] cursor-pointer rounded-xl text-[15px] font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                Shranjeno
              </button>
            )}
          </div>
        </>
      )}
    </aside>
  );
}

/** A browser address bar with the button to press lit up. */
function AddressBarPicture({ platform }: { platform: BookmarkPlatform }) {
  const target = (
    <span className="relative grid size-8 shrink-0 place-items-center">
      <span className="bg-electricblue/25 absolute inset-0 animate-ping rounded-full [animation-iteration-count:4] motion-reduce:animate-none" />
      <span className="bg-electricblue relative grid size-8 place-items-center rounded-full text-white shadow-md">
        {platform === "safari" ? (
          <Share className="size-4" strokeWidth={2.5} />
        ) : (
          <Star className="size-4" strokeWidth={2.5} />
        )}
      </span>
    </span>
  );

  return (
    <div
      aria-hidden
      className="bg-primary/[0.04] border-primary/10 flex items-center gap-2 rounded-xl border p-2"
    >
      <div className="bg-surface border-primary/10 flex h-8 flex-1 items-center gap-1.5 rounded-full border px-3 text-[13px]">
        <Lock className="text-primary/40 size-3" />
        <span className="text-primary/80 font-medium">vidik.si</span>
      </div>
      {target}
    </div>
  );
}

/** The Vidik icon as it will sit on the phone's home screen. */
function AppIcon() {
  return (
    <span aria-hidden className="relative shrink-0">
      <img
        src="/apple-touch-icon.png"
        alt=""
        width={52}
        height={52}
        className="size-[52px] rounded-[14px] shadow-[0_4px_12px_-4px_rgba(0,0,0,0.35)]"
      />
      <span className="bg-electricblue ring-surface-light dark:ring-surface absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full text-white ring-2">
        <Plus className="size-3" strokeWidth={3} />
      </span>
    </span>
  );
}

function Instructions({
  platform,
}: {
  platform: Exclude<BookmarkPlatform, "ios" | "android">;
}) {
  const strong = "text-primary font-semibold";
  switch (platform) {
    case "safari":
      return (
        <>
          Zgoraj desno kliknite <span className={strong}>Deli</span>{" "}
          <Share className="text-electricblue inline size-4 -translate-y-0.5" />{" "}
          in izberite <span className={strong}>»Dodaj zaznamek«</span>.
        </>
      );
    case "star":
      return (
        <>
          Kliknite <span className={strong}>zvezdico</span>{" "}
          <Star className="text-electricblue inline size-4 -translate-y-0.5" />{" "}
          na desnem koncu naslovne vrstice, čisto na vrhu okna.
        </>
      );
  }
}
