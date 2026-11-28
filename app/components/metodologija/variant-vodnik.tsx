import { useEffect, useState } from "react";
import { Link, href } from "react-router";
import { ArrowRight, Plus } from "lucide-react";
import { BIAS_FILL, OutletLogo, outletHref } from "~/components/mediji/shared";
import { MIN_VOTES_FOR_VERDICT } from "~/lib/services/mediaLandscape";
import { formatSlovenianLongDate } from "~/lib/date";
import { cn } from "~/lib/utils";
import { BLINDSPOT_MIN_PERCENT, BLINDSPOT_MIN_RATED } from "~/utils/blindspots";
import { LAST_UPDATED, METHODOLOGY_FAQS, SCALE } from "./content";
import type { MethodologyData } from "./data";
import {
  CoverageExplorer,
  FoldDiagram,
  Prose,
  ReadersVsVidik,
  StudyList,
  contested,
  ratedByPosition,
  totalVotes,
} from "./shared";

const STEPS = [
  { id: "lestvica", label: "Lestvica in mediji" },
  { id: "viri", label: "Od kod ocene" },
  { id: "trak", label: "Iz ocen v trak" },
  { id: "spregledano", label: "Spregledane zgodbe" },
  { id: "bralci", label: "Glas bralcev" },
  { id: "vprasanja", label: "Vprašanja" },
] as const;

