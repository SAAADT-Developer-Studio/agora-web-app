import { Suspense, useEffect, useId, useState, type ReactNode } from "react";
import { Await, Link, href } from "react-router";
import { ArrowRight, ArrowUpRight, ChevronDown } from "lucide-react";
import { SIDE_FILL } from "~/components/mediji/shared";
import { useClientNow } from "~/components/render-clock";
import { cn } from "~/lib/utils";
import { PROMOTE_UNTIL, electionPhase } from "~/lib/elections/lokalne2026";
import {
  DVK_URL,
  LATEST_RESULTS,
  REFERENDUM_PROMOTE_UNTIL,
  REJECTION_QUORUM,
  SEARCH_QUERY,
  referendumPhase,
  type ReferendumPhase,
} from "~/lib/elections/referendumZiurs";
import type { ElectionCoverage } from "~/lib/services/electionCoverage";
import type {
  ReferendumData,
  ReferendumResults,
  ReferendumStory,
} from "~/lib/services/referendum";
import { Duels, STATUS as ELECTION_STATUS } from "./home-banner";
import { SIDES, SIDE_LABEL, num, pctFine, sum } from "./shared";

const SEARCH = `/iskanje?q=${encodeURIComponent(SEARCH_QUERY)}`;
const ELECTION_PAGE = href("/lokalne-volitve-2026");
const ZA_FILL = "bg-[#91B9C9]";
const PROTI_FILL = "bg-[#3B5D6D] dark:bg-[#6F95A6]";

const REFERENDUM_STATUS: Record<ReferendumPhase, string> = {
  before: "V nedeljo odločamo o interventnem zakonu",
  voting: "Danes odločamo o interventnem zakonu, volišča do 19. ure",
  counting: "Volišča so zaprta, začasni izidi po 20. uri",
  decided: "Zakon je zavrnjen",
};

/** Client-side read of `/api/referendum`; polls while the count runs. */
function useReferendumData(enabled: boolean, poll: boolean) {
  const [data, setData] = useState<ReferendumData | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const load = () =>
      fetch("/api/referendum")
        .then((r) => (r.ok ? (r.json() as Promise<ReferendumData>) : null))
        .then((next) => {
          if (cancelled) return;
          if (next) setData(next);
          else setFailed(true);
        })
        .catch(() => !cancelled && setFailed(true));
    void load();
    const timer = poll ? window.setInterval(load, 60_000) : undefined;
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [enabled, poll]);
  return { data, failed };
}

type Verdict = { text: string; final: boolean; rejected: boolean };

function quorumOf(turnout: ReferendumResults["turnout"]): number {
  return turnout ? Math.ceil(turnout.eligible / 5) : REJECTION_QUORUM;
}

function verdictOf(
  count: NonNullable<ReferendumResults["count"]>,
  quorum = REJECTION_QUORUM,
): Verdict {
  const final = (count.countedShare ?? 0) >= 0.999;
  const rejected = count.proti > count.za && count.proti >= quorum;
  if (final) {
    if (rejected) return { text: "Zakon je zavrnjen.", final, rejected };
    if (count.proti > count.za)
      return {
        text: "Večina je proti, a premalo za kvorum, zato zakon velja.",
        final,
        rejected,
      };
    return { text: "Večina je za, zakon velja.", final, rejected };
  }
  if (rejected)
    return { text: "Po delnih izidih je zakon zavrnjen.", final, rejected };
  return { text: "Štetje poteka.", final, rejected };
}

function shareOf(count: NonNullable<ReferendumResults["count"]>) {
  const valid = count.za + count.proti;
  return { za: count.za / valid, proti: count.proti / valid };
}

/** One-line status once counted votes exist. */
function liveStatus(results: ReferendumResults | null): string | null {
  if (!results?.count) return null;
  const s = shareOf(results.count);
  const verdict = verdictOf(results.count, quorumOf(results.turnout));
  if (verdict.final) {
    if (verdict.rejected) {
      return `Zakon zavrnjen: proti ${pctFine(s.proti)}, za ${pctFine(s.za)}`;
    }
    return `Zakon velja: za ${pctFine(s.za)}, proti ${pctFine(s.proti)}`;
  }
  return `Neuradno: za ${pctFine(s.za)}, proti ${pctFine(s.proti)}`;
}

