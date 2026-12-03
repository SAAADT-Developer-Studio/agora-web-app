import { href, Link } from "react-router";
import { ArrowUpRight, Check } from "lucide-react";
import { cn } from "~/lib/utils";
import { SIDE_FILL } from "~/components/mediji/shared";
import { ProviderImage } from "~/components/provider-image";
import { PublisherArticleLink } from "~/components/publisher-article-link";
import type {
  ElectionStory,
  OutletRef,
  RaceHeadline,
  SideCounts,
} from "~/lib/services/electionCoverage";
import {
  OFFICIAL_RESULT_BY,
  RESULTS_URL,
  type ElectionPhase,
  type RunoffResult,
} from "~/lib/elections/lokalne2026";
import type { BiasSide } from "~/utils/biasSide";

export const SIDES: BiasSide[] = ["left", "center", "right"];

export const SIDE_LABEL: Record<BiasSide, string> = {
  left: "Levi",
  center: "Sredinski",
  right: "Desni",
};

export const SIDE_TEXT: Record<BiasSide, string> = {
  left: "text-[#E0242D] dark:text-[#FF6166]",
  center: "text-primary/70",
  right: "text-[#2D7EFF] dark:text-[#6FB0FF]",
};

export function sum(sides: SideCounts) {
  return sides.left + sides.center + sides.right;
}

export function num(n: number) {
  return n.toLocaleString("sl-SI");
}

export function pct(share: number) {
  return `${Math.round(share * 100)} %`;
}

