import { Suspense } from "react";
import { Await, Link, href } from "react-router";
import { ArrowRight } from "lucide-react";
import { SectionHeading } from "~/components/category-section";
import { SIDE_FILL } from "~/components/mediji/shared";
import { useClientNow } from "~/components/render-clock";
import { cn } from "~/lib/utils";
import {
  PROMOTE_UNTIL,
  RACES,
  RUNOFF_MUNICIPALITIES,
  electionPhase,
  type ElectionPhase,
} from "~/lib/elections/lokalne2026";
import type {
  ElectionCoverage,
  SideCounts,
} from "~/lib/services/electionCoverage";
import { biggestSkew } from "./version-kdo-o-kom";
import {
  SIDES,
  SIDE_LABEL,
  SIDE_TEXT,
  naslovov,
  num,
  pct,
  sum,
} from "./shared";

const PAGE = href("/lokalne-volitve-2026");

/** True until the election page stops being promoted. */
export function useElectionPromoted() {
  return useClientNow() < Date.parse(PROMOTE_UNTIL);
}

const DESCRIPTION: Record<ElectionPhase, string> = {
  before: `Drugi krog za župana v nedeljo, 29. novembra, v ${RUNOFF_MUNICIPALITIES.length} občinah. Trakovi kažejo, kateri mediji pišejo o katerem kandidatu.`,
  voting: `Danes drugi krog za župana v ${RUNOFF_MUNICIPALITIES.length} občinah, volišča so odprta do 19. ure. Trakovi kažejo, kateri mediji pišejo o katerem kandidatu.`,
  counting:
    "Volišča so zaprta, glasovi se štejejo. Trakovi kažejo, kateri mediji so pisali o katerem kandidatu.",
  official:
    "Drugi krog je končan. Trakovi kažejo, kateri mediji so pisali o katerem kandidatu.",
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
      className="group bg-surface-light border-primary/10 hover:border-primary/25 flex flex-col rounded-xl border p-4 shadow-xs transition-colors md:p-5"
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
            <span className="text-primary/55 mt-0.5 block text-sm tabular-nums">
              {duel.firstRound[i] !== null
                ? `${pct(duel.firstRound[i]!)} v prvem krogu`
                : " "}
            </span>
          </span>
        ))}
      </span>
      <Mirror duel={duel} max={maxOf(duel)} className="mt-4 h-3.5" />
      <span className="text-primary/55 mt-2 grid grid-cols-2 gap-6 text-xs tabular-nums">
        {[0, 1].map((i) => (
          <span key={i} className={cn(i === 0 && "text-right")}>
            {duel.sides ? (
              <>
                {num(duel.sides[i].total)} {naslovov(duel.sides[i].total)}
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
        <span className="truncate text-right text-sm sm:text-[15px]">
          {duel.surnames[0]}
        </span>
        <Mirror
          duel={duel}
          max={maxOf(duel)}
          className={cn(thin && "opacity-40")}
        />
        <span className="truncate text-sm sm:text-[15px]">
          {duel.surnames[1]}
        </span>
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
        · dolžina: naslovi, ki kandidata omenijo · bledi: malo naslovov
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
      <>
        V {SIDE_LOCATIVE[skew.side]} medijih{" "}
        <span className={cn("font-semibold", SIDE_TEXT[skew.side])}>
          {skew.race.candidates[0].short} {num(skew.a)}
        </span>
        ,{" "}
        <span className={cn("font-semibold", SIDE_TEXT[skew.side])}>
          {skew.race.candidates[1].short} {num(skew.b)}
        </span>{" "}
        naslovov.
      </>
    ) : null;

  return (
    <div className="col-span-full grid gap-3 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-5">
      <Featured duel={featured} finding={finding} />
      <div className="bg-surface-light border-primary/10 flex flex-col rounded-xl border p-2 shadow-xs md:p-3">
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

const SIDE_LOCATIVE = {
  left: "levih",
  center: "sredinskih",
  right: "desnih",
} as const;

/**
 * Home-page section for the 2026 local elections. Renders the six urban
 * runoffs at once and draws the coverage bars when the streamed data lands.
 */
export function ElectionBanner({
  coverage,
}: {
  coverage: Promise<ElectionCoverage | null>;
}) {
  const now = useClientNow();
  if (now >= Date.parse(PROMOTE_UNTIL)) return null;
  const phase = electionPhase(new Date(now));

  return (
    <section aria-labelledby="lokalne-volitve-2026" className="contents">
      <SectionHeading
        id="lokalne-volitve-2026"
        title="Lokalne volitve 2026"
        description={DESCRIPTION[phase]}
        action={
          <Link
            to={PAGE}
            prefetch="intent"
            className="text-link inline-flex shrink-0 items-center gap-1 text-sm font-semibold whitespace-nowrap hover:underline"
          >
            Vse o volitvah
            <ArrowRight className="size-4" />
          </Link>
        }
      />
      <Suspense fallback={<Duels coverage={null} />}>
        <Await resolve={coverage} errorElement={<Duels coverage={null} />}>
          {(resolved) => <Duels coverage={resolved} />}
        </Await>
      </Suspense>
    </section>
  );
}