function Bar({
  parts,
  className,
}: {
  parts: { value: number; fill: string }[];
  className?: string;
}) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  return (
    <span
      className={cn(
        "bg-primary/[0.07] flex h-2.5 overflow-hidden rounded-full",
        className,
      )}
    >
      {total > 0 &&
        parts.map((p, i) =>
          p.value > 0 ? (
            <span
              key={i}
              className={cn("h-full transition-[width] duration-700", p.fill)}
              style={{ width: `${(p.value / total) * 100}%` }}
            />
          ) : null,
        )}
    </span>
  );
}

function ResultColumn({
  results,
  loading,
  phase,
}: {
  results: ReferendumResults | null;
  loading: boolean;
  phase: ReferendumPhase;
}) {
  const count = results?.count ?? null;
  const turnout = results?.turnout ?? null;
  const stamp = results?.updatedAt
    ? results.updatedAt.includes(".")
      ? `DVK ${results.updatedAt}`
      : `DVK ob ${results.updatedAt}`
    : "DVK";

  if (!count) {
    return (
      <div className="flex flex-col gap-3 p-4 md:p-5">
        <span className="text-primary/55 text-xs font-semibold tracking-wide uppercase">
          Udeležba
        </span>
        {turnout ? (
          <div>
            <span className="text-3xl font-bold tabular-nums">
              {pctFine(turnout.share)}
            </span>
            <span className="text-primary/60 mt-1 block text-sm">
              {num(turnout.voters)} volivcev
              {turnout.at
                ? ` do ${turnout.at.replace(":00", "")}. ure`
                : ""} · {stamp}
            </span>
          </div>
        ) : (
          <span className="text-primary/60 text-sm">
            {loading ? "Nalagam podatke DVK …" : "Podatkov DVK še ni."}
          </span>
        )}
        <p className="text-primary/75 mt-auto text-[15px] leading-snug">
          {phase === "counting"
            ? "Začasni izidi bodo predvidoma po 20. uri."
            : "Volišča so odprta do 19. ure."}{" "}
          Zakon pade, če je proti večina in vsaj {num(REJECTION_QUORUM)}{" "}
          volivcev (petina vseh).
        </p>
      </div>
    );
  }

  const share = shareOf(count);
  const quorum = quorumOf(turnout);
  const verdict = verdictOf(count, quorum);
  const quorumFill = Math.min(1, count.proti / quorum);
  return (
    <div className="flex flex-col gap-4 p-4 md:p-5">
      <span className="text-primary/55 text-xs font-semibold tracking-wide uppercase">
        {verdict.final ? "Neuradni izid" : "Delni izid"} · {stamp}
        {count.countedShare !== null &&
          !verdict.final &&
          ` · preštetih ${pctFine(count.countedShare)}`}
      </span>
      <div>
        <div className="grid grid-cols-2 gap-6">
          <span>
            <span className="text-primary/60 block text-sm">Za</span>
            <span className="text-2xl font-bold tabular-nums">
              {pctFine(share.za)}
            </span>
            <span className="text-primary/55 block text-xs tabular-nums">
              {num(count.za)}
            </span>
          </span>
          <span className="text-right">
            <span className="text-primary/60 block text-sm">Proti</span>
            <span className="text-2xl font-bold tabular-nums">
              {pctFine(share.proti)}
            </span>
            <span className="text-primary/55 block text-xs tabular-nums">
              {num(count.proti)}
            </span>
          </span>
        </div>
        <Bar
          className="mt-2 h-3.5"
          parts={[
            { value: count.za, fill: ZA_FILL },
            { value: count.proti, fill: PROTI_FILL },
          ]}
        />
      </div>
      <div>
        <span className="text-primary/60 flex justify-between text-xs tabular-nums">
          <span>Glasovi proti do kvoruma</span>
          <span>
            {num(count.proti)} / {num(quorum)}
          </span>
        </span>
        <span className="bg-primary/[0.07] mt-1 block h-1.5 overflow-hidden rounded-full">
          <span
            className={cn(
              "block h-full transition-[width] duration-700",
              PROTI_FILL,
            )}
            style={{ width: `${quorumFill * 100}%` }}
          />
        </span>
      </div>
      <div className="border-primary/10 mt-auto border-t pt-3">
        <p className="text-[15px] leading-snug font-semibold">{verdict.text}</p>
        {turnout && (
          <p className="text-primary/60 mt-1 text-xs tabular-nums">
            Udeležba {pctFine(turnout.share)} ({num(turnout.voters)} volivcev)
          </p>
        )}
      </div>
    </div>
  );
}

