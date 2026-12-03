import { useId, useMemo, useState } from "react";
import { ArrowDown, Check, Search } from "lucide-react";
import { cn } from "~/lib/utils";
import type {
  ElectionCoverage,
  LocalCoverage,
  RaceCoverage,
} from "~/lib/services/electionCoverage";
import {
  DECIDED_URBAN,
  FIRST_ROUND_FACTS,
  RUNOFF_MUNICIPALITIES,
  RUNOFF_TURNOUT_APPROX,
  normalizeName,
  raceResult,
  runoffWinner,
  type ElectionPhase,
} from "~/lib/elections/lokalne2026";
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  MUNICIPALITY_SHAPES,
} from "~/lib/elections/sloveniaMap";
import {
  CandidateNote,
  HeadlineRow,
  clankov,
  num,
  pct,
  pctFine,
} from "./shared";

const RUNOFF = new Set<string>(RUNOFF_MUNICIPALITIES);
const ALL_NAMES = MUNICIPALITY_SHAPES.map((m) => m.name);

type Status = "race" | "runoff" | "decided";

function statusOf(name: string, races: RaceCoverage[]): Status {
  if (races.some((r) => r.municipality === name)) return "race";
  return RUNOFF.has(name) ? "runoff" : "decided";
}

const FILL: Record<Status, string> = {
  race: "fill-primary/85",
  runoff: "fill-primary/45",
  decided: "fill-primary/[0.09]",
};

function Swatch({ status }: { status: Status }) {
  return (
    <svg viewBox="0 0 10 10" className="size-3 shrink-0" aria-hidden>
      <rect width="10" height="10" rx="2" className={FILL[status]} />
    </svg>
  );
}

function MapLegend({ races }: { races: number }) {
  return (
    <div className="text-primary/65 flex flex-wrap gap-x-4 gap-y-1 text-xs">
      <span className="inline-flex items-center gap-1.5">
        <Swatch status="race" />
        Mestna občina z drugim krogom ({races})
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Swatch status="runoff" />
        Druge občine z drugim krogom (
        {FIRST_ROUND_FACTS.runoffMunicipalities - races})
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Swatch status="decided" />
        Župan izvoljen v prvem krogu ({FIRST_ROUND_FACTS.decidedMunicipalities})
      </span>
    </div>
  );
}

function SloveniaMap({
  races,
  picked,
  onPick,
}: {
  races: RaceCoverage[];
  picked: string | null;
  onPick: (name: string) => void;
}) {
  const raceShapes = MUNICIPALITY_SHAPES.filter((m) =>
    races.some((r) => r.municipality === m.name),
  );
  return (
    // The map is a pointer shortcut; the search field above is the
    // accessible way to pick a municipality.
    <div className="relative" aria-hidden>
      <svg
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        className="block h-auto w-full"
      >
        {MUNICIPALITY_SHAPES.map((m) => {
          const status = statusOf(m.name, races);
          return (
            <path
              key={m.name}
              d={m.d}
              onClick={() => onPick(m.name)}
              className={cn(
                "stroke-surface hover:fill-vidikgreen/60 cursor-pointer [stroke-width:0.9] transition-[fill]",
                FILL[status],
                picked === m.name && "fill-vidikgreen",
              )}
              vectorEffect="non-scaling-stroke"
            >
              <title>{m.name}</title>
            </path>
          );
        })}
      </svg>
      {raceShapes.map((m) => (
        <button
          key={m.name}
          type="button"
          tabIndex={-1}
          onClick={() => onPick(m.name)}
          className={cn(
            "bg-surface/90 text-primary absolute -translate-x-1/2 -translate-y-1/2 rounded px-1 py-px text-[10px] leading-tight font-bold shadow-xs sm:text-xs",
            picked === m.name && "ring-vidikgreen ring-2",
          )}
          style={{
            left: `${(m.cx / MAP_WIDTH) * 100}%`,
            top: `${(m.cy / MAP_HEIGHT) * 100}%`,
          }}
        >
          {m.name}
        </button>
      ))}
    </div>
  );
}

