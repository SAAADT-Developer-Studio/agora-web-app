import { useSearchParams } from "react-router";
import type { StoryArticle } from "~/components/story-page";
import { cn } from "~/lib/utils";
import { biasKeyToColor } from "~/utils/biasKeyToColor";
import { type BiasSide } from "~/utils/biasSide";
import type { StoryBullet } from "~/utils/storySummary";

export const BIG_STORY_THRESHOLD = 10;

export const STORY_VARIANTS = [
  { id: "a", label: "Po straneh" },
  { id: "b", label: "Po medijih" },
  { id: "c", label: "Po dnevih" },
] as const;

export type StoryVariantId = (typeof STORY_VARIANTS)[number]["id"];

export type SideFilter = "all" | BiasSide;

export const SIDE_FILTER_OPTIONS: {
  key: SideFilter;
  label: string;
  dot: string | null;
}[] = [
  { key: "all", label: "Vsi", dot: null },
  { key: "left", label: "Leva", dot: "left" },
  { key: "center", label: "Center", dot: "center" },
  { key: "right", label: "Desna", dot: "right" },
];

export type CoverageVariantProps = {
  articles: StoryArticle[];
  totalArticleCount: number;
  storyCategory: string | null;
  bullets: StoryBullet[];
  mentionCounts: Map<number, number>;
  oldestDate: Date;
  newestDate: Date;
  revealRequest: { articleId: number | null; seq: number };
  onExpand?: () => void;
};

export function useStoryVariant(): StoryVariantId {
  const [params] = useSearchParams();
  const v = params.get("v");
  return STORY_VARIANTS.some((item) => item.id === v)
    ? (v as StoryVariantId)
    : "a";
}

/** Floating design switcher at the bottom: compare all three coverage layouts in place. */
export function StoryVariantSwitcher() {
  const current = useStoryVariant();
  const [params, setParams] = useSearchParams();

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-3 md:bottom-6">
      <div
        role="radiogroup"
        aria-label="Različica prikaza člankov"
        className="bg-primary text-primary-text pointer-events-auto flex items-center gap-1 rounded-full p-1 shadow-[0_8px_30px_-6px_rgb(0_0_0/0.45)]"
      >
        {STORY_VARIANTS.map((variant, index) => {
          const active = variant.id === current;
          return (
            <button
              key={variant.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                const next = new URLSearchParams(params);
                next.set("v", variant.id);
                setParams(next, { replace: true, preventScrollReset: true });
              }}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors duration-200 sm:gap-2 sm:px-3.5 sm:text-sm",
                active
                  ? "bg-primary-text text-primary"
                  : "text-primary-text/70 hover:text-primary-text",
              )}
            >
              <span
                className={cn(
                  "text-[11px] tabular-nums",
                  active ? "opacity-50" : "opacity-60",
                )}
              >
                {String.fromCharCode(65 + index)}
              </span>
              {variant.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function BiasDot({
  biasRating,
  className,
}: {
  biasRating: string | null | undefined;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        biasRating ? biasKeyToColor(biasRating) : "bg-primary/25",
        className,
      )}
    />
  );
}

/** Quiet, borderless inline bias filter shared across variants. */
export function QuietBiasFilter({
  value,
  onChange,
  counts,
}: {
  value: SideFilter;
  onChange: (next: SideFilter) => void;
  counts: Map<SideFilter, number>;
}) {
  return (
    <div
      role="tablist"
      aria-label="Filtriraj po politični usmeritvi"
      className="flex flex-wrap items-center gap-1"
    >
      {SIDE_FILTER_OPTIONS.map(({ key, label, dot }) => {
        const count = counts.get(key) ?? 0;
        const active = value === key;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={count === 0}
            onClick={() => onChange(key)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-35",
              active
                ? "bg-primary text-primary-text"
                : "text-primary/65 hover:bg-primary/[0.06] hover:text-primary",
            )}
          >
            {dot && <BiasDot biasRating={dot} />}
            <span>{label}</span>
            <span
              className={cn(
                "tabular-nums",
                active ? "opacity-70" : "opacity-45",
              )}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function CoverageCapNotice({
  shown,
  total,
}: {
  shown: number;
  total: number;
}) {
  if (total <= shown) return null;
  return (
    <p className="text-primary/50 mt-6 text-xs">
      Prikazanih je zadnjih {shown} od {total} člankov v tej zgodbi.
    </p>
  );
}
