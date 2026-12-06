import { Link } from "react-router";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { useClientNow } from "~/components/render-clock";
import {
  DVK_URL,
  REFERENDUM_PROMOTE_UNTIL,
  REJECTION_QUORUM,
  SEARCH_QUERY,
  referendumPhase,
  type ReferendumPhase,
} from "~/lib/elections/referendumZiurs";

const STATUS: Record<ReferendumPhase, string> = {
  before: "V nedeljo, 6. decembra, odločamo o interventnem zakonu",
  voting: "Danes odločamo o interventnem zakonu, volišča so odprta do 19. ure",
  counting: `Volišča so zaprta. Zakon pade, če je proti večina in vsaj ${REJECTION_QUORUM.toLocaleString("sl-SI")} volivcev`,
};

const SEARCH = `/iskanje?q=${encodeURIComponent(SEARCH_QUERY)}`;

/** Home-page strip for the ZIURS referendum; one row, no panel. */
export function ReferendumBanner() {
  const now = useClientNow();
  if (now >= Date.parse(REFERENDUM_PROMOTE_UNTIL)) return null;
  const phase = referendumPhase(now);

  return (
    <section
      aria-label="Referendum o ZIURS"
      className="flex items-center gap-3 py-2 pr-2 pl-4 md:pl-5"
    >
      <Link
        to={SEARCH}
        prefetch="intent"
        className="group flex min-w-0 flex-1 flex-col py-1 md:flex-row md:items-baseline md:gap-3"
      >
        <span className="group-hover:text-link flex shrink-0 items-center gap-2 font-bold transition-colors md:text-lg">
          {phase === "voting" && (
            <span className="relative flex size-2" aria-hidden>
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-red-500 opacity-60 motion-reduce:animate-none" />
              <span className="relative inline-flex size-2 rounded-full bg-red-500" />
            </span>
          )}
          Referendum o ZIURS
        </span>
        <span className="text-primary/60 line-clamp-2 text-sm leading-snug md:truncate">
          {STATUS[phase]}
        </span>
      </Link>
      <Link
        to={SEARCH}
        prefetch="intent"
        className="text-link hidden shrink-0 items-center gap-1 px-2 text-sm font-semibold whitespace-nowrap hover:underline sm:inline-flex"
      >
        Poročanje medijev
        <ArrowRight className="size-4" />
      </Link>
      <a
        href={DVK_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="hover:bg-primary/[0.06] text-primary/80 inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors"
      >
        Izidi DVK
        <ArrowUpRight className="size-4" aria-hidden />
      </a>
    </section>
  );
}
