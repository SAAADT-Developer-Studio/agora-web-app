import { useId, useMemo, useState } from "react";
import { Check, Search } from "lucide-react";
import { cn } from "~/lib/utils";
import type { ElectionCoverage } from "~/lib/services/electionCoverage";
import {
  DECIDED_URBAN,
  FIRST_ROUND_FACTS,
  RUNOFF_MUNICIPALITIES,
  normalizeName,
  type ElectionPhase,
} from "~/lib/elections/lokalne2026";
import { RaceCompact, maxHeadlines } from "./race";
import {
  MethodNote,
  ResultsLink,
  SideLegend,
  StoryRow,
  pct,
  phaseLine,
} from "./shared";

const RACE_NAMES = new Set([
  "Ljubljana",
  "Maribor",
  "Koper",
  "Kranj",
  "Nova Gorica",
  "Ptuj",
]);

function MunicipalityFinder() {
  const [query, setQuery] = useState("");
  const inputId = useId();
  const q = normalizeName(query);
  const matches = useMemo(
    () =>
      q
        ? RUNOFF_MUNICIPALITIES.filter((m) => normalizeName(m).includes(q))
        : [],
    [q],
  );
  const exact = matches.find((m) => normalizeName(m) === q);

  let answer: React.ReactNode = null;
  if (q.length >= 2) {
    if (exact || matches.length === 1) {
      const name = exact ?? matches[0];
      answer = (
        <p className="flex items-start gap-2 text-lg font-semibold">
          <Check className="text-vidikgreen mt-1 size-5 shrink-0" />
          <span>
            Da. V občini {name} v nedeljo volite župana v drugem krogu.
          </span>
        </p>
      );
    } else if (matches.length === 0) {
      answer = (
        <p className="text-primary/80 text-lg">
          Te občine ni med 45 z drugim krogom. Če je ime pravilno, so župana
          izvolili že v prvem krogu in v nedeljo ne volite.
        </p>
      );
    }
  }

  return (
    <div>
      <label htmlFor={inputId} className="text-lg font-semibold">
        Ali v vaši občini v nedeljo volite?
      </label>
      <div className="relative mt-3 max-w-md">
        <Search className="text-primary/40 pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2" />
        <input
          id={inputId}
          type="search"
          autoComplete="off"
          placeholder="Vpišite občino"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="bg-surface-light border-primary/15 focus:border-link placeholder:text-primary/45 h-12 w-full rounded-xl border pr-4 pl-11 text-base outline-none"
        />
      </div>
      <div className="mt-4 min-h-7" aria-live="polite">
        {answer}
      </div>
      <ul
        className="mt-4 flex flex-wrap gap-1.5"
        aria-label="Občine z drugim krogom"
      >
        {RUNOFF_MUNICIPALITIES.map((m) => {
          const hit = q.length > 0 && matches.includes(m);
          return (
            <li key={m}>
              <button
                type="button"
                onClick={() => setQuery(m)}
                className={cn(
                  "rounded-md px-2 py-1 text-sm transition-colors",
                  hit
                    ? "bg-primary text-primary-text font-semibold"
                    : "bg-primary/[0.06] hover:bg-primary/12",
                  q.length > 0 && !hit && "opacity-45",
                  RACE_NAMES.has(m) && "font-semibold",
                )}
              >
                {m}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const STEPS: { date: string; label: string; key: string }[] = [
  { key: "r1", date: "15. 11.", label: "Prvi krog" },
  { key: "early", date: "24.–26. 11.", label: "Predčasno glasovanje" },
  { key: "silence", date: "27. 11.", label: "Konec kampanje, volilni molk" },
  { key: "r2", date: "29. 11.", label: "Drugi krog, 7.00–19.00" },
  { key: "post", date: "30. 11.", label: "Štetje glasovnic po pošti" },
  { key: "official", date: "do 9. 12.", label: "Uradni izidi" },
];

function currentStep(phase: ElectionPhase) {
  switch (phase) {
    case "before":
      return "silence";
    case "voting":
      return "r2";
    case "counting":
      return "post";
    case "official":
      return "official";
  }
}

function Steps({ phase }: { phase: ElectionPhase }) {
  const current = currentStep(phase);
  const currentIndex = STEPS.findIndex((s) => s.key === current);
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

export function VersionVodnik({
  coverage,
  phase,
}: {
  coverage: ElectionCoverage;
  phase: ElectionPhase;
}) {
  const max = maxHeadlines(coverage.races);
  return (
    <div>
      <header>
        <h1 className="text-[2.1rem] leading-[1.02] font-bold tracking-tight text-balance md:text-6xl">
          Drugi krog županskih volitev
        </h1>
        <p className="text-primary/75 mt-4 max-w-2xl text-lg leading-snug">
          {phaseLine(phase)} V prvem krogu so župana izvolili v{" "}
          {FIRST_ROUND_FACTS.decidedMunicipalities} občinah, v{" "}
          {FIRST_ROUND_FACTS.runoffMunicipalities} pa se v drugem krogu pomerita
          dva najuspešnejša kandidata. Volilna udeležba je bila približno{" "}
          {pct(FIRST_ROUND_FACTS.turnoutApprox)}.
        </p>
        {phase !== "before" && <ResultsLink className="mt-3" />}
      </header>

      <section className="mt-10 md:mt-14">
        <Steps phase={phase} />
      </section>

      <section className="bg-surface-light shadow-vidik mt-10 rounded-2xl p-5 md:mt-14 md:p-8">
        <MunicipalityFinder />
      </section>

      <section className="mt-16 md:mt-20">
        <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
          <div>
            <h2 className="text-3xl font-bold tracking-tight">
              Šest mestnih dvobojev
            </h2>
            <p className="text-primary/70 mt-2 max-w-2xl leading-snug">
              Koliko naslovov je posamezen kandidat dobil od začetka kampanje in
              na kateri strani spektra so izšli. Odstotek ob imenu je izid
              prvega kroga, kjer je bil objavljen končni izid.
            </p>
          </div>
          <SideLegend />
        </div>
        <div className="divide-primary/10 [&>*]:border-primary/10 mt-4 grid md:grid-cols-2 md:gap-x-12 [&>*]:border-t">
          {coverage.races.map((race) => (
            <RaceCompact
              key={race.slug}
              race={race}
              max={max}
              className="scroll-mt-24"
            />
          ))}
        </div>
        <p className="text-primary/60 mt-4 text-sm">
          Že v prvem krogu izvoljeni:{" "}
          {DECIDED_URBAN.map((d) => `${d.mayor} (${d.municipality})`).join(
            ", ",
          )}
          .
        </p>
      </section>

      <section className="mt-16 md:mt-20">
        <h2 className="text-3xl font-bold tracking-tight">
          O čem so pisali mediji
        </h2>
        <p className="text-primary/70 mt-2 max-w-2xl leading-snug">
          Volilne zgodbe, o katerih je pisalo največ medijev. Barvni trak
          pokaže, kako se poročanje deli med levimi, sredinskimi in desnimi
          mediji.
        </p>
        <div className="divide-primary/8 [&>*]:md:border-primary/8 mt-4 grid divide-y md:grid-cols-2 md:gap-x-12 md:divide-y-0 [&>*]:md:border-b">
          {coverage.stories.slice(0, 12).map((s) => (
            <StoryRow key={s.id} story={s} />
          ))}
        </div>
      </section>

      <div className="mt-16">
        <MethodNote since={coverage.since} />
      </div>
    </div>
  );
}