/** One decimal, for close runoff results: "51,4 %". */
export function pctFine(share: number) {
  return `${(share * 100).toLocaleString("sl-SI", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
}

/**
 * The line under a candidate's name: the runoff share once it is known (with
 * a check for the winner), otherwise the first-round share.
 */
export function CandidateNote({
  result,
  index,
  firstRound,
  short = false,
  className,
}: {
  result: RunoffResult | null;
  index: number;
  firstRound: number | null;
  /** "2. krog" instead of "drugem krogu", for tight spots. */
  short?: boolean;
  className?: string;
}) {
  const round1 =
    firstRound !== null
      ? `${pct(firstRound)} v ${short ? "1. krogu" : "prvem krogu"}`
      : null;
  if (!result) {
    return <span className={className}>{round1 ?? "\u00a0"}</span>;
  }
  const won = result.winner === index;
  const share = result.shares?.[index];
  const round2 =
    share !== undefined
      ? `${pctFine(share)} v ${short ? "2. krogu" : "drugem krogu"}`
      : won
        ? `Več glasov v ${short ? "2. krogu" : "drugem krogu"}`
        : null;
  return (
    <span className={className}>
      {round2 && (
        <span
          className={cn(
            "inline-flex items-center gap-1",
            won ? "text-primary font-semibold" : "text-primary/55",
          )}
        >
          {won && <Check className="text-vidikgreen size-4 shrink-0" />}
          {round2}
        </span>
      )}
      {round1 && (
        <span className="text-primary/45 block text-xs">{round1}</span>
      )}
    </span>
  );
}

/** 1 članek, 2 članka, 3–4 članki, 5+ člankov */
export function clankov(n: number) {
  const mod = n % 100;
  if (mod === 1) return "članek";
  if (mod === 2) return "članka";
  if (mod === 3 || mod === 4) return "članki";
  return "člankov";
}

/** 1 medij, 2 medija, 3–4 mediji, 5+ medijev */
export function medijev(n: number) {
  const mod = n % 100;
  if (mod === 1) return "medij";
  if (mod === 2) return "medija";
  if (mod === 3 || mod === 4) return "mediji";
  return "medijev";
}

const dayFormat = new Intl.DateTimeFormat("sl-SI", {
  day: "numeric",
  month: "long",
  timeZone: "Europe/Ljubljana",
});

const shortDayFormat = new Intl.DateTimeFormat("sl-SI", {
  day: "numeric",
  month: "numeric",
  timeZone: "Europe/Ljubljana",
});

export function formatDay(iso: string) {
  return dayFormat.format(new Date(iso));
}

const MONTH_GENITIVE = [
  "januarja",
  "februarja",
  "marca",
  "aprila",
  "maja",
  "junija",
  "julija",
  "avgusta",
  "septembra",
  "oktobra",
  "novembra",
  "decembra",
];

/** "25. oktobra", for "od …" and "do …". */
export function formatDayGenitive(iso: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Ljubljana",
    day: "numeric",
    month: "numeric",
  }).formatToParts(new Date(iso));
  const day = Number(parts.find((p) => p.type === "day")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  return `${day}. ${MONTH_GENITIVE[month - 1]}`;
}

export function formatShortDay(iso: string) {
  return shortDayFormat.format(new Date(iso));
}

/** Left / center / right stacked bar. `scale` is the share of the track the bar fills. */
export function SideBar({
  sides,
  className,
  scale = 1,
  align = "start",
}: {
  sides: SideCounts;
  className?: string;
  scale?: number;
  align?: "start" | "end";
}) {
  const total = sum(sides);
  return (
    <div
      className={cn(
        "flex h-2.5 w-full",
        align === "end" && "justify-end",
        className,
      )}
      role="img"
      aria-label={SIDES.map((s) => `${SIDE_LABEL[s]}: ${sides[s]}`).join(", ")}
    >
      {total === 0 ? (
        <span className="bg-primary/8 h-full w-full rounded-full" />
      ) : (
        <span
          className="flex h-full overflow-hidden rounded-full"
          style={{ width: `${Math.max(0, Math.min(1, scale)) * 100}%` }}
        >
          {SIDES.map((side) =>
            sides[side] > 0 ? (
              <span
                key={side}
                className={cn("h-full", SIDE_FILL[side])}
                style={{ width: `${(sides[side] / total) * 100}%` }}
              />
            ) : null,
          )}
        </span>
      )}
    </div>
  );
}

export function SideLegend({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "text-primary/65 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs",
        className,
      )}
    >
      {SIDES.map((side) => (
        <span key={side} className="inline-flex items-center gap-1.5">
          <span className={cn("size-2.5 rounded-full", SIDE_FILL[side])} />
          {SIDE_LABEL[side]} mediji
        </span>
      ))}
    </div>
  );
}

export function OutletDot({
  outlet,
  size = "size-6",
  className,
}: {
  outlet: OutletRef;
  size?: string;
  className?: string;
}) {
  return (
    <ProviderImage
      provider={outlet}
      size={60}
      loading="lazy"
      title={outlet.name}
      className={cn(
        "shrink-0 rounded-full bg-white object-cover ring-1 ring-black/10",
        size,
        className,
      )}
    />
  );
}

export function OutletStack({
  outlets,
  max = 6,
}: {
  outlets: OutletRef[];
  max?: number;
}) {
  const shown = outlets.slice(0, max);
  const rest = outlets.length - shown.length;
  return (
    <span className="flex items-center">
      {shown.map((o, i) => (
        <OutletDot
          key={o.key}
          outlet={o}
          size="size-5"
          className={cn(i > 0 && "-ml-1.5", "ring-surface ring-2")}
        />
      ))}
      {rest > 0 && (
        <span className="text-primary/60 ml-1.5 text-xs tabular-nums">
          +{rest}
        </span>
      )}
    </span>
  );
}

export function BlindspotTag({ side }: { side: BiasSide }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] leading-4 font-semibold whitespace-nowrap",
        side === "left"
          ? "bg-[#FA2D36]/12 text-[#C81E26] dark:text-[#FF8A8E]"
          : "bg-[#2D7EFF]/12 text-[#1F5FCC] dark:text-[#8DBEFF]",
      )}
    >
      {side === "left" ? "Skoraj le levi mediji" : "Skoraj le desni mediji"}
    </span>
  );
}

/** One election story: title, who covered it, how it splits. */
export function StoryRow({
  story,
  className,
  showDate = true,
}: {
  story: ElectionStory;
  className?: string;
  showDate?: boolean;
}) {
  return (
    <Link
      to={href("/zgodba/:storyId", { storyId: String(story.id) })}
      prefetch="intent"
      className={cn("group block py-4", className)}
    >
      <span className="group-hover:text-link block text-[17px] leading-snug font-semibold text-balance first-letter:uppercase">
        {story.title}
      </span>
      <span className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
        <OutletStack outlets={story.outlets} />
        <span className="text-primary/60 text-xs tabular-nums">
          {story.outlets.length} {medijev(story.outlets.length)}
          {showDate && <> · {formatDay(story.lastPublishedAt)}</>}
        </span>
        {story.blindspot && <BlindspotTag side={story.blindspot} />}
      </span>
      <SideBar sides={story.bySide} className="mt-2.5 h-1.5" />
    </Link>
  );
}

export function HeadlineRow({
  item,
  names,
}: {
  item: RaceHeadline;
  /** Candidate surnames, to tag who the headline names. */
  names?: [string, string];
}) {
  const content = (
    <>
      <OutletDot outlet={item.outlet} size="size-5" className="mt-0.5" />
      <span className="min-w-0 flex-1">
        <span className="group-hover:text-link block text-[15px] leading-snug first-letter:uppercase">
          {item.title}
        </span>
        <span className="text-primary/55 mt-1 block text-xs">
          {item.outlet.name} · {formatDay(item.publishedAt)}
          {item.names.length > 0 &&
            ` · ${item.names.map((i) => names?.[i]).join(" in ")}`}
        </span>
      </span>
      {item.storyId === null && (
        <ArrowUpRight className="text-primary/40 mt-0.5 size-4 shrink-0" />
      )}
    </>
  );
  const className = "group flex items-start gap-3 py-2.5";
  if (item.storyId !== null) {
    return (
      <Link
        to={href("/zgodba/:storyId", { storyId: String(item.storyId) })}
        prefetch="intent"
        className={className}
      >
        {content}
      </Link>
    );
  }
  return (
    <PublisherArticleLink
      href={item.url}
      articleId={item.id}
      outletKey={item.outlet.key}
      source="local_elections"
      className={className}
    >
      {content}
    </PublisherArticleLink>
  );
}

/** One sentence on where the election stands right now. */
export function phaseLine(phase: ElectionPhase) {
  switch (phase) {
    case "before":
      return "Drugi krog bo v nedeljo, 29. novembra. Volišča so odprta od 7. do 19. ure.";
    case "voting":
      return "Danes poteka drugi krog. Volišča so odprta do 19. ure.";
    case "counting":
      return `Drugi krog je končan in znani so vsi župani. Glasovnice po pošti so občinske komisije preštele 30. novembra, uradni izid bo znan do ${formatDayGenitive(`${OFFICIAL_RESULT_BY}T12:00:00+01:00`)}.`;
    case "official":
      return "Drugi krog je končan in izidi so uradni.";
  }
}

export function ResultsLink({ className }: { className?: string }) {
  return (
    <a
      href={RESULTS_URL}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "text-link inline-flex items-center gap-1 font-semibold hover:underline",
        className,
      )}
    >
      Izidi na strani Državne volilne komisije
      <ArrowUpRight className="size-4" />
    </a>
  );
}

export function MethodNote({ since }: { since: string }) {
  return (
    <p className="text-primary/55 max-w-2xl text-sm leading-relaxed">
      Štejemo članke, objavljene od{" "}
      {formatDayGenitive(`${since}T12:00:00+01:00`)} naprej, ki kandidata
      omenijo po imenu v naslovu ali podnaslovu. Članek, ki omeni oba, šteje pri
      obeh. Vsebine člankov ne štejemo, ker se imena tam pogosto pojavijo le
      mimogrede. Ali je članek kandidatu naklonjen, iz tega ne vemo, vidimo le,
      kdo o kom piše. Usmeritev medija je{" "}
      <Link to={href("/mediji")} className="text-link hover:underline">
        naša ocena
      </Link>
      .
    </p>
  );
}
