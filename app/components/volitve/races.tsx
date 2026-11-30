import { cn } from "~/lib/utils";
import { raceResult } from "~/lib/elections/lokalne2026";
import type {
  ElectionCoverage,
  RaceCoverage,
} from "~/lib/services/electionCoverage";
import {
  OutletAxis,
  SideBreakdown,
  SkewSentence,
  biggestSkew,
  maxHeadlines,
  surnames,
} from "./race";
import {
  CandidateNote,
  HeadlineRow,
  SideBar,
  SideLegend,
  StoryRow,
  clankov,
  num,
} from "./shared";

function MirrorBars({ race, max }: { race: RaceCoverage; max: number }) {
  const [A, B] = race.candidates;
  return (
    <div className="grid grid-cols-2 gap-px">
      {[A, B].map((c, i) => (
        <div key={c.name}>
          <SideBar
            sides={c.bySide}
            scale={c.headlines / max}
            align={i === 0 ? "end" : "start"}
            className={cn(
              "h-4",
              i === 0 ? "[&>span]:rounded-r-none" : "[&>span]:rounded-l-none",
            )}
          />
          <div
            className={cn(
              "mt-1.5 text-sm font-semibold tabular-nums",
              i === 0 ? "pr-3 text-right" : "pl-3",
            )}
          >
            {num(c.headlines)}{" "}
            <span className="text-primary/70 font-normal">
              {clankov(c.headlines)}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

function RaceDuel({ race, max }: { race: RaceCoverage; max: number }) {
  const [A, B] = race.candidates;
  return (
    <div className="min-w-0">
      <div className="mb-3 grid grid-cols-2 gap-6">
        {[A, B].map((c, i) => (
          <div key={c.name} className={cn(i === 0 && "text-right")}>
            <div className="text-lg leading-tight font-bold">{c.name}</div>
            <CandidateNote
              result={raceResult(race.slug)}
              index={i}
              firstRound={c.firstRound}
              className="text-primary/70 mt-0.5 block text-sm tabular-nums"
            />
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
      <div className="mt-10">
        <h4 className="text-lg font-bold tracking-tight">
          Kateri mediji pišejo o komu
        </h4>
        <p className="text-primary/70 mt-1 mb-4 max-w-xl text-sm leading-snug">
          Vsak logotip je en medij. Bližje kot je kandidatu, večji delež
          njegovih člankov o tem dvoboju omenja tega kandidata. Barva obroča
          pove usmeritev medija.
        </p>
        <OutletAxis race={race} />
      </div>
    </div>
  );
}

function RaceReading({ race }: { race: RaceCoverage }) {
  return (
    <div className="mt-12 grid gap-10 md:grid-cols-2 md:gap-12">
      <section>
        <h4 className="text-lg font-bold tracking-tight">Zgodbe o dvoboju</h4>
        <p className="text-primary/70 mt-1 text-sm leading-snug">
          Kdo je o njih poročal in kako se poročanje deli med levimi,
          sredinskimi in desnimi mediji.
        </p>
        {race.stories.length === 0 ? (
          <p className="text-primary/70 mt-4 text-sm">
            O tem dvoboju še ni zgodb, ki bi jih pokrilo več medijev.
          </p>
        ) : (
          <div className="divide-primary/8 mt-2 divide-y">
            {race.stories.map((s) => (
              <StoryRow key={s.id} story={s} />
            ))}
          </div>
        )}
      </section>
      <section>
        <h4 className="text-lg font-bold tracking-tight">Zadnji naslovi</h4>
        <p className="text-primary/70 mt-1 text-sm leading-snug">
          Najnovejši članki, ki kandidata omenijo v naslovu.
        </p>
        <div className="divide-primary/8 mt-2 divide-y">
          {race.latest.map((h) => (
            <HeadlineRow key={h.id} item={h} names={surnames(race)} />
          ))}
        </div>
      </section>
    </div>
  );
}

/**
 * The six urban runoffs, one at a time: who is mentioned how often and by
 * which outlets, then the stories and headlines about that race.
 */
export function Races({
  coverage,
  selected,
  onSelect,
}: {
  coverage: ElectionCoverage;
  selected: string;
  onSelect: (slug: string) => void;
}) {
  const max = maxHeadlines(coverage.races);
  const skew = biggestSkew(coverage.races);
  const race =
    coverage.races.find((r) => r.slug === selected) ?? coverage.races[0];

  return (
    <div>
      <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
        Kdo piše o kom
      </h2>
      <p className="text-primary/70 mt-2 max-w-2xl leading-snug">
        Za vsakega kandidata smo prešteli članke, ki ga omenijo v naslovu ali
        podnaslovu. Dolžina traku je število takih člankov, barve pa povedo, ali
        so jih objavili levi, sredinski ali desni mediji.
      </p>
      {skew && (
        <p className="mt-6 max-w-3xl text-xl leading-snug tracking-tight text-balance md:text-2xl">
          <SkewSentence skew={skew} />{" "}
          <span className="text-primary/70">
            Največje neravnovesje med vsemi dvoboji.
          </span>
        </p>
      )}

      <div
        role="tablist"
        aria-label="Mestne občine"
        className="mt-8 flex flex-wrap gap-2"
        onKeyDown={(e) => {
          // Tab pattern: arrows/Home/End move between municipalities.
          const i = coverage.races.findIndex((r) => r.slug === race.slug);
          const n = coverage.races.length;
          const next =
            e.key === "ArrowRight" || e.key === "ArrowDown"
              ? (i + 1) % n
              : e.key === "ArrowLeft" || e.key === "ArrowUp"
                ? (i - 1 + n) % n
                : e.key === "Home"
                  ? 0
                  : e.key === "End"
                    ? n - 1
                    : null;
          if (next === null) return;
          e.preventDefault();
          const slug = coverage.races[next].slug;
          onSelect(slug);
          document.getElementById(`tab-${slug}`)?.focus();
        }}
      >
        {coverage.races.map((r) => (
          <button
            key={r.slug}
            type="button"
            role="tab"
            id={`tab-${r.slug}`}
            aria-selected={r.slug === race.slug}
            tabIndex={r.slug === race.slug ? 0 : -1}
            aria-controls="dvoboj"
            onClick={() => onSelect(r.slug)}
            className={cn(
              "min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors",
              r.slug === race.slug
                ? "bg-primary text-primary-text border-primary"
                : "border-primary/15 hover:border-primary/40",
            )}
          >
            {r.municipality}
          </button>
        ))}
      </div>

      <div
        id="dvoboj"
        role="tabpanel"
        aria-labelledby={`tab-${race.slug}`}
        className="border-primary/10 mt-6 border-t pt-8"
      >
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-3">
          <h3 className="text-3xl leading-none font-bold tracking-tight md:text-4xl">
            {race.municipality}
          </h3>
          <SideLegend />
        </div>
        <RaceDuel race={race} max={max} />
        <RaceReading race={race} />
      </div>
    </div>
  );
}
