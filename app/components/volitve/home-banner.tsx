import { Suspense } from "react";
import { Await, Link, href } from "react-router";
import { ArrowRight } from "lucide-react";
import { useClientNow } from "~/components/render-clock";
import { cn } from "~/lib/utils";
import {
  PROMOTE_UNTIL,
  RACES,
  RUNOFF_MUNICIPALITIES,
  electionPhase,
  type ElectionPhase,
} from "~/lib/elections/lokalne2026";
import type { ElectionCoverage } from "~/lib/services/electionCoverage";
import { num } from "./shared";

/** True until the election page stops being promoted. */
export function useElectionPromoted() {
  return useClientNow() < Date.parse(PROMOTE_UNTIL);
}

const TITLE: Record<ElectionPhase, string> = {
  before: "V nedeljo je drugi krog županskih volitev",
  voting: "Danes je drugi krog županskih volitev",
  counting: "Drugi krog županskih volitev: štejejo se glasovi",
  official: "Drugi krog županskih volitev",
};

const SUBTITLE: Record<ElectionPhase, string> = {
  before: `Volite v ${RUNOFF_MUNICIPALITIES.length} občinah, volišča so odprta od 7. do 19. ure. Številke povedo, kolikokrat so kandidata omenili v naslovih.`,
  voting: `Volite v ${RUNOFF_MUNICIPALITIES.length} občinah, volišča so odprta do 19. ure. Številke povedo, kolikokrat so kandidata omenili v naslovih.`,
  counting:
    "Volišča so zaprta. Poglejte, kako so mediji poročali o kandidatih.",
  official: "Poglejte, kako so mediji poročali o kandidatih.",
};

type Duel = {
  slug: string;
  municipality: string;
  a: string;
  b: string;
  /** Headlines naming A and B; null until coverage arrives. */
  counts: [number, number] | null;
};

function staticDuels(): Duel[] {
  return RACES.map((r) => ({
    slug: r.slug,
    municipality: r.municipality,
    a: r.candidates[0].short,
    b: r.candidates[1].short,
    counts: null,
  }));
}

function coverageDuels(coverage: ElectionCoverage | null): Duel[] {
  if (!coverage) return staticDuels();
  return coverage.races.map((r) => ({
    slug: r.slug,
    municipality: r.municipality,
    a: r.candidates[0].short,
    b: r.candidates[1].short,
    counts: [r.candidates[0].headlines, r.candidates[1].headlines],
  }));
}

function DuelTile({ duel }: { duel: Duel }) {
  const names: [string, number | null][] = [
    [duel.a, duel.counts?.[0] ?? null],
    [duel.b, duel.counts?.[1] ?? null],
  ];
  const lead = duel.counts ? Math.max(...duel.counts) : null;
  return (
    <Link
      to={`${href("/volitve")}#${duel.slug}`}
      prefetch="intent"
      className="group hover:bg-primary/[0.05] block w-[9.5rem] shrink-0 snap-start rounded-lg px-3 py-2 transition-colors md:w-auto"
    >
      <span className="group-hover:text-link block text-[15px] font-bold">
        {duel.municipality}
      </span>
      {names.map(([name, count]) => (
        <span
          key={name}
          className="mt-0.5 flex items-baseline justify-between gap-2 text-sm leading-snug"
        >
          <span className="truncate">{name}</span>
          <span
            className={cn(
              "text-xs tabular-nums",
              count !== null && count === lead
                ? "text-primary/80 font-semibold"
                : "text-primary/45",
            )}
          >
            {count !== null ? num(count) : "\u00a0"}
          </span>
        </span>
      ))}
    </Link>
  );
}

function DuelRow({ duels }: { duels: Duel[] }) {
  return (
    <div className="-mx-3 flex snap-x scroll-px-3 overflow-x-auto px-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:px-0 xl:grid-cols-6 [&::-webkit-scrollbar]:hidden">
      {duels.map((d) => (
        <DuelTile key={d.slug} duel={d} />
      ))}
    </div>
  );
}

/**
 * Home-page entry to /volitve while the 2026 local elections run. Renders
 * the six urban duels right away and fills in headline counts when the
 * streamed coverage arrives.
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
    <section
      aria-label="Lokalne volitve 2026"
      className="bg-surface-light shadow-vidik col-span-full overflow-hidden rounded-xl"
    >
      <div
        aria-hidden
        className="h-1 bg-[linear-gradient(to_right,#FA2D36_0_33.3%,#FEFFFF_33.3%_66.6%,#2D7EFF_66.6%)]"
      />
      <div className="grid gap-3 p-4 md:p-5 lg:grid-cols-[19rem_1fr] lg:items-center lg:gap-6">
        <div>
          <Link
            to={href("/volitve")}
            prefetch="intent"
            className="group inline-block"
          >
            <h2 className="group-hover:text-link text-xl leading-tight font-bold tracking-tight text-balance md:text-2xl">
              {TITLE[phase]}
            </h2>
          </Link>
          <p className="text-primary/65 mt-1.5 text-sm leading-snug">
            {SUBTITLE[phase]}
          </p>
          <Link
            to={href("/volitve")}
            prefetch="intent"
            className="text-link mt-2 inline-flex items-center gap-1 text-sm font-semibold hover:underline"
          >
            Lokalne volitve 2026
            <ArrowRight className="size-4" />
          </Link>
        </div>
        <Suspense fallback={<DuelRow duels={staticDuels()} />}>
          <Await
            resolve={coverage}
            errorElement={<DuelRow duels={staticDuels()} />}
          >
            {(resolved) => <DuelRow duels={coverageDuels(resolved)} />}
          </Await>
        </Suspense>
      </div>
    </section>
  );
}
