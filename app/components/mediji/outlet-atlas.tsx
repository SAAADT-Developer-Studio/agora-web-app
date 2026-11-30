import { useState } from "react";
import { Link } from "react-router";
import { ArrowUpRight, Users } from "lucide-react";
import logoNoText from "~/assets/logo-no-text.svg";
import type { BiasRating } from "~/enums/biasRatingKey";
import {
  MIN_VOTES_FOR_VERDICT,
  type MediaOutlet,
} from "~/lib/services/mediaLandscape";
import { cn } from "~/lib/utils";
import {
  BIAS_FILL,
  BIAS_ORDER,
  OutletLogo,
  formatPercent,
  outletHref,
  votesVerdict,
} from "./shared";

/** The slice of an outlet /mediji needs. */
export type AtlasOutlet = Pick<
  MediaOutlet,
  "key" | "name" | "biasRating" | "side" | "owner" | "votes"
> & { reachPercent: number | null };

export function toAtlasOutlets(outlets: MediaOutlet[]): AtlasOutlet[] {
  return outlets.map((o) => ({
    key: o.key,
    name: o.name,
    biasRating: o.biasRating,
    side: o.side,
    owner: o.owner,
    votes: o.votes,
    reachPercent: o.reach?.percent ?? null,
  }));
}

const SCALE: { key: BiasRating; label: string; description: string }[] = [
  {
    key: "left",
    label: "Leva",
    description:
      "Izrazito leva usmeritev. Pogosto podpira progresivne ali liberalne ideje oz. stranke.",
  },
  {
    key: "center-left",
    label: "Center leva",
    description:
      "Blago leva naklonjenost. Poročanje je večinoma uravnoteženo, z rahlo liberalno perspektivo.",
  },
  {
    key: "center",
    label: "Center",
    description:
      "Nevtralen ali uravnotežen pristop, ki se trudi za objektivnost in se izogiba politični pristranskosti.",
  },
  {
    key: "center-right",
    label: "Center desna",
    description:
      "Blago desna naklonjenost. Poročanje je večinoma uravnoteženo, z rahlo konservativno perspektivo.",
  },
  {
    key: "right",
    label: "Desna",
    description:
      "Izrazito desna usmeritev. Pogosto podpira konservativne ali tradicionalne ideje oz. stranke.",
  },
];

/** Position on the five-step scale, -2 (left) .. +2 (right). */
const POSITION: Record<BiasRating, number> = {
  left: -2,
  "center-left": -1,
  center: 0,
  "center-right": 1,
  right: 2,
};

function ratingLabel(rating: BiasRating) {
  return SCALE.find((s) => s.key === rating)?.label ?? rating;
}

/** Mean reader vote on the -2..+2 scale; null without votes. */
function readerPosition(votes: MediaOutlet["votes"]): number | null {
  if (votes.total === 0) return null;
  let sum = 0;
  for (const rating of BIAS_ORDER)
    sum += POSITION[rating] * votes.byRating[rating];
  return sum / votes.total;
}

/** Nearest step on the scale, for "bralci: center desna". */
function nearestLabel(pos: number) {
  const rating = BIAS_ORDER.reduce((best, r) =>
    Math.abs(POSITION[r] - pos) < Math.abs(POSITION[best] - pos) ? r : best,
  );
  return ratingLabel(rating).toLowerCase();
}

/** Percent along the axis, inset so end markers stay inside the track. */
/**
 * Left positions for the two markers. When they'd overlap, each moves half
 * a marker apart so both stay visible.
 */
function markerLefts(ours: number, readers: number) {
  const gap = readers - ours;
  if (Math.abs(gap) >= 0.3) {
    return { ours: axisX(ours), readers: axisX(readers) };
  }
  const dir = gap >= 0 ? 1 : -1;
  return {
    ours: `calc(${axisX(ours)} - ${dir * 9}px)`,
    readers: `calc(${axisX(readers)} + ${dir * 9}px)`,
  };
}

function axisX(pos: number) {
  return `${((pos + 2) / 4) * 100}%`;
}

/** 1 glas, 2 glasova, 3–4 glasovi, 5+ glasov */
function glasov(n: number) {
  const mod = n % 100;
  if (mod === 1) return "glas";
  if (mod === 2) return "glasova";
  if (mod === 3 || mod === 4) return "glasovi";
  return "glasov";
}

