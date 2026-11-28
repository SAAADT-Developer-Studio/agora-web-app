import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "~/lib/utils";
import type {
  CandidateCoverage,
  OutletCount,
  RaceCoverage,
} from "~/lib/services/electionCoverage";
import { biasSide } from "~/utils/biasSide";
import {
  HeadlineRow,
  OutletDot,
  SIDES,
  SIDE_LABEL,
  SIDE_TEXT,
  SideBar,
  naslovov,
  num,
  pct,
  sum,
} from "./shared";
import { SIDE_FILL } from "~/components/mediji/shared";

export function surnames(race: RaceCoverage): [string, string] {
  return [race.candidates[0].short, race.candidates[1].short];
}

/** Largest headline count of any candidate, to scale bars across races. */
export function maxHeadlines(races: RaceCoverage[]) {
  return Math.max(
    1,
    ...races.flatMap((r) => r.candidates.map((c) => c.headlines)),
  );
}

function FirstRound({ candidate }: { candidate: CandidateCoverage }) {
  if (candidate.firstRound === null) return null;
  return (
    <span className="text-primary/55 text-sm font-normal tabular-nums">
      {pct(candidate.firstRound)}
    </span>
  );
}

/**
 * Compact head-to-head: each candidate's headline count split by outlet
 * side, with the latest headlines behind a toggle.
 */
export function RaceCompact({
  race,
  max,
  className,
}: {
  race: RaceCoverage;
  max: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const names = surnames(race);
  return (
    <article id={race.slug} className={cn("py-6", className)}>
      <h3 className="text-xl font-bold tracking-tight">{race.municipality}</h3>
      <div className="mt-4 grid gap-4">
        {race.candidates.map((c) => (
          <div key={c.name}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-semibold">
                {c.name} <FirstRound candidate={c} />
              </span>
              <span className="text-primary/60 text-sm whitespace-nowrap tabular-nums">
                {num(c.headlines)} {naslovov(c.headlines)}
              </span>
            </div>
            <SideBar
              sides={c.bySide}
              scale={c.headlines / max}
              className="mt-1.5"
            />
          </div>
        ))}
      </div>
      {race.latest.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="text-link mt-4 inline-flex items-center gap-1 text-sm font-semibold"
          >
            Zadnji naslovi
            <ChevronDown
              className={cn(
                "size-4 transition-transform",
                open && "rotate-180",
              )}
            />
          </button>
          {open && (
            <div className="divide-primary/8 mt-1 divide-y">
              {race.latest.map((item) => (
                <HeadlineRow key={item.id} item={item} names={names} />
              ))}
            </div>
          )}
        </>
      )}
    </article>
  );
}

/** Outlets that named either candidate at least this often get a dot on the axis. */
const MIN_OUTLET_MENTIONS = 3;

type OutletLean = {
  outlet: OutletCount;
  a: number;
  b: number;
  /** 0 = only candidate A, 1 = only candidate B. */
  x: number;
};

export function outletLeans(race: RaceCoverage): OutletLean[] {
  const [A, B] = race.candidates;
  const byKey = new Map<string, OutletLean>();
  for (const [list, which] of [
    [A.outlets, "a"],
    [B.outlets, "b"],
  ] as const) {
    for (const o of list) {
      const lean = byKey.get(o.key) ?? { outlet: o, a: 0, b: 0, x: 0 };
      lean[which] += o.count;
      byKey.set(o.key, lean);
    }
  }
  return [...byKey.values()]
    .filter((l) => l.a + l.b >= MIN_OUTLET_MENTIONS)
    .map((l) => ({ ...l, x: l.b / (l.a + l.b) }))
    .sort((p, q) => p.x - q.x);
}

/** Rows for the dot strip so logos at nearly the same x don't overlap. */
function stackRows(leans: OutletLean[], minGap = 0.075) {
  const rowsLastX: number[] = [];
  return leans.map((l) => {
    let row = rowsLastX.findIndex((last) => l.x - last >= minGap);
    if (row === -1) {
      row = rowsLastX.length;
      rowsLastX.push(l.x);
    } else rowsLastX[row] = l.x;
    return { ...l, row };
  });
}

/**
 * Each outlet as a logo on an axis from "only A" to "only B", ringed in its
 * side colour. Tap a logo for its counts.
 */
export function OutletAxis({ race }: { race: RaceCoverage }) {
  const [A, B] = race.candidates;
  const placed = stackRows(outletLeans(race));
  const [picked, setPicked] = useState<string | null>(null);
  const active = placed.find((p) => p.outlet.key === picked) ?? null;
  if (placed.length === 0) {
    return (
      <p className="text-primary/55 text-sm">
        Premalo naslovov, da bi lahko primerjali medije.
      </p>
    );
  }
  const rows = Math.max(...placed.map((p) => p.row)) + 1;
  return (
    <div>
      <div className="text-primary/55 flex justify-between text-xs font-semibold">
        <span>Večinoma {A.short}</span>
        <span>Večinoma {B.short}</span>
      </div>
      <div
        className="relative mx-3.5 mt-2"
        style={{ height: `${rows * 34 + 6}px` }}
      >
        <div className="bg-primary/15 absolute inset-x-0 top-[17px] h-px" />
        <div className="bg-primary/25 absolute top-0 bottom-0 left-1/2 w-px" />
        {placed.map((p) => {
          const side = biasSide(p.outlet.biasRating);
          return (
            <button
              key={p.outlet.key}
              type="button"
              onClick={() =>
                setPicked((k) => (k === p.outlet.key ? null : p.outlet.key))
              }
              onMouseEnter={() => setPicked(p.outlet.key)}
              aria-label={`${p.outlet.name}: ${A.short} ${p.a}, ${B.short} ${p.b}`}
              aria-pressed={picked === p.outlet.key}
              className={cn(
                "absolute -translate-x-1/2 rounded-full p-[2px] transition-transform hover:z-10 hover:scale-110 focus-visible:z-10",
                side ? SIDE_FILL[side] : "bg-primary/20",
                picked === p.outlet.key && "z-10 scale-110",
              )}
              style={{ left: `${p.x * 100}%`, top: `${p.row * 34 + 3}px` }}
            >
              <OutletDot outlet={p.outlet} size="size-6" className="ring-0" />
            </button>
          );
        })}
      </div>
      <p className="text-primary/70 mt-2 min-h-5 text-sm tabular-nums">
        {active ? (
          <>
            <span className="font-semibold">{active.outlet.name}</span>:{" "}
            {A.short} {active.a}, {B.short} {active.b}
          </>
        ) : (
          <span className="text-primary/50">
            Izberi medij za število naslovov.
          </span>
        )}
      </p>
    </div>
  );
}

/** "Levi: 62 · Sredinski: 27 · Desni: 75" */
export function SideBreakdown({ candidate }: { candidate: CandidateCoverage }) {
  return (
    <span className="text-primary/60 flex flex-wrap gap-x-3 text-xs tabular-nums">
      {SIDES.map((s) => (
        <span key={s}>
          <span className={cn("font-semibold", SIDE_TEXT[s])}>
            {SIDE_LABEL[s]}
          </span>{" "}
          {candidate.bySide[s]}
        </span>
      ))}
    </span>
  );
}

export function attention(race: RaceCoverage) {
  const [A, B] = race.candidates;
  const total = sum(A.bySide) + sum(B.bySide);
  return { total, aShare: total ? sum(A.bySide) / total : 0.5 };
}