function StoryRow({ story }: { story: ReferendumStory }) {
  return (
    <li>
      <Link
        to={`/zgodba/${story.id}`}
        prefetch="intent"
        className="group hover:bg-primary/[0.04] flex flex-col gap-1.5 rounded-lg px-2 py-2 transition-colors"
      >
        <span className="group-hover:text-link line-clamp-2 text-sm leading-snug font-semibold transition-colors first-letter:uppercase">
          {story.title}
        </span>
        <span className="flex items-center gap-2">
          <Bar
            className="h-1.5 w-24 shrink-0"
            parts={SIDES.map((s) => ({
              value: story.bySide[s],
              fill: SIDE_FILL[s],
            }))}
          />
          <span className="text-primary/55 text-xs tabular-nums">
            {story.articles} člankov
          </span>
        </span>
      </Link>
    </li>
  );
}

function CoverageColumn({ data }: { data: ReferendumData | null }) {
  const coverage = data?.coverage ?? null;
  const total = coverage ? sum(coverage.totals) : 0;
  return (
    <div className="flex flex-col p-2 md:p-3">
      <div className="px-2 pt-2">
        <span className="text-primary/55 text-xs font-semibold tracking-wide uppercase">
          Kako poročajo mediji
        </span>
        <Bar
          className="mt-2"
          parts={SIDES.map((s) => ({
            value: coverage?.totals[s] ?? 0,
            fill: SIDE_FILL[s],
          }))}
        />
        <span className="text-primary/55 mt-1.5 flex flex-wrap gap-x-3 text-xs tabular-nums">
          {SIDES.map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", SIDE_FILL[s])} />
              {SIDE_LABEL[s]} {coverage ? num(coverage.totals[s]) : "–"}
            </span>
          ))}
          {total > 0 && <span>naslovov od oktobra</span>}
        </span>
      </div>
      <ul className="divide-primary/8 mt-2 divide-y">
        {coverage?.stories.map((story) => (
          <StoryRow key={story.id} story={story} />
        ))}
      </ul>
      <Link
        to={SEARCH}
        prefetch="intent"
        className="text-link mt-auto inline-flex items-center gap-1 px-2 pt-2 pb-1 text-sm font-semibold hover:underline"
      >
        Vse zgodbe o referendumu
        <ArrowRight className="size-4" />
      </Link>
    </div>
  );
}

type Item = {
  key: "referendum" | "volitve";
  label: string;
  status: string;
  to: string;
  live: boolean;
  toggle: string;
  external?: { label: string; href: string };
};

function LiveDot() {
  return (
    <span className="relative flex size-2 shrink-0" aria-hidden>
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-red-500 opacity-60 motion-reduce:animate-none" />
      <span className="relative inline-flex size-2 rounded-full bg-red-500" />
    </span>
  );
}

