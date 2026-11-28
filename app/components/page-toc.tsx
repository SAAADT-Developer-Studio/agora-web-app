import { useEffect, useState } from "react";
import { cn } from "~/lib/utils";

export type TocItem = { id: string; label: string };

/** The section whose top has crossed 35 % of the viewport. */
function useActiveSection(items: readonly TocItem[]) {
  const [active, setActive] = useState(items[0]?.id ?? "");
  useEffect(() => {
    const onScroll = () => {
      const line = window.innerHeight * 0.35;
      let current = items[0]?.id ?? "";
      for (const s of items) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= line) current = s.id;
      }
      setActive(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [items]);
  return active;
}

/** Sticky "on this page" menu for long reading pages; desktop only. */
export function PageToc({ items }: { items: readonly TocItem[] }) {
  const active = useActiveSection(items);
  return (
    <nav aria-label="Na tej strani" className="hidden lg:block">
      <ol className="sticky top-32 space-y-0.5 text-sm">
        {items.map((s) => (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              aria-current={active === s.id ? "location" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-md py-1.5 font-medium transition-colors duration-200",
                active === s.id
                  ? "text-primary"
                  : "text-primary/50 hover:text-primary/80",
              )}
            >
              <span
                className={cn(
                  "h-px transition-[width,background-color] duration-300",
                  active === s.id ? "bg-primary w-6" : "bg-primary/30 w-3",
                )}
              />
              {s.label}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
