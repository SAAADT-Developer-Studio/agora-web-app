import { Suspense, useId } from "react";
import { Await, Link, href } from "react-router";
import { ArrowRight, Check, ChevronDown } from "lucide-react";
import { useLocalStorage } from "~/hooks/use-local-storage";
import { SIDE_FILL } from "~/components/mediji/shared";
import { useClientNow } from "~/components/render-clock";
import { cn } from "~/lib/utils";
import {
  PROMOTE_UNTIL,
  RACES,
  FIRST_ROUND_FACTS,
  RUNOFF_MUNICIPALITIES,
  electionPhase,
  type ElectionPhase,
  type RunoffResult,
} from "~/lib/elections/lokalne2026";
import type {
  ElectionCoverage,
  SideCounts,
} from "~/lib/services/electionCoverage";
import { SkewSentence, biggestSkew } from "./race";
import {
  CandidateNote,
  SIDES,
  SIDE_LABEL,
  clankov,
  num,
  pctFine,
  sum,
} from "./shared";

const PAGE = href("/lokalne-volitve-2026");

/** True until the election page stops being promoted. */
export function useElectionPromoted() {
  return useClientNow() < Date.parse(PROMOTE_UNTIL);
}

const STATUS: Record<ElectionPhase, string> = {
  before: `Drugi krog za župana v nedeljo, 29. novembra, v ${RUNOFF_MUNICIPALITIES.length} občinah`,
  voting: `Danes drugi krog za župana v ${RUNOFF_MUNICIPALITIES.length} občinah, volišča do 19. ure`,
  counting: `Drugi krog je končan, znani so vsi župani v ${FIRST_ROUND_FACTS.decidedMunicipalities + RUNOFF_MUNICIPALITIES.length} občinah`,
  official: "Drugi krog županskih volitev je končan",
};

/** Below this many headlines a race's bars say little; they are dimmed. */
const THIN = 10;

type Side = { counts: SideCounts; total: number };

type Duel = {
  slug: string;
  municipality: string;
  names: [string, string];
  surnames: [string, string];
  firstRound: [number | null, number | null];
  result: RunoffResult | null;
  /** Null until coverage arrives. */
  sides: [Side, Side] | null;
};

function toDuels(coverage: ElectionCoverage | null): Duel[] {
  return RACES.map((race) => {
    const covered = coverage?.races.find((r) => r.slug === race.slug);
    const [A, B] = race.candidates;
    return {
      slug: race.slug,
      municipality: race.municipality,
      names: [A.name, B.name],
      surnames: [A.short, B.short],
      firstRound: [A.firstRound, B.firstRound],
      result: race.result,
      sides: covered
        ? [
            {
              counts: covered.candidates[0].bySide,
              total: covered.candidates[0].headlines,
            },
            {
              counts: covered.candidates[1].bySide,
              total: covered.candidates[1].headlines,
            },
          ]
        : null,
    };
  });
}

/** One half of the mirror: a side-coloured bar growing away from the centre. */
function Half({
  side,
  max,
  toward,
}: {
  side: Side | null;
  max: number;
  toward: "left" | "right";
}) {
  const total = side ? sum(side.counts) : 0;
  return (
    <span
      className={cn(
        "flex h-full min-w-0 flex-1",
        toward === "left" ? "justify-end" : "justify-start",
      )}
    >
      {side && total > 0 && (
        <span
          className={cn(
            "flex h-full overflow-hidden transition-[width] duration-700 ease-out",
            toward === "left" ? "rounded-l-full" : "rounded-r-full",
          )}
          style={{ width: `${(side.total / max) * 100}%` }}
        >
          {SIDES.map((s) =>
            side.counts[s] > 0 ? (
              <span
                key={s}
                className={cn("h-full", SIDE_FILL[s])}
                style={{ width: `${(side.counts[s] / total) * 100}%` }}
              />
            ) : null,
          )}
        </span>
      )}
    </span>
  );
}

