import { useMemo, useState, type ReactNode } from "react";
import { Link, href } from "react-router";
import { ArrowUpRight, RotateCcw } from "lucide-react";
import { BiasBar } from "~/components/story-meta";
import {
  BIAS_FILL,
  OutletLogo,
} from "~/components/mediji/shared";
import type { BiasRating } from "~/enums/biasRatingKey";
import { cn } from "~/lib/utils";
import { BLINDSPOT_MIN_PERCENT, BLINDSPOT_MIN_RATED } from "~/utils/blindspots";
import { SCALE, STUDIES } from "./content";
import {
  RATING_POSITION,
  blindspotSideOf,
  distributionOf,
  type ExampleStory,
  type MethodOutlet,
} from "./data";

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
        <span className="first-letter:uppercase">{story.title}</span>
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