function Panel({
  id,
  open,
  children,
}: {
  id: string;
  open: boolean;
  children: ReactNode;
}) {
  return (
    <div
      id={id}
      inert={!open}
      className={cn(
        "col-span-full grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none",
        open ? "grid-rows-[1fr]" : "-mt-3 grid-rows-[0fr] md:-mt-5",
      )}
    >
      <div className="min-h-0 overflow-hidden">
        <div className="bg-surface-light border-primary/10 rounded-xl border shadow-xs">
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * Home-page line for the ZIURS referendum and the 2026 local elections,
 * newest first. Each item hides itself after its own promote date and opens
 * a panel below the line: live DVK figures and coverage for the referendum,
 * the six urban runoffs for the elections.
 */
export function CivicStrip({
  election,
}: {
  election: Promise<ElectionCoverage | null>;
}) {
  const now = useClientNow();
  const [open, setOpen] = useState<Item["key"] | null>(null);
  const panelId = useId();

  const showReferendum = now < Date.parse(REFERENDUM_PROMOTE_UNTIL);
  const phase = referendumPhase(now);
  const counting = showReferendum && phase === "counting";
  const { data, failed } = useReferendumData(
    showReferendum && (counting || open === "referendum"),
    counting,
  );
  const results =
    data?.results ?? (phase === "decided" ? LATEST_RESULTS : null);
  const verdict = results?.count
    ? verdictOf(results.count, quorumOf(results.turnout))
    : null;

  const items: Item[] = [];
  if (showReferendum) {
    items.push({
      key: "referendum",
      label: "Referendum o ZIURS",
      status: liveStatus(results) ?? REFERENDUM_STATUS[phase],
      to: SEARCH,
      live:
        phase === "voting" ||
        (counting && !!results?.count && !verdict?.final),
      toggle: "Izidi",
      external: { label: "DVK", href: DVK_URL },
    });
  }
  if (now < Date.parse(PROMOTE_UNTIL)) {
    items.push({
      key: "volitve",
      label: "Lokalne volitve 2026",
      status: ELECTION_STATUS[electionPhase(new Date(now))],
      to: ELECTION_PAGE,
      live: false,
      toggle: "Dvoboji",
    });
  }
  if (items.length === 0) return null;

  return (
    <>
      <nav
        aria-label="Volitve in referendumi"
        className="border-primary/10 divide-primary/10 col-span-full -mx-3 flex snap-x divide-x overflow-x-auto border-y [scrollbar-width:none] md:mx-0 [&::-webkit-scrollbar]:hidden"
      >
        {items.map((item) => {
          const isOpen = open === item.key;
          return (
            <div
              key={item.key}
              className="flex min-w-[88%] flex-1 snap-start items-center gap-1 py-1.5 pr-1.5 pl-3 md:min-w-0"
            >
              <Link
                to={item.to}
                prefetch="intent"
                className="group flex min-w-0 flex-1 items-center gap-2 text-sm"
              >
                {item.live && <LiveDot />}
                <span className="group-hover:text-link shrink-0 font-bold transition-colors">
                  {item.label}
                </span>
                <span className="text-primary/60 truncate">{item.status}</span>
              </Link>
              {item.external && (
                <a
                  href={item.external.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary/55 hover:text-link hidden shrink-0 items-center gap-0.5 px-1.5 text-xs font-semibold sm:inline-flex"
                >
                  {item.external.label}
                  <ArrowUpRight className="size-3" aria-hidden />
                </a>
              )}
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : item.key)}
                aria-expanded={isOpen}
                aria-controls={`${panelId}-${item.key}`}
                className="hover:bg-primary/[0.06] text-primary/80 inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition-colors"
              >
                {item.toggle}
                <ChevronDown
                  className={cn(
                    "size-3.5 transition-transform duration-300",
                    isOpen && "rotate-180",
                  )}
                  aria-hidden
                />
              </button>
            </div>
          );
        })}
      </nav>
      {showReferendum && (
        <Panel id={`${panelId}-referendum`} open={open === "referendum"}>
          <div className="divide-primary/10 grid divide-y md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:divide-x md:divide-y-0">
            <ResultColumn
              results={results}
              loading={!data && !failed}
              phase={phase}
            />
            <CoverageColumn data={data} />
          </div>
        </Panel>
      )}
      {items.some((i) => i.key === "volitve") && (
        <Panel id={`${panelId}-volitve`} open={open === "volitve"}>
          <Suspense fallback={<Duels coverage={null} />}>
            <Await resolve={election} errorElement={<Duels coverage={null} />}>
              {(resolved) => <Duels coverage={resolved} />}
            </Await>
          </Suspense>
        </Panel>
      )}
    </>
  );
}