/** Index of the last tile in the row holding `index`, for a grid of `cols`; -1 if nothing is picked. */
function rowEnd(index: number, cols: number, count: number) {
  if (index < 0) return -1;
  return Math.min(count - 1, Math.floor(index / cols) * cols + cols - 1);
}

function byReach(a: AtlasOutlet, b: AtlasOutlet) {
  return (b.reachPercent ?? -1) - (a.reachPercent ?? -1);
}

/* ------------------------------------------------------------------ */
/* Markers shared by the outlet card and the readers chart            */
/* ------------------------------------------------------------------ */

type MarkerProps = { className?: string; style?: React.CSSProperties };

function VidikMarker({ className, style }: MarkerProps) {
  return (
    <span
      aria-hidden
      style={style}
      className={cn(
        "ring-surface-light flex items-center justify-center rounded-full bg-[#262626] ring-2",
        className,
      )}
    >
      <img src={logoNoText} alt="" className="size-[60%]" />
    </span>
  );
}

function ReadersMarker({ className, style }: MarkerProps) {
  return (
    <span
      aria-hidden
      style={style}
      className={cn(
        "ring-surface-light flex items-center justify-center rounded-full border border-black/20 bg-white text-[#262626] ring-2",
        className,
      )}
    >
      <Users className="size-[55%]" strokeWidth={2.5} />
    </span>
  );
}

