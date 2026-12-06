import type { ReactNode } from "react";
import { Link, href } from "react-router";
import { ArrowRight, ArrowUpRight, Landmark, Vote } from "lucide-react";
import { useClientNow } from "~/components/render-clock";
import { useLocalStorage } from "~/hooks/use-local-storage";
import { cn } from "~/lib/utils";
import { PROMOTE_UNTIL, electionPhase } from "~/lib/elections/lokalne2026";
import {
  DVK_URL,
  REFERENDUM_PROMOTE_UNTIL,
  REJECTION_QUORUM,
  SEARCH_QUERY,
  referendumPhase,
  type ReferendumPhase,
} from "~/lib/elections/referendumZiurs";
import { STATUS as ELECTION_STATUS } from "./home-banner";

/**
 * TEMPORARY: three compact layouts for the referendum + local elections
 * entry on `/`, switched with a floating button. Pick one, then delete the
 * other two and the switcher.
 */
export const CIVIC_VARIANTS = ["vrstica", "pilule", "utrinki"] as const;
export type CivicVariant = (typeof CIVIC_VARIANTS)[number];
const VARIANT_LABEL: Record<CivicVariant, string> = {
  vrstica: "A · Vrstica",
  pilule: "B · Pilule",
  utrinki: "C · V utrinkih",
};

export function useCivicVariant() {
  const [raw, setRaw] = useLocalStorage<string>(
    "vidik:civic-variant",
    "vrstica",
  );
  const variant = CIVIC_VARIANTS.find((v) => v === raw) ?? "vrstica";
  return [variant, setRaw] as const;
}

const REFERENDUM_STATUS: Record<ReferendumPhase, string> = {
  before: "V nedeljo odločamo o interventnem zakonu",
  voting: "Danes odločamo o interventnem zakonu, volišča do 19. ure",
  counting: `Volišča so zaprta. Zakon pade, če je proti večina in vsaj ${REJECTION_QUORUM.toLocaleString("sl-SI")} volivcev`,
};

type CivicItem = {
  key: string;
  label: string;
  short: string;
  status: string;
  to: string;
  live: boolean;
  icon: ReactNode;
  external?: { label: string; href: string };
};

/** Newest first; each item drops out after its own promote date. */
function useCivicItems(): CivicItem[] {
  const now = useClientNow();
  const items: CivicItem[] = [];
  if (now < Date.parse(REFERENDUM_PROMOTE_UNTIL)) {
    const phase = referendumPhase(now);
    items.push({
      key: "referendum",
      label: "Referendum o ZIURS",
      short: "Referendum",
      status: REFERENDUM_STATUS[phase],
      to: `/iskanje?q=${encodeURIComponent(SEARCH_QUERY)}`,
      live: phase === "voting",
      icon: <Vote className="size-6" aria-hidden />,
      external: { label: "Izidi DVK", href: DVK_URL },
    });
  }
  if (now < Date.parse(PROMOTE_UNTIL)) {
    items.push({
      key: "volitve",
      label: "Lokalne volitve 2026",
      short: "Lokalne volitve",
      status: ELECTION_STATUS[electionPhase(new Date(now))],
      to: href("/lokalne-volitve-2026"),
      live: false,
      icon: <Landmark className="size-6" aria-hidden />,
    });
  }
  return items;
}

function LiveDot() {
  return (
    <span className="relative flex size-2 shrink-0" aria-hidden>
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-red-500 opacity-60 motion-reduce:animate-none" />
      <span className="relative inline-flex size-2 rounded-full bg-red-500" />
    </span>
  );
}