/** Candidate A's headlines grow left from the centre, B's grow right. */
function Mirror({
  duel,
  max,
  className,
}: {
  duel: Duel;
  max: number;
  className?: string;
}) {
  const label = duel.sides
    ? duel.surnames
        .map(
          (name, i) =>
            `${name}: ${SIDES.map((s) => `${SIDE_LABEL[s].toLowerCase()} ${duel.sides![i].counts[s]}`).join(", ")}`,
        )
        .join("; ")
    : undefined;
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      className={cn(
        "bg-primary/[0.07] relative flex h-2.5 items-stretch rounded-full",
        className,
      )}
    >
      <Half side={duel.sides?.[0] ?? null} max={max} toward="left" />
      <span className="bg-primary/50 relative z-10 -my-1 w-0.5 shrink-0 rounded-full" />
      <Half side={duel.sides?.[1] ?? null} max={max} toward="right" />
    </span>
  );
}

function maxOf(duel: Duel) {
  return duel.sides ? Math.max(1, duel.sides[0].total, duel.sides[1].total) : 1;
}

function Featured({ duel, finding }: { duel: Duel; finding: React.ReactNode }) {
  return (
    <Link
      to={`${PAGE}#${duel.slug}`}
      prefetch="intent"
      className="group hover:bg-primary/[0.03] flex flex-col p-4 transition-colors md:p-5"
    >
      <span className="group-hover:text-link text-2xl font-bold tracking-tight transition-colors">
        {duel.municipality}
      </span>
      <span className="mt-4 grid grid-cols-2 gap-6">
        {duel.names.map((name, i) => (
          <span key={name} className={cn(i === 0 && "text-right")}>
            <span className="block text-[17px] leading-tight font-semibold">
              {name}
            </span>
            <CandidateNote
              result={duel.result}
              index={i}
              firstRound={duel.firstRound[i]}
              className="text-primary/55 mt-0.5 block text-sm tabular-nums"
            />
          </span>
        ))}
      </span>
      <Mirror duel={duel} max={maxOf(duel)} className="mt-4 h-3.5" />
      <span className="text-primary/55 mt-2 grid grid-cols-2 gap-6 text-xs tabular-nums">
        {[0, 1].map((i) => (
          <span key={i} className={cn(i === 0 && "text-right")}>
            {duel.sides ? (
              <>
                {num(duel.sides[i].total)} {clankov(duel.sides[i].total)}
              </>
            ) : (
              " "
            )}
          </span>
        ))}
      </span>
      {finding && (
        <span className="border-primary/10 mt-auto block border-t pt-3 text-[15px] leading-snug">
          {finding}
        </span>
      )}
    </Link>
  );
}

/** A surname in a row; once the runoff is decided, the winner is marked. */
function Name({ duel, index }: { duel: Duel; index: 0 | 1 }) {
  const result = duel.result;
  const won = result?.winner === index;
  const share = result?.shares?.[index];
  return (
    <span
      className={cn(
        "flex min-w-0 items-center gap-1 text-sm sm:text-[15px]",
        index === 0 && "flex-row-reverse",
        result && !won && "text-primary/55",
        won && "font-semibold",
      )}
    >
      {won && <Check className="text-vidikgreen size-4 shrink-0" />}
      <span className="truncate">{duel.surnames[index]}</span>
      {share !== undefined && (
        <span className="text-primary/55 hidden shrink-0 text-xs font-normal tabular-nums lg:inline">
          {pctFine(share)}
        </span>
      )}
    </span>
  );
}

function Row({ duel }: { duel: Duel }) {
  const total = duel.sides ? duel.sides[0].total + duel.sides[1].total : null;
  const thin = total !== null && total < THIN;
  return (
    <li>
      <Link
        to={`${PAGE}#${duel.slug}`}
        prefetch="intent"
        className="group hover:bg-primary/[0.04] grid grid-cols-[5.25rem_minmax(0,1fr)_minmax(4rem,6rem)_minmax(0,1fr)] items-center gap-x-2 rounded-lg px-2 py-2.5 transition-colors sm:grid-cols-[6.5rem_minmax(0,1fr)_minmax(5rem,10rem)_minmax(0,1fr)] sm:gap-x-3"
      >
        <span className="group-hover:text-link truncate text-sm font-bold transition-colors sm:text-base">
          {duel.municipality}
        </span>
        <Name duel={duel} index={0} />
        <Mirror
          duel={duel}
          max={maxOf(duel)}
          className={cn(thin && "opacity-40")}
        />
        <Name duel={duel} index={1} />
      </Link>
    </li>
  );
}

