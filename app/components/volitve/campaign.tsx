import { useMemo, useState } from "react";
import { cn } from "~/lib/utils";
import type {
  DailyCoverage,
  ElectionCoverage,
  RaceCoverage,
} from "~/lib/services/electionCoverage";
import { SIDE_FILL } from "~/components/mediji/shared";
import { FIRST_ROUND } from "~/lib/elections/lokalne2026";
import {
  HeadlineRow,
  SIDES,
  SIDE_LABEL,
  SIDE_TEXT,
  SideLegend,
  StoryRow,
  clankov,
  formatDay,
  num,
  sum,
} from "./shared";
import { surnames } from "./race";

const RUNOFF_DAY = "2026-11-29";

const MARKERS: Record<string, string> = {
  [FIRST_ROUND]: "Prvi krog",
  "2026-11-27": "Volilni molk",
  [RUNOFF_DAY]: "Drugi krog",
};

function dayRange(from: string, to: string) {
  const out: string[] = [];
  const d = new Date(`${from}T12:00:00Z`);
  const end = new Date(`${to}T12:00:00Z`);
  while (d <= end) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

const weekday = new Intl.DateTimeFormat("sl-SI", {
  weekday: "short",
  day: "numeric",
  month: "numeric",
  timeZone: "UTC",
});

function dayLabel(day: string) {
  return weekday.format(new Date(`${day}T12:00:00Z`));
}

function CampaignChart({
  days,
  selected,
  onSelect,
  today,
}: {
  days: DailyCoverage[];
  selected: string;
  onSelect: (day: string) => void;
  today: string;
}) {
  const max = Math.max(1, ...days.map(sum));
  return (
    <div className="relative">
      <div
        className="flex h-56 items-end gap-[2px] md:h-72 md:gap-[3px]"
        role="group"
        aria-label="Članki o volitvah po dnevih"
      >
        {days.map((d) => {
          const total = sum(d);
          const marker = MARKERS[d.day];
          const future = d.day > today;
          const isSelected = d.day === selected;
          return (
            <button
              key={d.day}
              type="button"
              onClick={() => onSelect(d.day)}
              onMouseEnter={() => onSelect(d.day)}
              disabled={future}
              aria-pressed={isSelected}
              aria-label={`${dayLabel(d.day)}: ${total} ${clankov(total)}`}
              className="group relative flex h-full min-w-0 flex-1 flex-col justify-end disabled:cursor-default"
            >
              {marker && (
                <span
                  aria-hidden
                  className="border-primary/35 absolute inset-x-0 top-0 bottom-0 mx-auto w-px border-l border-dashed"
                />
              )}
              {future ? (
                <span className="border-primary/40 relative h-full w-full rounded-t-sm border border-dashed" />
              ) : (
                <span
                  className={cn(
                    "relative flex w-full flex-col-reverse overflow-hidden rounded-t-sm transition-opacity",
                    !isSelected && "opacity-75 group-hover:opacity-100",
                    isSelected &&
                      "ring-primary ring-2 ring-offset-1 ring-offset-[var(--color-surface)]",
                  )}
                  style={{ height: `${(total / max) * 100}%` }}
                >
                  {SIDES.map((s) =>
                    d[s] > 0 ? (
                      <span
                        key={s}
                        className={SIDE_FILL[s]}
                        style={{ height: `${(d[s] / total) * 100}%` }}
                      />
                    ) : null,
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="relative mt-2 h-[4.5rem]">
        {days.map((d, i) =>
          MARKERS[d.day] ? (
            <span
              key={d.day}
              className={cn(
                "absolute text-xs leading-tight font-semibold whitespace-nowrap",
                // Markers a few days apart would collide; drop the later one a line.
                days.slice(Math.max(0, i - 4), i).some((p) => MARKERS[p.day])
                  ? "top-9"
                  : "top-0",
                i > days.length * 0.8
                  ? "-translate-x-full text-right"
                  : "-translate-x-1/2 text-center",
                i < days.length * 0.1 && "translate-x-0 text-left",
              )}
              style={{ left: `${((i + 0.5) / days.length) * 100}%` }}
            >
              {MARKERS[d.day]}
              <span className="text-primary/50 block font-normal">
                {dayLabel(d.day)}
              </span>
            </span>
          ) : null,
        )}
      </div>
    </div>
  );
}

function DuelLine({
  race,
  onSelect,
}: {
  race: RaceCoverage;
  onSelect: (slug: string) => void;
}) {
  const [A, B] = race.candidates;
  const total = A.headlines + B.headlines;
  const share = total ? A.headlines / total : 0.5;
  return (
    <button
      type="button"
      onClick={() => onSelect(race.slug)}
      className="group block w-full py-3 text-left"
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className="group-hover:text-link font-bold">
          {race.municipality}
        </span>
        <span className="text-primary/50 text-xs tabular-nums">
          {num(A.headlines)} : {num(B.headlines)}
        </span>
      </span>
      <span className="mt-1.5 flex justify-between gap-2 text-sm">
        <span>{A.short}</span>
        <span className="text-right">{B.short}</span>
      </span>
      <span className="bg-primary/12 mt-1.5 flex h-1.5 overflow-hidden rounded-full">
        <span
          className="bg-primary h-full"
          style={{ width: `${share * 100}%` }}
        />
      </span>
    </button>
  );
}
/**
 * Election articles per day, split by outlet side. Pick a day for its
 * stories; the aside lists the six urban duels and jumps to one.
 */
export function Campaign({
  coverage,
  today,
  onSelectRace,
}: {
  coverage: ElectionCoverage;
  /** YYYY-MM-DD in Ljubljana, from the server so markup matches on hydration. */
  today: string;
  onSelectRace: (slug: string) => void;
}) {
  const days = useMemo(() => {
    const byDay = new Map(coverage.daily.map((d) => [d.day, d]));
    const last = today > RUNOFF_DAY ? today : RUNOFF_DAY;
    return dayRange(coverage.since, last).map(
      (day) => byDay.get(day) ?? { day, left: 0, center: 0, right: 0 },
    );
  }, [coverage, today]);

  const lastWithData =
    days.filter((d) => sum(d) > 0).at(-1)?.day ?? days[0].day;
  const [selected, setSelected] = useState(lastWithData);
  const sel = days.find((d) => d.day === selected) ?? days[0];

  const dayStories = coverage.stories.filter(
    (s) => s.lastPublishedAt.slice(0, 10) === selected,
  );
  const dayHeadlines = coverage.races
    .flatMap((r) =>
      r.latest
        .filter((h) => h.publishedAt.slice(0, 10) === selected)
        .map((h) => ({ h, names: surnames(r) })),
    )
    .slice(0, 6);

  const total = sum(coverage.totals);

  return (
    <div>
      <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
        Kampanja dan za dnem
      </h2>
      <p className="text-primary/70 mt-2 max-w-2xl leading-snug">
        Vsak stolpec je en dan: koliko člankov o lokalnih volitvah so objavili
        levi, sredinski in desni mediji. Izberite dan, da vidite, o čem so
        pisali.
      </p>
      <div className="mt-6 mb-4 flex flex-wrap items-end justify-between gap-3">
        <SideLegend />
        <p className="text-primary/60 text-sm tabular-nums">
          Skupaj {num(total)} {clankov(total)}:{" "}
          {SIDES.map((s, i) => (
            <span key={s}>
              {i > 0 && ", "}
              <span className={cn("font-semibold", SIDE_TEXT[s])}>
                {SIDE_LABEL[s].toLowerCase()} {num(coverage.totals[s])}
              </span>
            </span>
          ))}
        </p>
      </div>
      <CampaignChart
        days={days}
        selected={selected}
        onSelect={setSelected}
        today={today}
      />

      <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_18rem] lg:gap-16">
        <section aria-live="polite">
          <h3 className="text-2xl font-bold tracking-tight">
            {formatDay(`${selected}T12:00:00Z`)}
          </h3>
          <p className="text-primary/60 mt-1 text-sm tabular-nums">
            {num(sum(sel))} {clankov(sum(sel))} ·{" "}
            {SIDES.map((s) => `${SIDE_LABEL[s].toLowerCase()} ${sel[s]}`).join(
              ", ",
            )}
          </p>
          {dayStories.length === 0 && dayHeadlines.length === 0 ? (
            <p className="text-primary/55 mt-6">
              Ta dan ni bilo večjih volilnih zgodb. Izberite drug stolpec.
            </p>
          ) : (
            <>
              {dayStories.length > 0 && (
                <div className="divide-primary/8 mt-4 divide-y">
                  {dayStories.slice(0, 6).map((s) => (
                    <StoryRow key={s.id} story={s} showDate={false} />
                  ))}
                </div>
              )}
              {dayHeadlines.length > 0 && (
                <div className="mt-6">
                  <h4 className="text-primary/60 text-sm font-semibold">
                    Naslovi o kandidatih v mestnih občinah
                  </h4>
                  <div className="divide-primary/8 mt-1 divide-y">
                    {dayHeadlines.map(({ h, names }) => (
                      <HeadlineRow key={h.id} item={h} names={names} />
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </section>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <h3 className="text-xl font-bold tracking-tight">
            Dvoboji v mestnih občinah
          </h3>
          <p className="text-primary/60 mt-1 text-sm leading-snug">
            V koliko člankih je bil kandidat omenjen v naslovu. Izberite dvoboj
            za podrobnosti.
          </p>
          <div className="divide-primary/8 mt-2 divide-y">
            {coverage.races.map((r) => (
              <DuelLine key={r.slug} race={r} onSelect={onSelectRace} />
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
