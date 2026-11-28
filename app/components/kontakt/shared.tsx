import type { ReactNode } from "react";
import { useSearchParams } from "react-router";
import { cn } from "~/lib/utils";

export const VERSIONS = [
  { key: "a", label: "Kartica" },
  { key: "b", label: "Pismo" },
  { key: "c", label: "Vodnik" },
] as const;

export type VersionKey = (typeof VERSIONS)[number]["key"];

export function parseVersion(value: string | null): VersionKey {
  return VERSIONS.find((v) => v.key === value)?.key ?? "a";
}

/** The info-page title block shared by /metodologija and /politika-zasebnosti. */
export function PageTitle({ children }: { children?: ReactNode }) {
  return (
    <header className="max-w-3xl">
      <h1 className="text-primary text-[2.1rem] leading-[1.05] font-bold tracking-tight text-balance md:text-6xl">
        Kontakt
      </h1>
      {children && (
        <p className="text-primary/75 mt-5 max-w-2xl text-lg leading-snug md:text-xl">
          {children}
        </p>
      )}
    </header>
  );
}

/**
 * Floating picker between the three design candidates. Temporary: remove it
 * and the losing versions once one is chosen.
 */
export function VersionSwitch({ current }: { current: VersionKey }) {
  const [, setSearchParams] = useSearchParams();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4 md:bottom-6">
      <div
        role="radiogroup"
        aria-label="Različica strani"
        className="bg-vidikblack/92 pointer-events-auto flex items-center gap-1 rounded-full p-1 text-sm text-white shadow-[0_8px_30px_-6px_rgb(0_0_0/0.45)] ring-1 ring-white/10 backdrop-blur"
      >
        <span className="pr-1 pl-3 text-xs font-semibold text-white/55">
          Različica
        </span>
        {VERSIONS.map((v) => (
          <button
            key={v.key}
            type="button"
            role="radio"
            aria-checked={current === v.key}
            onClick={() => {
              setSearchParams(
                (prev) => {
                  const next = new URLSearchParams(prev);
                  next.set("v", v.key);
                  return next;
                },
                { replace: true, preventScrollReset: true },
              );
              window.scrollTo({ top: 0 });
            }}
            className={cn(
              "flex items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold transition-colors",
              current === v.key
                ? "bg-white text-black"
                : "text-white/80 hover:bg-white/10 hover:text-white",
            )}
          >
            <span
              className={cn(
                "text-xs uppercase tabular-nums",
                current === v.key ? "text-black/45" : "text-white/45",
              )}
            >
              {v.key}
            </span>
            <span className="hidden sm:inline">{v.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