function Legend() {
  return (
    <span className="text-primary/55 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      {SIDES.map((s) => (
        <span key={s} className="inline-flex items-center gap-1.5">
          <span className={cn("size-2 rounded-full", SIDE_FILL[s])} />
          {SIDE_LABEL[s].toLowerCase()} mediji
        </span>
      ))}
      <span>
        · dolžina: članki z imenom kandidata v naslovu · bledi: malo člankov
      </span>
    </span>
  );
}

function Duels({ coverage }: { coverage: ElectionCoverage | null }) {
  const duels = toDuels(coverage);
  const [featured, ...rest] = duels;
  const skew = coverage ? biggestSkew(coverage.races) : null;
  const finding =
    skew && skew.race.slug === featured.slug ? (
      <SkewSentence skew={skew} />
    ) : null;

  return (
    <div className="divide-primary/10 grid divide-y md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:divide-x md:divide-y-0">
      <Featured duel={featured} finding={finding} />
      <div className="flex flex-col p-2 md:p-3">
        <ul className="divide-primary/8 divide-y">
          {rest.map((d) => (
            <Row key={d.slug} duel={d} />
          ))}
        </ul>
        <div className="mt-auto px-2 pt-2 pb-1">
          <Legend />
        </div>
      </div>
    </div>
  );
}

/**
 * Home-page entry to the 2026 local elections: a one-line bar that expands
 * in place to the six urban runoffs. The open state is remembered per
 * browser. Coverage streams in, so the bars fill once it lands.
 */
export function ElectionBanner({
  coverage,
}: {
  coverage: Promise<ElectionCoverage | null>;
}) {
  const now = useClientNow();
  const [open, setOpen] = useLocalStorage("vidik:volitve-2026:open", false);
  const panelId = useId();
  if (now >= Date.parse(PROMOTE_UNTIL)) return null;
  const phase = electionPhase(new Date(now));

  return (
    <section
      aria-label="Lokalne volitve 2026"
      className="bg-surface-light border-primary/10 col-span-full overflow-hidden rounded-xl border shadow-xs"
    >
      <div className="flex items-center gap-3 py-2 pr-2 pl-4 md:pl-5">
        <Link
          to={PAGE}
          prefetch="intent"
          className="group flex min-w-0 flex-1 flex-col py-1 md:flex-row md:items-baseline md:gap-3"
        >
          <span className="group-hover:text-link shrink-0 font-bold transition-colors md:text-lg">
            Lokalne volitve 2026
          </span>
          <span className="text-primary/60 line-clamp-2 text-sm leading-snug md:truncate">
            {STATUS[phase]}
          </span>
        </Link>
        <Link
          to={PAGE}
          prefetch="intent"
          className="text-link hidden shrink-0 items-center gap-1 px-2 text-sm font-semibold whitespace-nowrap hover:underline sm:inline-flex"
        >
          Vse o volitvah
          <ArrowRight className="size-4" />
        </Link>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls={panelId}
          className="hover:bg-primary/[0.06] text-primary/80 inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-semibold transition-colors"
        >
          <span className="hidden sm:inline">
            {open ? "Skrij dvoboje" : "Dvoboji"}
          </span>
          <span className="sr-only sm:hidden">
            {open ? "Skrij dvoboje" : "Pokaži dvoboje"}
          </span>
          <ChevronDown
            className={cn(
              "size-4 transition-transform duration-300",
              open && "rotate-180",
            )}
          />
        </button>
      </div>
      <div
        id={panelId}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="border-primary/10 border-t">
            <Suspense fallback={<Duels coverage={null} />}>
              <Await
                resolve={coverage}
                errorElement={<Duels coverage={null} />}
              >
                {(resolved) => <Duels coverage={resolved} />}
              </Await>
            </Suspense>
          </div>
        </div>
      </div>
    </section>
  );
}
