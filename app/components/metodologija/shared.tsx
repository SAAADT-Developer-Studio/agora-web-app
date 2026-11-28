import { useMemo, useState, type ReactNode } from "react";
import { Link, href, useSearchParams } from "react-router";
import { ArrowUpRight, RotateCcw } from "lucide-react";
import { BiasBar } from "~/components/story-meta";
import {
  BIAS_FILL,
  BIAS_ORDER,
  OutletLogo,
  outletHref,
} from "~/components/mediji/shared";
import type { BiasRating } from "~/enums/biasRatingKey";
import { MIN_VOTES_FOR_VERDICT } from "~/lib/services/mediaLandscape";
import { cn } from "~/lib/utils";
import { biasKeyToLabel } from "~/utils/biasKeyToLabel";
import { BLINDSPOT_MIN_PERCENT, BLINDSPOT_MIN_RATED } from "~/utils/blindspots";
import { SCALE, STUDIES } from "./content";
import {
  RATING_POSITION,
  blindspotSideOf,
  distributionOf,
  readerPosition,
  type ExampleStory,
  type MethodOutlet,
} from "./data";

export const VARIANTS = [
  { id: "a", label: "Vodnik" },
  { id: "b", label: "Atlas" },
  { id: "c", label: "Vprašanja" },
] as const;
export type VariantId = (typeof VARIANTS)[number]["id"];

export function useVariant(): VariantId {
  const [params] = useSearchParams();
  const v = params.get("v");
  return VARIANTS.some((x) => x.id === v) ? (v as VariantId) : "a";
}

