import { useState } from "react";
import { Link, href } from "react-router";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import {
  BIAS_FILL,
  OutletLogo,
  VoteBar,
  formatPercent,
  outletHref,
  votesVerdict,
} from "~/components/mediji/shared";
import { BiasBar } from "~/components/story-meta";
import { formatSlovenianLongDate } from "~/lib/date";
import { cn } from "~/lib/utils";
import { BLINDSPOT_MIN_PERCENT, BLINDSPOT_MIN_RATED } from "~/utils/blindspots";
import { LAST_UPDATED, METHODOLOGY_FAQS, SCALE } from "./content";
import {
  RATING_POSITION,
  distributionOf,
  readerPosition,
  type MethodOutlet,
  type MethodologyData,
} from "./data";
import {
  FoldDiagram,
  ReadersVsVidik,
  StudyList,
  ratedByPosition,
  ratingLabel,
} from "./shared";

/** B: the whole landscape first; the method explains what you're looking at. */
export function VariantAtlas({ data }: { data: MethodologyData | null }) {
  const outlets = data?.outlets ?? [];
  const sorted = ratedByPosition(outlets);
  const unrated = sorted.filter((o) => !o.biasRating);
  const [selectedKey, setSelectedKey] = useState<string | null>(
    () =>
      [...outlets]
        .filter((o) => o.biasRating)
        .sort((a, b) => (b.reachPercent ?? -1) - (a.reachPercent ?? -1))[0]
        ?.key ?? null,
  );
  const selected = outlets.find((o) => o.key === selectedKey) ?? null;

  return (
    <div className="mx-auto max-w-6xl px-1 pt-2 pb-32 md:pt-8">
      <header className="grid gap-4 md:grid-cols-[1fr_22rem] md:items-end md:gap-12">
        <h1 className="text-primary text-[2.1rem] leading-[1.02] font-bold tracking-tight text-balance md:text-6xl">
          Kje stoji kateri medij
        </h1>
        <p className="text-primary/70 text-[15px] leading-snug md:pb-1.5 md:text-base">
          Vsak slovenski medij na Vidiku ima eno oceno politične usmeritve. Iz
          teh ocen nastane trak pod vsako zgodbo. Izberi medij in poglej, ali se
          bralci z nami strinjajo.
        </p>
      </header>

      {data ? (
        <section aria-label="Mediji po oceni" className="mt-10 md:mt-14">
          <div className="grid gap-x-5 gap-y-10 md:grid-cols-5">
            {SCALE.map((s) => {
              const members = sorted.filter((o) => o.biasRating === s.key);
              return (
                <div key={s.key} className="min-w-0">
                  <div className={cn("h-2 rounded-full", BIAS_FILL[s.key])} />
                  <div className="mt-3 mb-3 flex items-baseline justify-between gap-2">
                    <h2 className="text-lg font-bold tracking-tight">
                      {s.label}
                    </h2>
                    <span className="text-primary/50 text-sm tabular-nums">
                      {members.length}
                    </span>
                  </div>
                  <p className="text-primary/60 mb-4 text-[13px] leading-snug md:min-h-[5.2rem]">
                    {s.description}
                  </p>
                  <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-1">
                    {members.map((o) => (
                      <li key={o.key} className="contents">
                        <OutletTile
                          outlet={o}
                          selected={o.key === selectedKey}
                          onSelect={() => setSelectedKey(o.key)}
                        />
                        {o.key === selectedKey && (
                          <div className="col-span-full md:hidden">
                            <OutletDetail outlet={o} />
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>

          {selected?.biasRating && (
            <div className="mt-8 hidden md:block">
              <OutletDetail outlet={selected} />
            </div>
          )}

          {unrated.length > 0 && (
            <p className="text-primary/60 mt-6 text-sm">
              Brez ocene: {unrated.map((o) => o.name).join(", ")}. Pri izračunu
              pokritosti ne štejejo.
            </p>
          )}
        </section>
      ) : (
        <FoldDiagram className="mt-12 max-w-2xl" />
      )}

      {data && (
        <section className="mt-24 grid gap-8 md:mt-32 lg:grid-cols-[20rem_1fr] lg:gap-16">
          <div>
            <h2 className="text-2xl leading-tight font-bold tracking-tight text-balance md:text-[2rem]">
              Kje se bralci ne strinjajo z nami
            </h2>
            <p className="text-primary/70 mt-4 leading-relaxed">
              Na profilu medija lahko vsak glasuje, kam ga uvršča. Glasovi ocene
              ne spremenijo samodejno, so pa javni. Na vrhu so mediji, pri
              katerih je razkorak največji.
            </p>
            <Link
              to={href("/mediji")}
              className="text-link mt-5 inline-flex items-center gap-1.5 text-sm font-semibold hover:underline"
            >
              Glasuj za medij
              <ArrowRight className="size-4" />
            </Link>
          </div>
          <ReadersVsVidik outlets={outlets} />
        </section>
      )}

      <section className="mt-24 md:mt-32">
        <h2 className="max-w-2xl text-2xl leading-tight font-bold tracking-tight text-balance md:text-[2rem]">
          Kako iz ocen nastane trak pod zgodbo
        </h2>
        <div className="divide-primary/10 border-primary/10 mt-8 grid border-y md:grid-cols-3 md:divide-x">
          <div className="py-6 md:pr-8">
            <h3 className="font-semibold">Pet stopenj, tri strani</h3>
            <p className="text-primary/70 mt-2 mb-6 text-sm leading-relaxed">
              Center leva šteje k levi, center desna k desni.
            </p>
            <FoldDiagram />
          </div>
          <div className="border-primary/10 border-t py-6 md:border-t-0 md:px-8">
            <h3 className="font-semibold">Štejemo članke</h3>
            <p className="text-primary/70 mt-2 mb-6 text-sm leading-relaxed">
              Trak pove, kolikšen delež člankov o zgodbi so objavili levi,
              sredinski in desni mediji. Članki medijev brez ocene ne štejejo.
            </p>
            {data?.balanced && (
              <ExampleBar
                title={data.balanced.title}
                id={data.balanced.id}
                outletKeys={data.balanced.outlets}
                outlets={outlets}
              />
            )}
          </div>
          <div className="border-primary/10 border-t py-6 md:border-t-0 md:pl-8">
            <h3 className="font-semibold">Spregledano na eni strani</h3>
            <p className="text-primary/70 mt-2 mb-6 text-sm leading-relaxed">
              Ko ima zgodba vsaj {BLINDSPOT_MIN_RATED} ocenjene članke in vsaj{" "}
              {BLINDSPOT_MIN_PERCENT} % jih pride z ene strani, jo druga stran
              spregleda.
            </p>
            {data?.blindspot && (
              <ExampleBar
                title={data.blindspot.title}
                id={data.blindspot.id}
                outletKeys={data.blindspot.outlets}
                outlets={outlets}
                note={
                  data.blindspot.side === "left"
                    ? "Spregledano na desni"
                    : "Spregledano na levi"
                }
              />
            )}
          </div>
        </div>
      </section>

      <section className="mt-24 grid gap-8 md:mt-32 lg:grid-cols-[20rem_1fr] lg:gap-16">
        <div>
          <h2 className="text-2xl leading-tight font-bold tracking-tight md:text-[2rem]">
            Od kod ocene
          </h2>
          <p className="text-primary/70 mt-4 leading-relaxed">
            Večina ocen temelji na dveh raziskavah slovenskega medijskega
            prostora. Medije, ki jih raziskave ne pokrivajo, ocenimo sami na
            podlagi vzorca člankov in lastništva.
          </p>
          <p className="text-primary/50 mt-4 text-sm">
            Posodobljeno {formatSlovenianLongDate(LAST_UPDATED)}
          </p>
        </div>
        <div>
          <StudyList className="border-primary/10 border-y" />
          <dl className="mt-10 grid gap-x-10 gap-y-6 sm:grid-cols-2">
            {METHODOLOGY_FAQS.map((f) => (
              <div key={f.question}>
                <dt className="font-semibold">{f.question}</dt>
                <dd className="text-primary/70 mt-1.5 text-sm leading-relaxed">
                  {f.answer}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </div>
  );
}

function OutletTile({
  outlet,
  selected,
  onSelect,
}: {
  outlet: MethodOutlet;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "flex min-w-0 items-center gap-2.5 rounded-xl p-2 text-left transition-[background-color,box-shadow] duration-200",
        selected
          ? "bg-surface-light shadow-[0_0_0_2px_var(--color-primary)]"
          : "hover:bg-primary/[0.05]",
      )}
    >
      <OutletLogo outlet={outlet} className="size-9" />
      <span className="min-w-0">
        <span className="block truncate text-sm leading-tight font-semibold">
          {outlet.name}
        </span>
        {outlet.owner && (
          <span className="text-primary/55 block truncate text-xs leading-tight">
            {outlet.owner}
          </span>
        )}
      </span>
    </button>
  );
}

const TONE_CLASS = {
  agree: "text-primary",
  split: "text-primary",
  disagree: "text-primary",
  few: "text-primary/60",
} as const;

function OutletDetail({ outlet }: { outlet: MethodOutlet }) {
  if (!outlet.biasRating) return null;
  const verdict = votesVerdict(outlet);
  const readers = readerPosition(outlet.votes);
  const x = (pos: number) => `${((pos + 2) / 4) * 100}%`;

  return (
    <div className="bg-surface-light shadow-vidik grid gap-6 rounded-2xl p-5 md:grid-cols-[16rem_1fr_auto] md:items-center md:gap-10 md:p-7">
      <div className="flex items-center gap-4">
        <OutletLogo outlet={outlet} className="size-14 rounded-xl" />
        <div className="min-w-0">
          <div className="truncate text-xl font-bold tracking-tight">
            {outlet.name}
          </div>
          <div className="text-primary/60 text-sm">
            {[
              outlet.owner,
              outlet.reachPercent !== null
                ? `doseg ${formatPercent(outlet.reachPercent / 100)} spleta`
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </div>
        </div>
      </div>

      <div className="min-w-0">
        <div className="relative pt-7">
          <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
            {SCALE.map((s) => (
              <span key={s.key} className={cn("flex-1", BIAS_FILL[s.key])} />
            ))}
          </div>
          <span
            className="absolute top-0 -translate-x-1/2 text-xs font-bold whitespace-nowrap"
            style={{
              left: `clamp(2.5rem, ${x(RATING_POSITION[outlet.biasRating])}, calc(100% - 2.5rem))`,
            }}
          >
            Vidik: {ratingLabel(outlet.biasRating).toLowerCase()}
          </span>
          <span
            aria-hidden
            className="border-primary bg-surface-light absolute top-[1.45rem] size-4 -translate-x-1/2 rounded-full border-[3px]"
            style={{ left: x(RATING_POSITION[outlet.biasRating]) }}
          />
          {readers !== null && outlet.votes.total > 0 && (
            <span
              aria-hidden
              className="bg-primary ring-surface-light absolute top-[1.7rem] size-2 -translate-x-1/2 rounded-full ring-2"
              style={{ left: x(readers) }}
            />
          )}
        </div>
        <div className="mt-5 flex items-center gap-3">
          <span className="text-primary/60 w-14 shrink-0 text-xs font-medium">
            Bralci
          </span>
          <VoteBar votes={outlet.votes} className="h-1.5" />
          <span className="text-primary/60 shrink-0 text-xs tabular-nums">
            {outlet.votes.total}
          </span>
        </div>
        <p className={cn("mt-2 text-sm", TONE_CLASS[verdict.tone])}>
          {verdict.text}
        </p>
      </div>

      <Link
        to={outletHref(outlet.key)}
        className="bg-primary text-primary-text inline-flex items-center justify-center gap-1.5 self-start rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap transition-opacity duration-200 hover:opacity-85 md:self-center"
      >
        Profil in glasovanje
        <ArrowUpRight className="size-4" />
      </Link>
    </div>
  );
}

function ExampleBar({
  title,
  id,
  outletKeys,
  outlets,
  note,
}: {
  title: string;
  id: number;
  outletKeys: string[];
  outlets: MethodOutlet[];
  note?: string;
}) {
  const ratingOf = new Map(outlets.map((o) => [o.key, o.biasRating]));
  const d = distributionOf(outletKeys, ratingOf);
  return (
    <Link
      to={href("/zgodba/:storyId", { storyId: String(id) })}
      className="group block"
    >
      <span className="group-hover:text-link line-clamp-2 text-sm leading-snug font-semibold">
        {title}
      </span>
      <BiasBar distribution={d} labels className="mt-3" />
      <span className="text-primary/55 mt-2 block text-xs">
        {note ? `${note} · ` : ""}
        {outletKeys.length} medijev, vsak šteje enkrat
      </span>
    </Link>
  );
}
