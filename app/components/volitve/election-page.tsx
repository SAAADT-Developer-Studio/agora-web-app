import { useCallback, useEffect, useState } from "react";
import { cn } from "~/lib/utils";
import type { ElectionCoverage } from "~/lib/services/electionCoverage";
import type { ElectionPhase } from "~/lib/elections/lokalne2026";
import { Campaign } from "./campaign";
import { MunicipalityFinder } from "./municipality-map";
import { Races } from "./races";
import { MethodNote, ResultsLink, phaseLine } from "./shared";

const STEPS: { date: string; label: string; key: string }[] = [
  { key: "r1", date: "15. 11.", label: "Prvi krog" },
  { key: "early", date: "24.–26. 11.", label: "Predčasno glasovanje" },
  { key: "silence", date: "27. 11.", label: "Konec kampanje, volilni molk" },
  { key: "r2", date: "29. 11.", label: "Drugi krog, 7.00–19.00" },
  { key: "post", date: "30. 11.", label: "Štetje glasovnic po pošti" },
  { key: "official", date: "do 9. 12.", label: "Uradni izidi" },
];

const CURRENT_STEP: Record<ElectionPhase, string> = {
  before: "silence",
  voting: "r2",
  // Postal ballots were counted on 30 Nov; what is left is the official result.
  counting: "official",
  official: "official",
};

function Steps({ phase }: { phase: ElectionPhase }) {
  const currentIndex = STEPS.findIndex((s) => s.key === CURRENT_STEP[phase]);
  return (
    <ol className="grid gap-0 sm:grid-cols-3 lg:grid-cols-6">
      {STEPS.map((step, i) => (
        <li
          key={step.key}
          aria-current={i === currentIndex ? "step" : undefined}
          className={cn(
            "border-primary/12 border-l-2 py-2 pl-3 sm:border-t-2 sm:border-l-0 sm:pt-3 sm:pl-0",
            i < currentIndex && "text-primary/45",
            i === currentIndex && "border-primary",
          )}
        >
          <div className="text-sm font-semibold tabular-nums">{step.date}</div>
          <div className="text-[15px] leading-snug">{step.label}</div>
        </li>
      ))}
    </ol>
  );
}

export function ElectionPage({
  coverage,
  phase,
  today,
}: {
  coverage: ElectionCoverage;
  phase: ElectionPhase;
  today: string;
}) {
  const [race, setRace] = useState(coverage.races[0].slug);

  const showRace = useCallback((slug: string) => {
    setRace(slug);
    window.history.replaceState(window.history.state, "", `#${slug}`);
    document
      .getElementById("dvoboji")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const pickTab = useCallback((slug: string) => {
    setRace(slug);
    window.history.replaceState(window.history.state, "", `#${slug}`);
  }, []);

  // Links from the home page land on /lokalne-volitve-2026#maribor.
  useEffect(() => {
    const slug = window.location.hash.slice(1);
    if (coverage.races.some((r) => r.slug === slug)) {
      setRace(slug);
      document.getElementById("dvoboji")?.scrollIntoView({ block: "start" });
    }
  }, [coverage.races]);

  return (
    <div>
      <header>
        <h1 className="text-[2.1rem] leading-[1.02] font-bold tracking-tight text-balance md:text-6xl">
          Lokalne volitve 2026: drugi krog
        </h1>
        <p className="text-primary/75 mt-4 max-w-2xl text-lg leading-snug">
          {phaseLine(phase)}{" "}
          {phase === "counting" || phase === "official"
            ? "Kdo je zmagal v vaši občini in mestnih občinah ter kako so o kandidatih pisali levi, sredinski in desni mediji."
            : "Kje volite, kdo se pomeri v mestnih občinah in kako o kandidatih pišejo levi, sredinski in desni mediji."}
        </p>
        {phase !== "before" && <ResultsLink className="mt-3" />}
      </header>

      <section className="mt-10 md:mt-14" aria-label="Časovnica">
        <Steps phase={phase} />
      </section>

      <section className="mt-14 md:mt-20">
        <MunicipalityFinder
          coverage={coverage}
          phase={phase}
          onShowRace={showRace}
        />
      </section>

      <section className="mt-20 md:mt-28">
        <Campaign coverage={coverage} today={today} onSelectRace={showRace} />
      </section>

      <section id="dvoboji" className="mt-20 scroll-mt-20 md:mt-28">
        <Races coverage={coverage} selected={race} onSelect={pickTab} />
      </section>

      <div className="mt-16">
        <MethodNote since={coverage.since} />
      </div>
    </div>
  );
}