function useActiveStep() {
  const [active, setActive] = useState<string>(STEPS[0].id);
  useEffect(() => {
    const onScroll = () => {
      const line = window.innerHeight * 0.35;
      let current: string = STEPS[0].id;
      for (const s of STEPS) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= line) current = s.id;
      }
      setActive(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return active;
}

/** A: one guided read, from the scale to the bar under every story. */
export function VariantVodnik({ data }: { data: MethodologyData | null }) {
  const active = useActiveStep();
  const outlets = data?.outlets ?? [];
  const sorted = ratedByPosition(outlets);
  const unrated = sorted.filter((o) => !o.biasRating);
  const votes = totalVotes(outlets);
  const comparable = contested(outlets).length;

  return (
    <div className="mx-auto max-w-6xl px-1 pt-2 pb-32 md:pt-8">
      <header className="max-w-3xl">
        <h1 className="text-primary text-[2.1rem] leading-[1.05] font-bold tracking-tight text-balance md:text-6xl">
          Kako Vidik ocenjuje medije
        </h1>
        <p className="text-primary/75 mt-5 max-w-2xl text-lg leading-snug md:text-xl">
          Ocenimo medijsko hišo, ne posameznega članka. Iz ocen medijev, ki
          poročajo o isti zgodbi, izračunamo, katera stran jo pokriva in katera
          jo spregleda.
        </p>
        <p className="text-primary/55 mt-4 text-sm">
          Nazadnje posodobljeno {formatSlovenianLongDate(LAST_UPDATED)}
        </p>
      </header>

      <div className="mt-12 grid gap-10 md:mt-16 lg:grid-cols-[13rem_1fr] lg:gap-16">
        <nav aria-label="Na tej strani" className="hidden lg:block">
          <ol className="sticky top-32 space-y-0.5 text-sm">
            {STEPS.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className={cn(
                    "flex items-center gap-3 rounded-md py-1.5 font-medium transition-colors duration-200",
                    active === s.id
                      ? "text-primary"
                      : "text-primary/50 hover:text-primary/80",
                  )}
                >
                  <span
                    className={cn(
                      "h-px transition-[width,background-color] duration-300",
                      active === s.id ? "bg-primary w-6" : "bg-primary/30 w-3",
                    )}
                  />
                  {s.label}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="min-w-0 space-y-20 md:space-y-28">
          <section id="lestvica" className="scroll-mt-24">
            <SectionTitle>Pet stopenj, en medij na eni stopnji</SectionTitle>
            <Prose>
              <p>
                Vsaka medijska hiša na Vidiku ima eno oceno politične usmeritve.
                Ocena opisuje medij kot celoto, zato imajo vsi njegovi članki
                isto barvo.
              </p>
            </Prose>

            <ol className="mt-8 md:mt-10">
              {SCALE.map((s) => {
                const members = sorted.filter((o) => o.biasRating === s.key);
                return (
                  <li
                    key={s.key}
                    className="border-primary/10 grid gap-x-8 gap-y-3 border-t py-5 md:grid-cols-[15rem_1fr]"
                  >
                    <div>
                      <div className="flex items-center gap-3">
                        <span
                          aria-hidden
                          className={cn(
                            "h-6 w-2.5 rounded-sm",
                            BIAS_FILL[s.key],
                          )}
                        />
                        <h3 className="text-xl font-bold tracking-tight">
                          {s.label}
                        </h3>
                      </div>
                      <p className="text-primary/65 mt-2 text-sm leading-snug">
                        {s.description}
                      </p>
                    </div>
                    {members.length > 0 ? (
                      <ul className="flex flex-wrap content-start gap-1.5">
                        {members.map((o) => (
                          <li key={o.key}>
                            <Link
                              to={outletHref(o.key)}
                              className="hover:border-primary/30 border-primary/12 bg-surface-light flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm font-semibold transition-colors duration-200"
                            >
                              <OutletLogo
                                outlet={o}
                                className="size-6 rounded-full shadow-none"
                              />
                              {o.name}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-primary/50 text-sm">
                        {data ? "Trenutno noben medij." : ""}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
            {unrated.length > 0 && (
              <p className="text-primary/60 border-primary/10 border-t pt-5 text-sm leading-relaxed">
                <strong className="text-primary/80 font-semibold">
                  Brez ocene:
                </strong>{" "}
                {unrated.map((o) => o.name).join(", ")}. Njihovi članki se
                pojavljajo v zgodbah, pri izračunu pokritosti pa ne štejejo.
              </p>
            )}
          </section>

          <section id="viri" className="scroll-mt-24">
            <SectionTitle>Od kod ocene</SectionTitle>
            <Prose>
              <p>
                Večina ocen temelji na{" "}
                <strong>dveh znanstvenih raziskavah</strong> slovenskega
                medijskega prostora. Kjer raziskave medija ne pokrivajo ali se
                njihova lestvica ne preslika na našo, oceno določimo sami: na
                podlagi vzorca člankov in politične naklonjenosti lastnika.
              </p>
              <p>
                Ocene niso dokončne. Spremenimo jih, ko se medij spremeni ali ko
                dobimo boljše podatke.
              </p>
            </Prose>
            <StudyList className="border-primary/10 mt-8 border-y" />
          </section>

          <section id="trak" className="scroll-mt-24">
            <SectionTitle>Iz ocen v trak pod zgodbo</SectionTitle>
            <Prose>
              <p>
                Članke o istem dogodku samodejno združimo v zgodbo. Za trak pod
                zgodbo pet stopenj strnemo v tri strani in preštejemo, koliko
                člankov prihaja s katere.
              </p>
            </Prose>
            <FoldDiagram className="mt-8 max-w-xl" />

            {data?.balanced && (
              <div className="bg-surface-light shadow-vidik mt-12 rounded-2xl p-5 md:p-8">
                <p className="text-primary/60 mb-3 text-sm font-medium">
                  Preizkusi na resnični zgodbi. Klikni medij, da ga izločiš.
                </p>
                <CoverageExplorer story={data.balanced} outlets={outlets} />
                <p className="text-primary/55 mt-5 text-xs leading-relaxed">
                  Tu vsak medij šteje enkrat. Na strani zgodbe štejemo članke,
                  zato medij z več članki šteje večkrat.
                </p>
              </div>
            )}
          </section>

          <section id="spregledano" className="scroll-mt-24">
            <SectionTitle>Spregledane zgodbe</SectionTitle>
            <Prose>
              <p>
                Zgodba je <strong>spregledana na eni strani</strong>, ko ima
                vsaj {BLINDSPOT_MIN_RATED} članke ocenjenih medijev in ko vsaj{" "}
                {BLINDSPOT_MIN_PERCENT} % teh člankov prihaja z iste strani.
                Takšne zgodbe na naslovnici izpostavimo posebej, ker jih bralec
                ene strani verjetno ne bo videl.
              </p>
            </Prose>
            <RuleDiagram />
            {data?.blindspot && (
              <div className="bg-surface-light shadow-vidik mt-12 rounded-2xl p-5 md:p-8">
                <p className="text-primary/60 mb-3 text-sm font-medium">
                  Primer iz zadnjih {data.windowDays} dni
                </p>
                <CoverageExplorer story={data.blindspot} outlets={outlets} />
              </div>
            )}
          </section>

          <section id="bralci" className="scroll-mt-24">
            <SectionTitle>Glas bralcev</SectionTitle>
            <Prose>
              <p>
                Na profilu vsakega medija lahko glasuješ, kam ga uvrščaš ti.
                Glasovi ocene ne spremenijo samodejno, so pa javni: vsak vidi,
                ali se bralci z nami strinjajo.
                {votes > 0 && (
                  <>
                    {" "}
                    Doslej je bilo oddanih{" "}
                    <strong>{votes.toLocaleString("sl-SI")} glasov</strong>.
                  </>
                )}
              </p>
            </Prose>
            {data && (
              <div className="mt-8">
                <ReadersVsVidik outlets={outlets} limit={8} />
                {comparable > 8 && (
                  <p className="text-primary/60 mt-2 text-xs">
                    Prikazanih 8 medijev z največjim razkorakom od {comparable}{" "}
                    z vsaj {MIN_VOTES_FOR_VERDICT} glasovi.
                  </p>
                )}
              </div>
            )}
            <Link
              to={href("/mediji")}
              className="bg-primary text-primary-text mt-8 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-opacity duration-200 hover:opacity-85"
            >
              Izberi medij in glasuj
              <ArrowRight className="size-4" />
            </Link>
          </section>

          <section id="vprasanja" className="scroll-mt-24">
            <SectionTitle>Pogosta vprašanja</SectionTitle>
            <div className="border-primary/10 border-b">
              {METHODOLOGY_FAQS.map((f) => (
                <details
                  key={f.question}
                  className="group border-primary/10 border-t"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                    {f.question}
                    <Plus className="text-primary/50 size-5 shrink-0 transition-transform duration-300 group-open:rotate-45" />
                  </summary>
                  <p className="text-primary/75 max-w-[65ch] pb-5 leading-relaxed">
                    {f.answer}
                  </p>
                </details>
              ))}
            </div>
            <p className="text-primary/70 mt-6 text-sm">
              Misliš, da smo kakšen medij ocenili napačno?{" "}
              <Link
                to={href("/kontakt")}
                className="text-link font-semibold hover:underline"
              >
                Piši nam
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-primary mb-5 text-2xl leading-tight font-bold tracking-tight text-balance md:text-[2rem]">
      {children}
    </h2>
  );
}

/** 20 rated articles, 16 on one side: the 75 % threshold drawn out. */
function RuleDiagram() {
  const cells = Array.from({ length: 20 }, (_, i) =>
    i < 16 ? "left" : i < 18 ? "center" : "right",
  ) as ("left" | "center" | "right")[];
  return (
    <figure className="mt-8 max-w-xl">
      <div className="grid h-9 grid-cols-[repeat(20,minmax(0,1fr))] gap-[3px]">
        {cells.map((c, i) => (
          <span key={i} className={cn("rounded-[2px]", BIAS_FILL[c])} />
        ))}
      </div>
      <figcaption className="text-primary/65 mt-3 text-sm leading-snug">
        16 od 20 ocenjenih člankov (80 %) je z leve. Zgodba je{" "}
        <strong className="text-primary font-semibold">
          spregledana na desni
        </strong>
        .
      </figcaption>
    </figure>
  );
}