/** A: one thin line, both items side by side, status truncated. */
function Vrstica({ items }: { items: CivicItem[] }) {
  return (
    <nav
      aria-label="Volitve in referendumi"
      className="border-primary/10 divide-primary/10 col-span-full -mx-3 flex snap-x divide-x overflow-x-auto border-y [scrollbar-width:none] md:mx-0 [&::-webkit-scrollbar]:hidden"
    >
      {items.map((item) => (
        <div
          key={item.key}
          className="flex min-w-[85%] flex-1 snap-start items-center gap-2 px-3 py-2 md:min-w-0"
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
            <ArrowRight className="text-primary/40 size-3.5 shrink-0" />
          </Link>
          {item.external && (
            <a
              href={item.external.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-link inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold hover:underline"
            >
              {item.external.label}
              <ArrowUpRight className="size-3" aria-hidden />
            </a>
          )}
        </div>
      ))}
    </nav>
  );
}

/** B: small centred pills, label only; status sits in the tooltip. */
function Pilule({ items }: { items: CivicItem[] }) {
  return (
    <nav
      aria-label="Volitve in referendumi"
      className="col-span-full -mt-1 flex flex-wrap justify-center gap-2 md:-mt-2"
    >
      {items.map((item) => (
        <Link
          key={item.key}
          to={item.to}
          prefetch="intent"
          title={item.status}
          className="border-primary/15 text-primary/85 hover:border-primary/30 hover:text-primary inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors"
        >
          {item.live && <LiveDot />}
          {item.label}
          <ArrowRight className="size-3" aria-hidden />
        </Link>
      ))}
      {items
        .filter((item) => item.external)
        .map((item) => (
          <a
            key={`${item.key}-ext`}
            href={item.external!.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-link inline-flex items-center gap-0.5 px-1 py-1 text-xs font-semibold hover:underline"
          >
            {item.external!.label}
            <ArrowUpRight className="size-3" aria-hidden />
          </a>
        ))}
    </nav>
  );
}

/** A or B below the rail; C renders nothing here (see `CivicRailItems`). */
export function CivicStrip({ variant }: { variant: CivicVariant }) {
  const items = useCivicItems();
  if (items.length === 0) return null;
  if (variant === "vrstica") return <Vrstica items={items} />;
  if (variant === "pilule") return <Pilule items={items} />;
  return null;
}

/** C: extra circles in the Utrinki row, right after the play button. */
export function CivicRailItems() {
  const items = useCivicItems();
  return items.map((item) => (
    <li key={item.key} className="snap-start">
      <Link
        to={item.to}
        prefetch="intent"
        title={item.status}
        className="group flex w-[68px] flex-col items-center gap-1.5 focus-visible:outline-none"
      >
        <span
          className={cn(
            "relative grid size-[64px] place-items-center rounded-full border-2",
            item.live
              ? "border-red-500 text-red-500"
              : "border-primary/25 text-primary/75",
          )}
        >
          {item.icon}
          {item.live && (
            <span className="absolute -bottom-1 rounded bg-red-500 px-1 text-[9px] leading-[13px] font-bold tracking-wide text-white uppercase">
              V živo
            </span>
          )}
        </span>
        <span className="line-clamp-2 text-center text-[11px] leading-[13px] font-semibold">
          {item.short}
        </span>
      </Link>
    </li>
  ));
}

/** Floating button that cycles the three layouts. */
export function CivicSwitcher({
  variant,
  onChange,
}: {
  variant: CivicVariant;
  onChange: (next: CivicVariant) => void;
}) {
  const next =
    CIVIC_VARIANTS[
      (CIVIC_VARIANTS.indexOf(variant) + 1) % CIVIC_VARIANTS.length
    ];
  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-1 rounded-full bg-black/85 p-1 text-xs font-semibold text-white shadow-lg backdrop-blur">
      {CIVIC_VARIANTS.map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          aria-pressed={v === variant}
          className={cn(
            "rounded-full px-3 py-1.5 transition-colors",
            v === variant ? "bg-white text-black" : "hover:bg-white/15",
          )}
        >
          {VARIANT_LABEL[v]}
        </button>
      ))}
      <span className="sr-only">Naslednja: {VARIANT_LABEL[next]}</span>
    </div>
  );
}