/** Floating design switcher: compare the three page concepts in place. */
export function VariantSwitcher() {
  const current = useVariant();
  const [params, setParams] = useSearchParams();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4 md:bottom-6">
      <div
        role="radiogroup"
        aria-label="Različica strani"
        className="bg-primary text-primary-text pointer-events-auto flex items-center gap-1 rounded-full p-1 shadow-[0_8px_30px_-6px_rgb(0_0_0/0.45)]"
      >
        {VARIANTS.map((v, i) => {
          const active = v.id === current;
          return (
            <button
              key={v.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                const next = new URLSearchParams(params);
                next.set("v", v.id);
                setParams(next, { replace: true, preventScrollReset: true });
                window.scrollTo({ top: 0 });
              }}
              className={cn(
                "flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors duration-200",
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
                {String.fromCharCode(65 + i)}
              </span>
              {v.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ratingLabel(rating: BiasRating) {
  return SCALE.find((s) => s.key === rating)!.label;
}

export function ratedByPosition(outlets: MethodOutlet[]) {
  return [...outlets].sort((a, b) => {
    const pa = a.biasRating ? RATING_POSITION[a.biasRating] : 9;
    const pb = b.biasRating ? RATING_POSITION[b.biasRating] : 9;
    if (pa !== pb) return pa - pb;
    return (b.reachPercent ?? -1) - (a.reachPercent ?? -1);
  });
}

/** Small colour swatch for a rating. */
export function Swatch({
  rating,
  className,
}: {
  rating: BiasRating;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-2.5 shrink-0 rounded-full",
        BIAS_FILL[rating],
        className,
      )}
    />
  );
}

/**
 * Five ratings fold into three sides for story bars. Columns line up so
 * each side sits under the ratings it takes.
 */
export function FoldDiagram({ className }: { className?: string }) {
  const sides = [
    { label: "Leva", span: "col-span-2", fill: BIAS_FILL.left },
    { label: "Center", span: "col-span-1", fill: BIAS_FILL.center },
    { label: "Desna", span: "col-span-2", fill: BIAS_FILL.right },
  ];
  return (
    <figure className={cn("w-full", className)}>
      <div className="grid grid-cols-5 gap-1.5">
        {SCALE.map((s) => (
          <div key={s.key} className="min-w-0">
            <div className={cn("h-3 rounded-sm", BIAS_FILL[s.key])} />
            <div className="text-primary/70 mt-1.5 text-[11px] leading-tight font-medium sm:text-xs">
              {s.label}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-5 gap-1.5" aria-hidden>
        {sides.map((s) => (
          <div
            key={s.label}
            className={cn(
              "border-primary/25 h-3 rounded-b-md border-x border-b",
              s.span,
            )}
          />
        ))}
      </div>
      <div className="mt-2 grid grid-cols-5 gap-1.5">
        {sides.map((s) => (
          <div key={s.label} className={s.span}>
            <div className={cn("h-3 rounded-sm", s.fill)} />
            <div className="mt-1.5 text-sm font-semibold">{s.label}</div>
          </div>
        ))}
      </div>
      <figcaption className="sr-only">
        Leva in Center leva štejeta kot leva stran, Center desna in Desna kot
        desna stran.
      </figcaption>
    </figure>
  );
}

function countWord(n: number) {
  const mod = n % 100;
  if (mod === 1) return "ocenjenega medija";
  return "ocenjenih medijev";
}

/**
 * A real story's outlets; toggle any of them and watch the coverage bar
 * and the blindspot rule respond. Each outlet counts once here; the real
 * bar counts articles.
 */
export function CoverageExplorer({
  story,
  outlets,
  className,
}: {
  story: ExampleStory;
  outlets: MethodOutlet[];
  className?: string;
}) {
  const byKey = useMemo(
    () => new Map(outlets.map((o) => [o.key, o])),
    [outlets],
  );
  const ratingOf = useMemo(
    () => new Map(outlets.map((o) => [o.key, o.biasRating])),
    [outlets],
  );
  const [off, setOff] = useState<Set<string>>(() => new Set());

  const members = ratedByPosition(
    story.outlets
      .map((k) => byKey.get(k))
      .filter((o): o is MethodOutlet => Boolean(o)),
  );
  const active = members.filter((o) => !off.has(o.key)).map((o) => o.key);
  const d = distributionOf(active, ratingOf);
  const spot = blindspotSideOf(d);
  const unrated = members.filter((o) => !o.biasRating && !off.has(o.key));

  const toggle = (key: string) =>
    setOff((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <div className={cn("w-full", className)}>
      <Link
        to={href("/zgodba/:storyId", { storyId: String(story.id) })}
        className="group hover:text-link inline-flex items-start gap-1 text-lg leading-snug font-bold text-balance"
      >
        {story.title.charAt(0).toLocaleUpperCase("sl-SI") +
          story.title.slice(1)}
        <ArrowUpRight className="mt-1 size-4 shrink-0 opacity-50 group-hover:opacity-100" />
      </Link>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {members.map((o) => {
          const on = !off.has(o.key);
          return (
            <button
              key={o.key}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(o.key)}
              title={on ? "Izloči iz izračuna" : "Vključi v izračun"}
              className={cn(
                "flex items-center gap-1.5 rounded-full border py-1 pr-2.5 pl-1 text-xs font-semibold transition-[opacity,border-color] duration-200",
                on
                  ? "border-primary/15 bg-surface-light"
                  : "border-primary/20 border-dashed opacity-45",
              )}
            >
              <OutletLogo
                outlet={o}
                className="size-5 rounded-full shadow-none"
              />
              <span className={cn(!on && "line-through")}>{o.name}</span>
              {o.biasRating ? (
                <Swatch rating={o.biasRating} className="size-2" />
              ) : (
                <span className="text-primary/50 font-medium">brez ocene</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-6">
        <BiasBar distribution={d} labels className="[&>div:last-child]:h-3" />
      </div>

      <dl className="text-primary/75 mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm tabular-nums">
        <div>
          <dt className="inline">Leva </dt>
          <dd className="text-primary inline font-semibold">{d.leftCount}</dd>
        </div>
        <div>
          <dt className="inline">Center </dt>
          <dd className="text-primary inline font-semibold">{d.centerCount}</dd>
        </div>
        <div>
          <dt className="inline">Desna </dt>
          <dd className="text-primary inline font-semibold">{d.rightCount}</dd>
        </div>
        <div>
          od {d.totalCount} {countWord(d.totalCount)}
          {unrated.length > 0 && <>, {unrated.length} brez ocene ne šteje</>}
        </div>
      </dl>

      <p
        aria-live="polite"
        className={cn(
          "mt-4 rounded-lg px-3.5 py-2.5 text-sm leading-snug font-medium",
          spot ? "bg-primary text-primary-text" : "bg-primary/[0.06]",
        )}
      >
        {spot === "left" &&
          `Spregledano na desni: ${d.leftPercent} % ocenjenih virov je levih.`}
        {spot === "right" &&
          `Spregledano na levi: ${d.rightPercent} % ocenjenih virov je desnih.`}
        {!spot &&
          d.totalCount < BLINDSPOT_MIN_RATED &&
          `Premalo ocenjenih virov za slepo pego (potrebni so vsaj ${BLINDSPOT_MIN_RATED}).`}
        {!spot &&
          d.totalCount >= BLINDSPOT_MIN_RATED &&
          `Ni slepa pega: nobena stran nima ${BLINDSPOT_MIN_PERCENT} % ali več.`}
      </p>

      {off.size > 0 && (
        <button
          type="button"
          onClick={() => setOff(new Set())}
          className="text-primary/70 hover:text-primary mt-3 inline-flex items-center gap-1.5 text-sm font-semibold"
        >
          <RotateCcw className="size-3.5" />
          Ponastavi
        </button>
      )}
    </div>
  );
}

/** The two studies most ratings rest on. */
export function StudyList({ className }: { className?: string }) {
  return (
    <ul className={cn("divide-primary/10 divide-y", className)}>
      {STUDIES.map((s) => (
        <li key={s.href}>
          <a
            href={s.href}
            target="_blank"
            rel="noopener noreferrer"
            className="group grid gap-1 py-4 sm:grid-cols-[7rem_1fr] sm:gap-6"
          >
            <span className="text-primary/60 text-sm font-medium tabular-nums">
              {s.authors.split(" ")[0]} {s.year}
            </span>
            <span>
              <span className="group-hover:text-link inline-flex items-start gap-1 font-semibold">
                {s.title}
                <ArrowUpRight className="mt-0.5 size-4 shrink-0 opacity-50 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
              </span>
              <span className="text-primary/70 mt-1 block text-sm leading-relaxed">
                {s.summary}
              </span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Outlets with enough votes to compare readers with Vidik, widest gap first. */
export function contested(outlets: MethodOutlet[]) {
  return outlets
    .filter((o) => o.biasRating && o.votes.total >= MIN_VOTES_FOR_VERDICT)
    .map((o) => ({
      outlet: o,
      ours: RATING_POSITION[o.biasRating!],
      readers: readerPosition(o.votes)!,
    }))
    .sort(
      (a, b) => Math.abs(b.readers - b.ours) - Math.abs(a.readers - a.ours),
    );
}

const AXIS = BIAS_ORDER;

/**
 * One row per outlet: ring = Vidik's rating, dot = readers' average vote,
 * on the same five-step axis.
 */
export function ReadersVsVidik({
  outlets,
  limit,
  className,
}: {
  outlets: MethodOutlet[];
  limit?: number;
  className?: string;
}) {
  const rows = contested(outlets).slice(0, limit);
  if (rows.length === 0) {
    return (
      <p className="text-primary/70 text-sm">
        Za primerjavo je potrebnih vsaj {MIN_VOTES_FOR_VERDICT} glasov na medij.
        Nobeden jih še nima dovolj.
      </p>
    );
  }
  const x = (pos: number) => `${((pos + 2) / 4) * 100}%`;
  return (
    <figure className={cn("w-full", className)}>
      <div className="grid grid-cols-[minmax(6.5rem,9rem)_1fr] items-end gap-x-4 pb-2 sm:grid-cols-[11rem_1fr]">
        <span />
        <div className="relative h-5">
          {AXIS.map((k) => (
            <span
              key={k}
              className="text-primary/55 absolute -translate-x-1/2 text-[11px] font-semibold whitespace-nowrap"
              style={{ left: x(RATING_POSITION[k]) }}
            >
              {k === "left"
                ? "L"
                : k === "right"
                  ? "D"
                  : k === "center"
                    ? "C"
                    : ""}
            </span>
          ))}
        </div>
      </div>
      <ul className="divide-primary/8 divide-y">
        {rows.map(({ outlet, ours, readers }) => {
          const lo = Math.min(ours, readers);
          const hi = Math.max(ours, readers);
          return (
            <li
              key={outlet.key}
              className="grid grid-cols-[minmax(6.5rem,9rem)_1fr] items-center gap-x-4 py-2.5 sm:grid-cols-[11rem_1fr]"
            >
              <Link
                to={outletHref(outlet.key)}
                className="hover:text-link flex min-w-0 items-center gap-2 text-sm font-semibold"
              >
                <OutletLogo outlet={outlet} className="size-6" />
                <span className="truncate">{outlet.name}</span>
              </Link>
              <div
                className="relative h-6"
                role="img"
                aria-label={`${outlet.name}: Vidik ${biasKeyToLabel(outlet.biasRating!)}, bralci povprečno ${readers.toFixed(1)} na lestvici od -2 do 2 (${outlet.votes.total} glasov)`}
              >
                <div className="bg-primary/10 absolute inset-x-0 top-1/2 h-px" />
                {AXIS.map((k) => (
                  <span
                    key={k}
                    className="bg-primary/15 absolute top-1/2 h-2 w-px -translate-y-1/2"
                    style={{ left: x(RATING_POSITION[k]) }}
                  />
                ))}
                <span
                  className="bg-primary/45 absolute top-1/2 h-0.5 -translate-y-1/2"
                  style={{ left: x(lo), width: `${((hi - lo) / 4) * 100}%` }}
                />
                <span
                  className={cn(
                    "absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] bg-transparent",
                    ringClass(outlet.biasRating!),
                  )}
                  style={{ left: x(ours) }}
                />
                <span
                  className="bg-primary ring-surface absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2"
                  style={{ left: x(readers) }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <figcaption className="text-primary/70 mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
        <span className="inline-flex items-center gap-1.5">
          <span className="border-primary/60 size-3 rounded-full border-2" />
          Ocena Vidika
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="bg-primary size-2.5 rounded-full" />
          Povprečen glas bralcev
        </span>
        <span>Medij potrebuje vsaj {MIN_VOTES_FOR_VERDICT} glasov.</span>
      </figcaption>
    </figure>
  );
}

const RING: Record<BiasRating, string> = {
  left: "border-[#FA2D36]",
  "center-left": "border-[#FF6166]",
  center: "border-primary/60",
  "center-right": "border-[#52A1FF]",
  right: "border-[#2D7EFF]",
};
function ringClass(r: BiasRating) {
  return RING[r];
}

export function totalVotes(outlets: MethodOutlet[]) {
  return outlets.reduce((s, o) => s + o.votes.total, 0);
}

export function Prose({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "text-primary/80 [&_strong]:text-primary max-w-[65ch] space-y-4 text-[17px] leading-relaxed [&_strong]:font-semibold",
        className,
      )}
    >
      {children}
    </div>
  );
}
