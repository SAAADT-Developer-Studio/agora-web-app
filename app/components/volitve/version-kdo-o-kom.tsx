import type {
  ElectionCoverage,
  RaceCoverage,
} from "~/lib/services/electionCoverage";
import type { ElectionPhase } from "~/lib/elections/lokalne2026";
import type { BiasSide } from "~/utils/biasSide";
import { cn } from "~/lib/utils";
import { OutletAxis, SideBreakdown, maxHeadlines } from "./race";
import {
  MethodNote,
  ResultsLink,
  SIDE_TEXT,
  SideBar,
  SideLegend,
  StoryRow,
  naslovov,
  num,
  pct,
  phaseLine,
} from "./shared";

const SIDE_LOCATIVE: Record<BiasSide, string> = {
  left: "levih",
  center: "sredinskih",
  right: "desnih",
};

type Skew = {
  race: RaceCoverage;
  side: BiasSide;
  a: number;
  b: number;
  ratio: number;
};

/** The side of the spectrum where one candidate gets the most outsized share of headlines. */
export function biggestSkew(races: RaceCoverage[]): Skew | null {
  let best: Skew | null = null;
  for (const race of races) {
    for (const side of ["left", "center", "right"] as const) {
      const a = race.candidates[0].bySide[side];
      const b = race.candidates[1].bySide[side];
      if (a + b < 15) continue;
      const ratio = Math.max(a, b) / Math.max(1, Math.min(a, b));
      if (!best || ratio > best.ratio) best = { race, side, a, b, ratio };
    }
  }
  return best && best.ratio >= 1.8 ? best : null;
}

function MirrorBars({ race, max }: { race: RaceCoverage; max: number }) {
  const [A, B] = race.candidates;
  return (
    <div className="grid grid-cols-2 gap-px">
      <div>
        <SideBar
          sides={A.bySide}
          scale={A.headlines / max}
          align="end"
          className="h-4 [&>span]:rounded-r-none"
        />
        <div className="mt-1.5 pr-3 text-right text-sm font-semibold tabular-nums">
          {num(A.headlines)}{" "}
          <span className="text-primary/55 font-normal">
            {naslovov(A.headlines)}
          </span>
        </div>
      </div>
      <div>
        <SideBar
          sides={B.bySide}
          scale={B.headlines / max}
          className="h-4 [&>span]:rounded-l-none"
        />
        <div className="mt-1.5 pl-3 text-sm font-semibold tabular-nums">
          {num(B.headlines)}{" "}
          <span className="text-primary/55 font-normal">
            {naslovov(B.headlines)}
          </span>
        </div>
      </div>
    </div>
  );
}

function RaceDuel({ race, max }: { race: RaceCoverage; max: number }) {
  const [A, B] = race.candidates;
  return (
    <section
      id={race.slug}
      className="border-primary/10 grid scroll-mt-24 gap-6 border-t py-10 md:grid-cols-[13rem_1fr] md:gap-10"
    >
      <h2 className="text-3xl leading-none font-bold tracking-tight md:text-4xl">
        {race.municipality}
      </h2>
      <div className="min-w-0">
        <div className="mb-3 grid grid-cols-2 gap-6">
          {[A, B].map((c, i) => (
            <div key={c.name} className={cn(i === 0 && "text-right")}>
              <div className="text-lg leading-tight font-bold">{c.name}</div>
              <div className="text-primary/55 mt-0.5 text-sm">
                {c.firstRound !== null
                  ? `${pct(c.firstRound)} v prvem krogu`
                  : " "}
              </div>
            </div>
          ))}
        </div>
        <MirrorBars race={race} max={max} />
        <div className="mt-2 grid grid-cols-2 gap-6">
          <div className="flex justify-end text-right">
            <SideBreakdown candidate={A} />
          </div>
          <SideBreakdown candidate={B} />
        </div>
        <div className="mt-8">
          <OutletAxis race={race} />
        </div>
      </div>
    </section>
  );
}

export function VersionKdoOKom({
  coverage,
  phase,
}: {
  coverage: ElectionCoverage;
  phase: ElectionPhase;
}) {
  const max = maxHeadlines(coverage.races);
  const skew = biggestSkew(coverage.races);
  const left = coverage.stories.filter((s) => s.blindspot === "left");
  const right = coverage.stories.filter((s) => s.blindspot === "right");

  return (
    <div>
      <header className="grid gap-6 md:grid-cols-[1fr_20rem] md:items-end md:gap-12">
        <div>
          <h1 className="text-[2.4rem] leading-[0.98] font-bold tracking-tight text-balance md:text-7xl">
            Kdo piše o kom
          </h1>
          <p className="text-primary/75 mt-5 max-w-xl text-lg leading-snug md:text-xl">
            V šestih mestnih občinah se v drugem krogu pomerita po dva
            kandidata. Pogledali smo, kateri mediji so koga omenjali v naslovih.
          </p>
        </div>
        <div className="text-primary/70 text-[15px] leading-snug md:pb-2">
          <p>{phaseLine(phase)}</p>
          {phase !== "before" && <ResultsLink className="mt-2 text-sm" />}
        </div>
      </header>

      {skew && (
        <p className="mt-12 max-w-3xl text-2xl leading-snug font-semibold tracking-tight text-balance md:mt-16 md:text-[2rem]">
          V {SIDE_LOCATIVE[skew.side]} medijih{" "}
          <span className={SIDE_TEXT[skew.side]}>
            {skew.race.candidates[0].short} {num(skew.a)}
          </span>
          ,{" "}
          <span className={SIDE_TEXT[skew.side]}>
            {skew.race.candidates[1].short} {num(skew.b)}
          </span>{" "}
          naslovov.{" "}
          <span className="text-primary/55">
            Največje neravnovesje med vsemi dvoboji.
          </span>
        </p>
      )}

      <nav aria-label="Občine" className="mt-10 flex flex-wrap gap-2 md:mt-12">
        {coverage.races.map((r) => (
          <a
            key={r.slug}
            href={`#${r.slug}`}
            className="border-primary/15 hover:border-primary/40 rounded-full border px-3 py-1 text-sm font-semibold"
          >
            {r.municipality}
          </a>
        ))}
      </nav>
      <SideLegend className="mt-5 mb-4" />

      {coverage.races.map((race) => (
        <RaceDuel key={race.slug} race={race} max={max} />
      ))}

      {(left.length > 0 || right.length > 0) && (
        <section className="border-primary/10 mt-6 border-t pt-12">
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
            Zgodbe, ki jih piše le ena stran
          </h2>
          <p className="text-primary/70 mt-3 max-w-2xl leading-snug">
            Volilne zgodbe, o katerih je vsaj tri četrtine člankov objavila ena
            stran spektra.
          </p>
          <div className="mt-8 grid gap-10 md:grid-cols-2">
            {(
              [
                ["left", left, "Pišejo predvsem levi mediji"],
                ["right", right, "Pišejo predvsem desni mediji"],
              ] as const
            ).map(([side, list, title]) => (
              <div key={side}>
                <h3
                  className={cn(
                    "text-sm font-bold tracking-wide uppercase",
                    SIDE_TEXT[side],
                  )}
                >
                  {title}
                </h3>
                {list.length === 0 ? (
                  <p className="text-primary/55 mt-4 text-sm">
                    Nobene take zgodbe.
                  </p>
                ) : (
                  <div className="divide-primary/8 divide-y">
                    {list.slice(0, 6).map((s) => (
                      <StoryRow key={s.id} story={s} />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="mt-16">
        <MethodNote since={coverage.since} />
      </div>
    </div>
  );
}
