import { useState, type ReactNode } from "react";
import { Link, href } from "react-router";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import {
  BIAS_FILL,
  OutletLogo,
  VoteBar,
  outletHref,
  votesVerdict,
} from "~/components/mediji/shared";
import { formatSlovenianLongDate } from "~/lib/date";
import { cn } from "~/lib/utils";
import { BLINDSPOT_MIN_PERCENT, BLINDSPOT_MIN_RATED } from "~/utils/blindspots";
import { LAST_UPDATED, SCALE } from "./content";
import {
  RATING_POSITION,
  type MethodologyData,
  type MethodOutlet,
} from "./data";
import {
  CoverageExplorer,
  FoldDiagram,
  ReadersVsVidik,
  StudyList,
  ratedByPosition,
  ratingLabel,
  totalVotes,
} from "./shared";

/** C: the questions a doubtful reader actually asks, answered with evidence. */
export function VariantVprasanja({ data }: { data: MethodologyData | null }) {
  const outlets = data?.outlets ?? [];
  const votes = totalVotes(outlets);

  const questions: { id: string; q: string; a: ReactNode }[] = [
    {
      id: "moj-medij",
      q: "Kje je moj medij in zakaj tam?",
      a: (
        <>
          <P>
            Vsak medij ima eno oceno na petstopenjski lestvici, od leve do
            desne. Izberi ga in poglej, kam smo ga uvrstili mi in kam bralci.
          </P>
          {data && <OutletLookup outlets={outlets} />}
        </>
      ),
    },
    {
      id: "clanki",
      q: "Ali ocenjujete posamezne članke?",
      a: (
        <>
          <P>
            Ne. Ocenjujemo <strong>medijsko hišo kot celoto</strong>, zato imajo
            vsi članki istega medija isto barvo, ne glede na vsebino. Posamezen
            članek je lahko bolj ali manj uravnotežen od medija, ki ga je
            objavil.
          </P>
          <ol className="mt-6 space-y-3">
            {SCALE.map((s) => (
              <li key={s.key} className="flex gap-3">
                <span
                  aria-hidden
                  className={cn(
                    "mt-1 h-4 w-1.5 shrink-0 rounded-sm",
                    BIAS_FILL[s.key],
                  )}
                />
                <span className="text-[15px] leading-snug">
                  <strong className="font-semibold">{s.label}.</strong>{" "}
                  <span className="text-primary/70">{s.description}</span>
                </span>
              </li>
            ))}
          </ol>
        </>
      ),
    },
    {
      id: "kdo",
      q: "Kdo je določil ocene?",
      a: (
        <>
          <P>
            Kjer je mogoče, prevzamemo ugotovitve dveh znanstvenih raziskav
            slovenskega medijskega prostora. Raziskave pa ne pokrivajo vseh
            medijev in njihova lestvica se ne preslika vedno na našo. Te ocene
            smo določili sami, na podlagi vzorca člankov in politične
            naklonjenosti lastnika.
          </P>
          <StudyList className="border-primary/10 mt-6 border-y" />
        </>
      ),
    },
    {
      id: "trak",
      q: "Kako nastane barvni trak pod zgodbo?",
      a: (
        <>
          <P>
            Članke o istem dogodku samodejno združimo v zgodbo. Pet stopenj
            strnemo v tri strani in preštejemo, kolikšen delež člankov ocenjenih
            medijev prihaja s katere. Članki medijev brez ocene ne štejejo.
          </P>
          <FoldDiagram className="mt-6 max-w-md" />
          {data?.balanced && (
            <Panel>
              <CoverageExplorer story={data.balanced} outlets={outlets} />
              <p className="text-primary/55 mt-4 text-xs leading-relaxed">
                Klikni medij, da ga izločiš. Tu vsak medij šteje enkrat, na
                strani zgodbe pa štejemo vse njegove članke.
              </p>
            </Panel>
          )}
        </>
      ),
    },
    {
      id: "spregledano",
      q: "Kaj pomeni »spregledano na levi« ali »na desni«?",
      a: (
        <>
          <P>
            Da o zgodbi poroča skoraj samo ena stran. Pogoj: vsaj{" "}
            {BLINDSPOT_MIN_RATED} članki ocenjenih medijev in vsaj{" "}
            {BLINDSPOT_MIN_PERCENT} % z iste strani. Če bereš samo medije druge
            strani, za takšno zgodbo verjetno ne boš izvedel.
          </P>
          {data?.blindspot && (
            <Panel>
              <CoverageExplorer story={data.blindspot} outlets={outlets} />
            </Panel>
          )}
        </>
      ),
    },
    {
      id: "ne-strinjam",
      q: "Kaj, če se z oceno ne strinjam?",
      a: (
        <>
          <P>
            Glasuj na profilu medija. Glasovi ocene ne spremenijo samodejno, so
            pa javni: vsak vidi, koliko bralcev se z nami strinja.
            {votes > 0 && (
              <>
                {" "}
                Doslej je bilo oddanih{" "}
                <strong>{votes.toLocaleString("sl-SI")} glasov</strong>. Tu so
                mediji, pri katerih se bralci z nami najbolj razhajajo.
              </>
            )}
          </P>
          {data && (
            <ReadersVsVidik outlets={outlets} limit={6} className="mt-6" />
          )}
          <P className="mt-6">
            Če imaš dokaze, da je ocena napačna,{" "}
            <Link
              to={href("/kontakt")}
              className="text-link font-semibold hover:underline"
            >
              nam piši
            </Link>
            .
          </P>
        </>
      ),
    },
    {
      id: "cesa-ne",
      q: "Česa ocena ne pove?",
      a: (
        <ul className="divide-primary/10 border-primary/10 divide-y border-y">
          {[
            [
              "Ali je članek resničen.",
              "Ocena opisuje politično usmeritev, ne točnosti.",
            ],
            ["Ali je medij dober.", "Kakovosti novinarstva ne ocenjujemo."],
            [
              "Da je center pravilen.",
              "Sredina na lestvici ni merilo resnice, le položaj.",
            ],
            [
              "Kaj misli posamezen novinar.",
              "Rubrike in avtorji istega medija se lahko razlikujejo.",
            ],
          ].map(([head, body]) => (
            <li key={head} className="py-4">
              <span className="text-lg font-semibold">{head}</span>{" "}
              <span className="text-primary/70">{body}</span>
            </li>
          ))}
        </ul>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-6xl px-1 pt-2 pb-32 md:pt-8">
      <header className="max-w-4xl">
        <h1 className="text-primary text-[2.1rem] leading-[1.02] font-bold tracking-tight text-balance md:text-6xl">
          Lahko zaupaš barvam na Vidiku?
        </h1>
        <p className="text-primary/75 mt-5 max-w-2xl text-lg leading-snug md:text-xl">
          Pod vsako zgodbo je trak, ki pokaže, kdo o njej poroča. Tu je vse, kar
          stoji za njim: kdo ocenjuje medije, kako računamo in kje se lahko
          motimo.
        </p>
      </header>

      <nav aria-label="Vprašanja" className="mt-10">
        <ul className="flex flex-wrap gap-2">
          {questions.map((x) => (
            <li key={x.id}>
              <a
                href={`#${x.id}`}
                className="border-primary/15 hover:border-primary/40 hover:bg-primary/[0.04] inline-block rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors duration-200"
              >
                {x.q}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-16 md:mt-24">
        {questions.map((x) => (
          <section
            key={x.id}
            id={x.id}
            className="border-primary/12 grid scroll-mt-20 gap-6 border-t pt-8 pb-16 md:pb-24 lg:grid-cols-[5fr_7fr] lg:gap-16 lg:pt-10"
          >
            <h2 className="text-[1.65rem] leading-[1.1] font-bold tracking-tight text-balance md:text-4xl lg:sticky lg:top-24 lg:self-start">
              {x.q}
            </h2>
            <div className="min-w-0">{x.a}</div>
          </section>
        ))}
        <p className="text-primary/50 border-primary/12 border-t pt-6 text-sm">
          Metodologija posodobljena {formatSlovenianLongDate(LAST_UPDATED)}
        </p>
      </div>
    </div>
  );
}

function P({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "text-primary/80 [&_strong]:text-primary max-w-[62ch] text-[17px] leading-relaxed [&_strong]:font-semibold",
        className,
      )}
    >
      {children}
    </p>
  );
}

function Panel({ children }: { children: ReactNode }) {
  return (
    <div className="bg-surface-light shadow-vidik mt-8 rounded-2xl p-5 md:p-7">
      {children}
    </div>
  );
}

function OutletLookup({ outlets }: { outlets: MethodOutlet[] }) {
  const rated = ratedByPosition(outlets.filter((o) => o.biasRating));
  const byReach = [...rated].sort(
    (a, b) => (b.reachPercent ?? -1) - (a.reachPercent ?? -1),
  );
  const [key, setKey] = useState(byReach[0]?.key ?? "");
  const outlet = rated.find((o) => o.key === key);
  if (!outlet?.biasRating) return null;
  const verdict = votesVerdict(outlet);
  const pos = RATING_POSITION[outlet.biasRating];

  return (
    <div className="bg-surface-light shadow-vidik mt-6 rounded-2xl p-5 md:p-7">
      <label className="relative block">
        <span className="sr-only">Izberi medij</span>
        <select
          value={key}
          onChange={(e) => setKey(e.target.value)}
          className="border-primary/15 bg-surface hover:border-primary/35 w-full appearance-none rounded-xl border py-3 pr-10 pl-4 text-base font-semibold transition-colors"
        >
          {SCALE.map((s) => (
            <optgroup key={s.key} label={s.label}>
              {rated
                .filter((o) => o.biasRating === s.key)
                .map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <ChevronDown className="text-primary/50 pointer-events-none absolute top-1/2 right-3.5 size-5 -translate-y-1/2" />
      </label>

      <div className="mt-6 flex items-center gap-4">
        <OutletLogo outlet={outlet} className="size-12 rounded-xl" />
        <div className="min-w-0">
          <div className="text-2xl leading-tight font-bold tracking-tight">
            {ratingLabel(outlet.biasRating)}
          </div>
          {outlet.owner && (
            <div className="text-primary/60 text-sm">
              Lastnik: {outlet.owner}
            </div>
          )}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-5 items-start gap-1" aria-hidden>
        {SCALE.map((s) => (
          <div key={s.key}>
            <div
              className={cn(
                "rounded-sm transition-[height,opacity] duration-300",
                BIAS_FILL[s.key],
                RATING_POSITION[s.key] === pos ? "h-4" : "mt-1 h-2 opacity-35",
              )}
            />
            <div
              className={cn(
                "mt-1.5 text-[11px] leading-tight",
                RATING_POSITION[s.key] === pos
                  ? "font-semibold"
                  : "text-primary/50",
              )}
            >
              {s.label}
            </div>
          </div>
        ))}
      </div>

      <div className="border-primary/10 mt-6 border-t pt-5">
        <div className="flex items-center gap-3">
          <span className="text-primary/60 shrink-0 text-xs font-semibold">
            Glasovi bralcev
          </span>
          <VoteBar votes={outlet.votes} />
          <span className="text-primary/60 shrink-0 text-xs tabular-nums">
            {outlet.votes.total}
          </span>
        </div>
        <p className="mt-2 text-sm">{verdict.text}</p>
        <Link
          to={outletHref(outlet.key)}
          className="text-link mt-4 inline-flex items-center gap-1 text-sm font-semibold hover:underline"
        >
          Glasuj na profilu medija {outlet.name}
          <ArrowUpRight className="size-4" />
        </Link>
      </div>
    </div>
  );
}