/** Five colour segments; markers sit on top of it. */
function ScaleTrack({ className }: { className?: string }) {
  return (
    <div className={cn("flex gap-0.5 overflow-hidden rounded-full", className)}>
      {BIAS_ORDER.map((r) => (
        <span key={r} className={cn("flex-1", BIAS_FILL[r])} />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Atlas: every outlet in its column, one selected at a time           */
/* ------------------------------------------------------------------ */

export function OutletAtlas({ outlets }: { outlets: AtlasOutlet[] }) {
  const sorted = [...outlets].sort(byReach);
  const unrated = sorted.filter((o) => !o.biasRating);
  // Nothing open until the reader picks an outlet: a pre-opened card split
  // the first column on phones.
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selected = outlets.find((o) => o.key === selectedKey) ?? null;

  return (
    <section id="mediji" aria-label="Mediji po oceni">
      <div className="grid gap-x-5 gap-y-10 lg:grid-cols-5">
        {SCALE.map((s) => {
          const members = sorted.filter((o) => o.biasRating === s.key);
          return (
            <div key={s.key} className="min-w-0">
              <div className={cn("h-2 rounded-full", BIAS_FILL[s.key])} />
              <div className="mt-3 mb-3 flex items-baseline justify-between gap-2">
                <h2 className="text-primary text-lg font-bold tracking-tight">
                  {s.label}
                </h2>
                <span className="text-primary/70 text-sm tabular-nums">
                  {members.length}
                </span>
              </div>
              <p className="text-primary/70 mb-4 text-[13px] leading-snug lg:min-h-[5.2rem]">
                {s.description}
              </p>
              <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-1">
                {members.map((o, i) => {
                  const picked = members.findIndex(
                    (m) => m.key === selectedKey,
                  );
                  return (
                    <li key={o.key} className="contents">
                      <OutletTile
                        outlet={o}
                        selected={o.key === selectedKey}
                        onSelect={() => setSelectedKey(o.key)}
                      />
                      {/* The card opens below the picked tile's row, so it never splits a row. */}
                      {selected && i === rowEnd(picked, 2, members.length) && (
                        <div className="col-span-full sm:hidden">
                          <OutletDetail outlet={selected} />
                        </div>
                      )}
                      {selected && i === rowEnd(picked, 3, members.length) && (
                        <div className="col-span-full hidden sm:block lg:hidden">
                          <OutletDetail outlet={selected} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>

      {selected?.biasRating && (
        <div className="mt-8 hidden lg:block">
          <OutletDetail outlet={selected} />
        </div>
      )}

      {unrated.length > 0 && (
        <p className="text-primary/70 mt-6 text-sm">
          Brez ocene: {unrated.map((o) => o.name).join(", ")}. Pri izračunu
          pokritosti zgodb ne štejejo.
        </p>
      )}
    </section>
  );
}

function OutletTile({
  outlet,
  selected,
  onSelect,
}: {
  outlet: AtlasOutlet;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "text-primary flex min-w-0 items-center gap-2 rounded-xl p-1.5 text-left transition-[background-color,box-shadow] duration-200 min-[400px]:gap-2.5 min-[400px]:p-2",
        selected
          ? "bg-surface-light shadow-[0_0_0_2px_var(--color-primary)]"
          : "hover:bg-primary/5",
      )}
    >
      <OutletLogo outlet={outlet} className="size-7 min-[400px]:size-9" />
      <span className="min-w-0">
        <span className="line-clamp-2 block text-sm leading-tight font-semibold break-words">
          {outlet.name}
        </span>
        {outlet.owner &&
          outlet.owner.trim().toLowerCase() !==
            outlet.name.trim().toLowerCase() && (
            <span className="text-primary/65 line-clamp-2 block text-xs leading-tight">
              {outlet.owner}
            </span>
          )}
      </span>
    </button>
  );
}

function OutletDetail({ outlet }: { outlet: AtlasOutlet }) {
  if (!outlet.biasRating) return null;
  const verdict = votesVerdict(outlet);
  const ours = POSITION[outlet.biasRating];
  const readers = readerPosition(outlet.votes);

  return (
    <div className="bg-surface-light shadow-vidik text-primary grid gap-6 rounded-2xl p-5 md:p-7 lg:grid-cols-[16rem_1fr_auto] lg:items-center lg:gap-10">
      <div className="flex items-center gap-4">
        <OutletLogo outlet={outlet} className="size-14 rounded-xl" />
        <div className="min-w-0">
          <div className="truncate text-xl font-bold tracking-tight">
            {outlet.name}
          </div>
          <div className="text-primary/70 text-sm">
            {[
              outlet.owner,
              outlet.reachPercent !== null
                ? `doseg ${formatPercent(outlet.reachPercent / 100)} spleta`
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </div>
        </div>
      </div>

      <div className="min-w-0">
        <div className="px-4">
          <div
            className="relative h-8"
            role="img"
            aria-label={`Ocena Vidika: ${ratingLabel(outlet.biasRating)}. Bralci: ${readers === null ? "še ni glasov" : nearestLabel(readers)}.`}
          >
            <ScaleTrack className="absolute inset-x-0 top-1/2 h-2.5 -translate-y-1/2" />
            {readers !== null && (
              <ReadersMarker
                className="absolute top-1/2 size-7 -translate-x-1/2 -translate-y-1/2"
                style={{ left: markerLefts(ours, readers).readers }}
              />
            )}
            <VidikMarker
              className="absolute top-1/2 size-8 -translate-x-1/2 -translate-y-1/2"
              style={{
                left:
                  readers === null
                    ? axisX(ours)
                    : markerLefts(ours, readers).ours,
              }}
            />
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div className="flex items-center gap-2.5">
            <VidikMarker className="size-6 shrink-0" />
            <div>
              <dt className="text-primary/70 text-xs">Ocena Vidika</dt>
              <dd className="font-semibold">
                {ratingLabel(outlet.biasRating)}
              </dd>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <ReadersMarker className="size-6 shrink-0" />
            <div>
              <dt className="text-primary/70 text-xs">
                Bralci ({outlet.votes.total} {glasov(outlet.votes.total)})
              </dt>
              <dd className="font-semibold first-letter:uppercase">
                {readers === null ? "še ni glasov" : nearestLabel(readers)}
              </dd>
            </div>
          </div>
        </dl>
        <p className="text-primary/70 mt-3 text-sm">{verdict.text}</p>
      </div>

      <Link
        to={outletHref(outlet.key)}
        className="bg-primary text-primary-text inline-flex items-center justify-center gap-1.5 self-start rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap transition-opacity duration-200 hover:opacity-85 lg:self-center"
      >
        Profil in glasovanje
        <ArrowUpRight className="size-4" />
      </Link>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Readers vs Vidik: where the two disagree most                       */
/* ------------------------------------------------------------------ */

/** Outlets with enough votes to compare readers with Vidik, widest gap first. */
function contested(outlets: AtlasOutlet[]) {
  return outlets
    .flatMap((o) => {
      const readers = readerPosition(o.votes);
      return o.biasRating &&
        readers !== null &&
        o.votes.total >= MIN_VOTES_FOR_VERDICT
        ? [{ outlet: o, ours: POSITION[o.biasRating], readers }]
        : [];
    })
    .sort(
      (a, b) => Math.abs(b.readers - b.ours) - Math.abs(a.readers - a.ours),
    );
}

/** Rows shown before "Pokaži vse". */
const CHART_PREVIEW = 8;

const ROW_GRID =
  "grid grid-cols-[minmax(6.5rem,8.5rem)_1fr] items-center gap-x-4 sm:grid-cols-[11rem_1fr_8.5rem]";

/**
 * One row per outlet on the same five-step axis: the Vidik mark is our
 * rating, the people mark is the readers' average vote.
 */
export function ReadersVsVidik({
  outlets,
  className,
}: {
  outlets: AtlasOutlet[];
  className?: string;
}) {
  const all = contested(outlets);
  const [showAll, setShowAll] = useState(false);
  const rows = showAll ? all : all.slice(0, CHART_PREVIEW);
  if (all.length === 0) {
    return (
      <p className="text-primary/70 text-sm">
        Za primerjavo je potrebnih vsaj {MIN_VOTES_FOR_VERDICT} glasov na medij.
        Nobeden jih še nima dovolj.
      </p>
    );
  }

  return (
    <figure className={cn("text-primary w-full", className)}>
      <figcaption className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
        <span className="inline-flex items-center gap-2 font-semibold">
          <VidikMarker className="size-7" />
          Ocena Vidika
        </span>
        <span className="inline-flex items-center gap-2 font-semibold">
          <ReadersMarker className="size-7" />
          Povprečen glas bralcev
        </span>
      </figcaption>

      <div className={cn(ROW_GRID, "pb-2")}>
        <span />
        <div className="text-primary/70 flex justify-between px-3.5 text-xs font-semibold">
          <span>Levo</span>
          <span>Center</span>
          <span>Desno</span>
        </div>
        <span className="max-sm:hidden" />
      </div>

      <ul className="divide-primary/8 border-primary/8 divide-y border-y">
        {rows.map(({ outlet, ours, readers }) => {
          const lo = Math.min(ours, readers);
          const hi = Math.max(ours, readers);
          return (
            <li key={outlet.key} className={cn(ROW_GRID, "py-3")}>
              <Link
                to={outletHref(outlet.key)}
                className="hover:text-link flex min-w-0 items-center gap-2 text-sm font-semibold"
              >
                <OutletLogo outlet={outlet} className="size-6" />
                <span className="truncate">{outlet.name}</span>
              </Link>
              <div className="px-3.5">
                <div
                  className="relative h-8"
                  role="img"
                  aria-label={`${outlet.name}: ocena Vidika ${ratingLabel(outlet.biasRating!).toLowerCase()}, bralci povprečno ${nearestLabel(readers)} (${outlet.votes.total} ${glasov(outlet.votes.total)})`}
                >
                  <ScaleTrack className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 opacity-35" />
                  <span
                    className="bg-primary/50 absolute top-1/2 h-0.5 -translate-y-1/2"
                    style={{
                      left: axisX(lo),
                      width: `${((hi - lo) / 4) * 100}%`,
                    }}
                  />
                  <VidikMarker
                    className="absolute top-1/2 size-7 -translate-x-1/2 -translate-y-1/2"
                    style={{ left: markerLefts(ours, readers).ours }}
                  />
                  <ReadersMarker
                    className="absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2"
                    style={{ left: markerLefts(ours, readers).readers }}
                  />
                </div>
              </div>
              <p className="text-primary/70 col-start-2 px-3.5 text-xs leading-tight sm:col-start-auto sm:px-0">
                Bralci:{" "}
                <strong className="text-primary">
                  {nearestLabel(readers)}
                </strong>
                <span className="block">
                  {outlet.votes.total} {glasov(outlet.votes.total)}
                </span>
              </p>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-primary/70 text-xs">
          Upoštevani so mediji z vsaj {MIN_VOTES_FOR_VERDICT} glasovi.
        </p>
        {all.length > CHART_PREVIEW && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="text-link text-sm font-semibold hover:underline"
          >
            {showAll ? "Pokaži manj" : `Pokaži vse (${all.length})`}
          </button>
        )}
      </div>
    </figure>
  );
}
