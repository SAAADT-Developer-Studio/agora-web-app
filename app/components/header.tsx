import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router";
import { Bookmark, Menu } from "lucide-react";
import { formatSlovenianWeekdayDate } from "~/lib/date";
import { useClientNow } from "~/components/render-clock";
import { config } from "~/config";
import { cn } from "~/lib/utils";
import { LoadingBar } from "~/components/loading-bar";
import { SideMenu, Wordmark, sentenceCase } from "~/components/side-menu";
import { ThemeSwitch } from "~/components/theme-switch";
import { HeaderSearch, SEARCH_PATH } from "~/components/header-search";
import { useSavedStories } from "~/hooks/use-saved-stories";
import { useElectionPromoted } from "~/components/volitve/home-banner";

/** Temporary nav entry for the 2026 local elections, after "Aktualno". */
const ELECTION_NAV = {
  name: "Volitve 2026",
  path: "/lokalne-volitve-2026",
} as const;

const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

function HeaderDate() {
  const now = new Date(useClientNow());
  return (
    <span
      className="text-surface-text/60 hidden text-[13px] tabular-nums md:block"
      // Hydration paints the server render date; the browser date replaces
      // it after mount.
      suppressHydrationWarning
    >
      {sentenceCase(formatSlovenianWeekdayDate(now))}
    </span>
  );
}

/**
 * Category row. On narrow screens it scrolls sideways instead of hiding, and
 * keeps the active category in view. The active category is underlined with
 * the left/center/right bar.
 */
function CategoryNav() {
  const promoted = useElectionPromoted();
  const navItems = promoted
    ? [config.navigation[0], ELECTION_NAV, ...config.navigation.slice(1)]
    : config.navigation;
  const ref = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();

  useIsomorphicLayoutEffect(() => {
    const scroller = ref.current;
    const active = scroller?.querySelector<HTMLElement>(
      '[aria-current="page"]',
    );
    if (!scroller || !active) return;
    if (scroller.scrollWidth <= scroller.clientWidth) return;
    scroller.scrollLeft =
      active.offsetLeft - scroller.clientWidth / 2 + active.offsetWidth / 2;
  }, [pathname]);

  return (
    <nav aria-label="Rubrike" className="border-primary/10 h-11 border-t">
      <div
        ref={ref}
        className="flex h-full overflow-x-auto [mask-image:linear-gradient(to_right,transparent,black_16px,black_calc(100%-24px),transparent)] px-2 [scrollbar-width:none] md:justify-center md:[mask-image:none] [&::-webkit-scrollbar]:hidden"
      >
        {navItems.map((item) => (
          <NavLink
            to={item.path}
            key={item.path}
            prefetch="intent"
            end
            className={({ isActive, isPending }) =>
              cn(
                "relative flex shrink-0 items-center px-3 text-[15px] text-nowrap transition-colors",
                "after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:transition-opacity",
                "after:bg-[linear-gradient(to_right,var(--color-leftred)_0_33.3%,var(--color-primary)_33.3%_66.6%,var(--color-electricblue)_66.6%)]",
                isActive
                  ? "font-semibold after:opacity-100"
                  : "text-surface-text/70 hover:text-surface-text after:opacity-0",
                isPending && "animate-pulse",
              )
            }
          >
            {sentenceCase(item.name)}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

/** Bookmark to `/shranjeno`; the badge counts stories saved on this device. */
function SavedLink() {
  const { count } = useSavedStories();
  const label = count > 0 ? `Shranjeno (${count})` : "Shranjeno";
  return (
    <NavLink
      to="/shranjeno"
      aria-label={label}
      title="Shranjeno"
      className={({ isActive }) =>
        cn(
          "relative grid size-9 shrink-0 place-items-center rounded-full transition-colors hover:bg-current/10 focus-visible:ring-2 focus-visible:ring-current/50 focus-visible:outline-none",
          isActive && "text-[#0074cc] dark:text-[#4aa8ff]",
        )
      }
    >
      {({ isActive }) => (
        <>
          <Bookmark
            className="size-5"
            fill={isActive ? "currentColor" : "none"}
            aria-hidden
          />
          {count > 0 && (
            <span
              aria-hidden
              className="ring-surface absolute top-0.5 right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-[#0084e5] px-1 text-[10px] leading-none font-bold text-white tabular-nums ring-2"
            >
              {count > 99 ? "99+" : count}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}

/** `categories={false}` drops the category row, e.g. on the full-height reel. */
export function Header({ categories = true }: { categories?: boolean } = {}) {
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const { pathname } = useLocation();
  const searchExpanded = searchOpen || pathname === SEARCH_PATH;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <header className="bg-surface text-surface-text border-primary/10 sticky top-0 z-30 border-b">
        <LoadingBar />
        <div className="mx-auto flex h-14 max-w-[1200px] items-center gap-3 px-4 md:px-6">
          <button
            type="button"
            aria-label="Odpri meni"
            aria-expanded={open}
            aria-controls="site-menu"
            onClick={() => setOpen(true)}
            className="-ml-1.5 grid size-9 shrink-0 place-items-center rounded-full transition-colors hover:bg-current/10 focus-visible:ring-2 focus-visible:ring-current/50 focus-visible:outline-none"
          >
            <Menu className="size-[22px]" aria-hidden />
          </button>
          <div
            className={cn(
              "shrink-0 overflow-hidden transition-[max-width,opacity,visibility] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
              searchExpanded
                ? "invisible max-w-0 opacity-0 sm:visible sm:max-w-[8rem] sm:opacity-100"
                : "max-w-[8rem] opacity-100",
            )}
          >
            <Wordmark />
          </div>
          <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-3">
            {!searchExpanded && <HeaderDate />}
            <HeaderSearch open={searchOpen} onOpenChange={setSearchOpen} />
            <SavedLink />
            <ThemeSwitch className="-mr-1.5" />
          </div>
        </div>
        {categories && <CategoryNav />}
      </header>
      <SideMenu open={open} onClose={() => setOpen(false)} />
    </>
  );
}