function RaceAnswer({
  race,
  onShowRace,
}: {
  race: RaceCoverage;
  onShowRace: (slug: string) => void;
}) {
  return (
    <div>
      <ul className="mt-3 grid gap-1.5">
        {race.candidates.map((c, i) => (
          <li
            key={c.name}
            className="flex items-baseline justify-between gap-3"
          >
            <span className="font-semibold">{c.name}</span>
            <CandidateNote
              result={raceResult(race.slug)}
              index={i}
              firstRound={c.firstRound}
              short
              className="text-primary/55 text-right text-sm tabular-nums"
            />
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => onShowRace(race.slug)}
        className="text-link mt-4 inline-flex items-center gap-1 font-semibold hover:underline"
      >
        Kako o njiju pišejo mediji
        <ArrowDown className="size-4" />
      </button>
    </div>
  );
}

function LocalWinner({ name }: { name: string }) {
  const winner = runoffWinner(name);
  if (!winner) return null;
  return (
    <p className="mt-3 flex items-baseline justify-between gap-3">
      <span>
        <span className="text-primary/55 block text-xs">
          Novi župan oz. županja (neuradno)
        </span>
        <span className="font-semibold">{winner.mayor}</span>
      </span>
      {winner.share !== null && (
        <span className="text-primary/55 text-sm tabular-nums">
          {pctFine(winner.share)}
        </span>
      )}
    </p>
  );
}

function LocalAnswer({ local }: { local: LocalCoverage | undefined }) {
  if (!local || local.headlines === 0) {
    return (
      <p className="text-primary/60 mt-3 text-sm leading-snug">
        Mediji, ki jih spremljamo, o volitvah v tej občini v naslovih niso
        pisali.
      </p>
    );
  }
  return (
    <div className="mt-3">
      <p className="text-primary/60 text-sm">
        {num(local.headlines)} {clankov(local.headlines)} o volitvah v občini.
        Zadnji:
      </p>
      <div className="divide-primary/8 mt-1 divide-y">
        {local.latest.map((h) => (
          <HeadlineRow key={h.id} item={h} />
        ))}
      </div>
    </div>
  );
}

function Answer({
  name,
  coverage,
  phase,
  onShowRace,
}: {
  name: string;
  coverage: ElectionCoverage;
  phase: ElectionPhase;
  onShowRace: (slug: string) => void;
}) {
  const race = coverage.races.find((r) => r.municipality === name);
  const runoff = RUNOFF.has(name);
  const decided = DECIDED_URBAN.find((d) => d.municipality === name);
  const after = phase === "counting" || phase === "official";

  return (
    <div aria-live="polite">
      <h3 className="text-2xl font-bold tracking-tight">{name}</h3>
      {runoff ? (
        <p className="mt-1 flex items-start gap-1.5 font-semibold">
          <Check className="text-vidikgreen mt-0.5 size-5 shrink-0" />
          {after
            ? "Župana ste izbirali v drugem krogu."
            : phase === "voting"
              ? "Danes volite župana v drugem krogu."
              : "V nedeljo volite župana v drugem krogu."}
        </p>
      ) : (
        <p className="text-primary/75 mt-1 leading-snug">
          {decided
            ? `Župan ${decided.mayor} je bil izvoljen že v prvem krogu.`
            : "Župana so izvolili že v prvem krogu."}
          {!after && " V nedeljo tu ne volite."}
        </p>
      )}
      {race && <RaceAnswer race={race} onShowRace={onShowRace} />}
      {runoff && !race && after && <LocalWinner name={name} />}
      {runoff && !race && (
        <LocalAnswer
          local={coverage.local.find((l) => l.municipality === name)}
        />
      )}
    </div>
  );
}

/** Pick a municipality on the map or by name: does it vote on Sunday, and what has been written about it. */
export function MunicipalityFinder({
  coverage,
  phase,
  onShowRace,
}: {
  coverage: ElectionCoverage;
  phase: ElectionPhase;
  onShowRace: (slug: string) => void;
}) {
  const after = phase === "counting" || phase === "official";
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const inputId = useId();
  const q = normalizeName(query);
  const matches = useMemo(
    () =>
      q && normalizeName(picked ?? "") !== q
        ? ALL_NAMES.filter((m) => normalizeName(m).includes(q))
            .sort(
              (a, b) =>
                Number(!normalizeName(a).startsWith(q)) -
                Number(!normalizeName(b).startsWith(q)),
            )
            .slice(0, 6)
        : [],
    [q, picked],
  );

  const pick = (name: string) => {
    setPicked(name);
    setQuery(name);
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-12">
      <div className="min-w-0">
        <label htmlFor={inputId} className="text-2xl font-bold tracking-tight">
          {after ? "Kako je bilo v vaši občini?" : "Ali v vaši občini volite?"}
        </label>
        <p className="text-primary/65 mt-1 text-[15px] leading-snug">
          Vpišite občino ali jo izberite na zemljevidu.
        </p>
        <div className="relative mt-4">
          <Search className="text-primary/40 pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2" />
          <input
            id={inputId}
            type="search"
            autoComplete="off"
            placeholder="Npr. Kamnik"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && matches[0]) pick(matches[0]);
            }}
            className="bg-surface-light border-primary/15 focus:border-link placeholder:text-primary/45 h-12 w-full rounded-xl border pr-4 pl-11 text-base outline-none"
          />
        </div>
        {matches.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Zadetki">
            {matches.map((m) => (
              <li key={m}>
                <button
                  type="button"
                  onClick={() => pick(m)}
                  className="bg-primary/[0.06] hover:bg-primary/12 rounded-md px-2 py-1 text-sm"
                >
                  {m}
                </button>
              </li>
            ))}
          </ul>
        )}
        {q.length >= 2 && matches.length === 0 && !picked && (
          <p className="text-primary/60 mt-3 text-sm">
            Take občine ne najdemo.
          </p>
        )}
        <div className="mt-6">
          {picked ? (
            <Answer
              name={picked}
              coverage={coverage}
              phase={phase}
              onShowRace={onShowRace}
            />
          ) : (
            <p className="text-primary/60 text-[15px] leading-snug">
              V prvem krogu so župana izvolili v{" "}
              {FIRST_ROUND_FACTS.decidedMunicipalities} občinah. V{" "}
              {FIRST_ROUND_FACTS.runoffMunicipalities}{" "}
              {after
                ? `sta se v drugem krogu pomerila kandidata z največ glasovi. Volilo je dobrih ${pct(RUNOFF_TURNOUT_APPROX)} upravičencev.`
                : "se v drugem krogu pomerita dva kandidata z največ glasovi."}
            </p>
          )}
        </div>
      </div>
      <div className="min-w-0">
        <SloveniaMap races={coverage.races} picked={picked} onPick={pick} />
        <MapLegend races={coverage.races.length} />
      </div>
    </div>
  );
}
