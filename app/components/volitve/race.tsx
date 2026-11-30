import { useState } from "react";
import { cn } from "~/lib/utils";
import type {
  CandidateCoverage,
  OutletCount,
  RaceCoverage,
} from "~/lib/services/electionCoverage";
import { biasSide, type BiasSide } from "~/utils/biasSide";
import { OutletDot, SIDES, SIDE_LABEL, SIDE_TEXT, num } from "./shared";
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
      <p className="text-primary/70 text-sm">
        Premalo člankov, da bi lahko primerjali medije.
      </p>
    );
  }
  const rows = Math.max(...placed.map((p) => p.row)) + 1;
  return (
    <div>
      <div className="text-primary/70 flex justify-between text-xs font-semibold">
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
          <span className="text-primary/70">
            Izberi medij za število člankov.
          </span>
        )}
      </p>
    </div>
  );
}

/** "Levi: 62 · Sredinski: 27 · Desni: 75" */
export function SideBreakdown({ candidate }: { candidate: CandidateCoverage }) {
  return (
    <span className="text-primary/70 flex flex-wrap gap-x-3 text-xs tabular-nums">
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

const SIDE_LOCATIVE: Record<BiasSide, string> = {
  left: "levih",
  center: "sredinskih",
  right: "desnih",
};

export type Skew = {
  race: RaceCoverage;
  side: BiasSide;
  a: number;
  b: number;
  ratio: number;
};

/** The side of the spectrum where one candidate gets the most outsized share of articles. */
export function biggestSkew(races: RaceCoverage[]): Skew | null {
  let best: Skew | null = null;
  for (const race of races) {
    for (const side of SIDES) {
      const a = race.candidates[0].bySide[side];
      const b = race.candidates[1].bySide[side];
      if (a + b < 15) continue;
      const ratio = Math.max(a, b) / Math.max(1, Math.min(a, b));
      if (!best || ratio > best.ratio) best = { race, side, a, b, ratio };
    }
  }
  return best && best.ratio >= 1.8 ? best : null;
}

/** "V desnih medijih je Janković omenjen v 67 člankih, Mesec v 24." */
export function SkewSentence({ skew }: { skew: Skew }) {
  const [A, B] = skew.race.candidates;
  return (
    <>
      V {SIDE_LOCATIVE[skew.side]} medijih je{" "}
      <span className={cn("font-semibold", SIDE_TEXT[skew.side])}>
        {A.short}
      </span>{" "}
      omenjen v {num(skew.a)} {clankih(skew.a)},{" "}
      <span className={cn("font-semibold", SIDE_TEXT[skew.side])}>
        {B.short}
      </span>{" "}
      v {num(skew.b)}.
    </>
  );
}

/** Locative: v 1 članku, 2 člankih, 5 člankih. */
function clankih(n: number) {
  return n % 100 === 1 ? "članku" : "člankih";
}
