import { useEffect, useRef, useState } from "react";
import { cn } from "~/lib/utils";

export const STORY_LAYOUTS = [
  { key: "a", name: "Razvoj", hint: "Kako se je zgodba razvijala" },
  { key: "b", name: "Mediji", hint: "Kdo je poročal in kako" },
  { key: "c", name: "Izbor", hint: "Kaj je vredno odpreti" },
] as const;

export type StoryLayout = (typeof STORY_LAYOUTS)[number]["key"];

export const LAYOUT_PARAM = "postavitev";

export function parseStoryLayout(value: string | null | undefined): StoryLayout {
  return STORY_LAYOUTS.find((l) => l.key === value)?.key ?? "a";
}

/**
 * Floating A/B/C switch for the layout experiment, bottom centre. On phones
 * it stays away from the headline and summary: it appears once the coverage
 * (the part the layouts change) reaches the screen, slides away while the
 * reader scrolls down and comes back on any scroll up.
 */
export function LayoutSwitcher({
  value,
  onChange,
  sectionId,
}: {
  value: StoryLayout;
  onChange: (layout: StoryLayout) => void;
  /** The section the layouts change. */
  sectionId: string;
}) {
  const [hidden, setHidden] = useState(false);
  const [reached, setReached] = useState(false);
  const lastY = useRef(0);

  useEffect(() => {
    const section = document.getElementById(sectionId);
    if (!section) return undefined;
    const observer = new IntersectionObserver(([entry]) =>
      setReached(entry.isIntersecting || entry.boundingClientRect.top < 0),
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, [sectionId]);

  useEffect(() => {
    lastY.current = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const delta = y - lastY.current;
      if (Math.abs(delta) < 8) return;
      const nearBottom =
        window.innerHeight + y >= document.documentElement.scrollHeight - 80;
      setHidden(delta > 0 && y > 200 && !nearBottom);
      lastY.current = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div
      className={cn(
        "pointer-events-none fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 flex justify-center px-4",
        "transition-[translate,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]",
        (hidden || !reached) &&
          "max-md:translate-y-[calc(100%+1rem)] max-md:opacity-0 max-md:[&>*]:pointer-events-none",
      )}
    >
      <div
        role="radiogroup"
        aria-label="Postavitev strani"
        className="bg-surface-light/95 text-primary pointer-events-auto flex items-center gap-0.5 rounded-full p-1 shadow-[0_8px_24px_-8px_rgb(0_0_0/0.3)] ring-1 ring-black/8 backdrop-blur-md dark:ring-white/12"
      >
        {STORY_LAYOUTS.map((layout) => {
          const active = layout.key === value;
          return (
            <button
              key={layout.key}
              type="button"
              role="radio"
              aria-checked={active}
              title={layout.hint}
              onClick={() => onChange(layout.key)}
              className={cn(
                "flex items-center gap-1.5 rounded-full py-1.5 pr-3.5 pl-1.5 text-sm font-semibold transition-colors",
                "focus-visible:ring-electricblue/70 focus-visible:ring-2 focus-visible:outline-none",
                active
                  ? "bg-primary text-primary-text"
                  : "text-primary/70 hover:text-primary hover:bg-primary/[0.06]",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "grid size-5 place-items-center rounded-full text-[11px] font-bold uppercase",
                  active ? "bg-primary-text/15" : "bg-primary/[0.08]",
                )}
              >
                {layout.key}
              </span>
              {layout.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
