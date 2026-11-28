import { useEffect, useState, type ReactNode } from "react";
import { Link, href } from "react-router";
import { ArrowRight, Check, Copy, Mail, Trash2 } from "lucide-react";
import { getSeoMetas } from "~/lib/seo";
import type { Route } from "./+types/privacy-policy";
import { ErrorComponent } from "~/components/error-component";
import { PageToc } from "~/components/page-toc";
import { formatSlovenianLongDate } from "~/lib/date";
import {
  ANONYMOUS_USER_ID_KEY,
  unwrapStoredUserId,
} from "~/lib/anonymousUserId";
import { cn } from "~/lib/utils";

export const LAST_UPDATED = new Date("2026-11-28");

const CONTACT_EMAIL = "info@vidik.si";

export function headers() {
  // Prevent caching, for now, since we have some sort of caching issue
  return {
    "Cache-Control": "max-age=0, must-revalidate",
  };
}

const SECTIONS = [
  { id: "kaj-gre-kam", label: "Kaj gre kam" },
  { id: "anonimni-id", label: "Tvoj anonimni ID" },
  { id: "izbris", label: "Izbris in pravice" },
] as const;

/** Read from app code: every key Vidik writes to localStorage. */
const LOCAL: { name: string; what: string; key: string; leaves?: true }[] = [
  {
    name: "Barvna tema",
    what: "Svetla ali temna.",
    key: "theme",
  },
  {
    name: "Moje branje",
    what: "Mediji, ki si jih izbral na strani Mediji.",
    key: "vidik:mediji:moje-branje",
  },
  {
    name: "Utrinki",
    what: "Katere zgodbe si videl, skril ali shranil.",
    key: "vidik.utrinki.v1.*",
  },
  {
    name: "Anonimni ID",
    what: "Naključna oznaka te naprave. Edino, kar gre od tu naprej.",
    key: ANONYMOUS_USER_ID_KEY,
    leaves: true,
  },
];

const SENT: { to: string; name: string; what: ReactNode }[] = [
  {
    to: "PostHog",
    name: "Analitika obiskov",
    what: "Obiskane strani, tip naprave in brskalnika, čas dostopa, IP naslov (anonimiziran), uporaba Utrinkov in anonimni ID.",
  },
  {
    to: "Vidik",
    name: "Glasovi o medijih",
    what: "Tvoj glas in anonimni ID, nič drugega.",
  },
  {
    to: "Feedback Fish",
    name: "Sporočila",
    what: (
      <>
        Kar sam napišeš v obrazec na strani{" "}
        <Link
          to={href("/kontakt")}
          className="text-link font-semibold underline-offset-3 hover:underline"
        >
          Kontakt
        </Link>
        .
      </>
    ),
  },
  {
    to: "Cloudflare",
    name: "Gostovanje",
    what: "Kot pri vsaki spletni strani strežnik ob zahtevi vidi tvoj IP naslov in naslov strani.",
  },
];

export default function PrivacyPolicyPage({}: Route.ComponentProps) {
  return (
    <div className="mx-auto max-w-6xl px-1 pt-2 pb-32 md:pt-8">
      <header className="max-w-3xl">
        <h1 className="text-primary text-[2.1rem] leading-[1.05] font-bold tracking-tight text-balance md:text-6xl">
          Politika zasebnosti
        </h1>
        <p className="text-primary/75 mt-5 max-w-2xl text-lg leading-snug md:text-xl">
          Za branje Vidika ne potrebuješ računa in ne prikazujemo oglasov. Tu
          je vse, kar si zapomnimo, kam gre in kako to izbrišeš.
        </p>
        <p className="text-primary/55 mt-4 text-sm">
          Nazadnje posodobljeno {formatSlovenianLongDate(LAST_UPDATED)}
        </p>
      </header>

      <div className="mt-12 grid gap-10 md:mt-16 lg:grid-cols-[13rem_1fr] lg:gap-16">
        <PageToc items={SECTIONS} />

        <div className="min-w-0 space-y-20 md:space-y-28">
          <section id="kaj-gre-kam" className="scroll-mt-24">
            <SectionTitle>Večina ostane pri tebi</SectionTitle>
            <Prose>
              <p>
                Nastavitve in shranjene zgodbe ostanejo v tvojem brskalniku.
                Strežniki dobijo le to, kar potrebujejo za analitiko, glasove
                in sporočila.
              </p>
            </Prose>
            <FlowDiagram />
          </section>

          <section id="anonimni-id" className="scroll-mt-24">
            <SectionTitle>Tvoj anonimni ID</SectionTitle>
            <Prose>
              <p>
                Ob prvem obisku tvoj brskalnik dobi naključno oznako. Z njo
                analitika šteje obiske iste naprave skupaj, glas o mediju pa
                ostane eden, tudi ko ga spremeniš. Ne vsebuje imena, e-pošte ali
                česar koli drugega o tebi.
              </p>
            </Prose>
            <DeviceIdPanel />
          </section>

          <section id="izbris" className="scroll-mt-24">
            <SectionTitle>Izbris in pravice</SectionTitle>
            <Prose>
              <p>
                Imaš pravico do dostopa do svojih podatkov, njihovega popravka in
                izbrisa.
              </p>
              <p>
                <strong>Na tej napravi</strong> vse izbrišeš sam: zgoraj s
                pritiskom na »Počisti to napravo« ali v nastavitvah brskalnika,
                kjer počistiš podatke strani vidik.si.
              </p>
              <p>
                <strong>Na strežnikih</strong> so glasovi in analitika povezani
                le z anonimnim ID-jem, zato ga potrebujemo, da najdemo tvoje
                podatke. Pošlji ga na{" "}
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  className="text-link font-semibold underline-offset-3 hover:underline"
                >
                  {CONTACT_EMAIL}
                </a>
                . Ko napravo počistiš, ID izgine, in tvojih starih podatkov ne
                moremo več povezati s tabo.
              </p>
            </Prose>
          </section>
        </div>
      </div>
    </div>
  );
}

function FlowDiagram() {
  return (
    <div className="mt-10 grid items-stretch gap-3 md:grid-cols-[1fr_auto_1.15fr] md:gap-0">
      <Panel title="V tvojem brskalniku">
        <ul className="divide-primary/8 divide-y">
          {LOCAL.map((item) => (
            <li key={item.key} className="py-3.5 first:pt-0 last:pb-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-semibold">{item.name}</span>
                {item.leaves && (
                  <span className="text-link inline-flex shrink-0 items-center gap-1 text-xs font-semibold">
                    gre naprej
                    <ArrowRight className="size-3.5" aria-hidden />
                  </span>
                )}
              </div>
              <p className="text-primary/70 mt-0.5 text-[15px] leading-snug">
                {item.what}
              </p>
              <code className="text-primary/55 mt-1.5 inline-block font-mono text-xs break-all">
                {item.key}
              </code>
            </li>
          ))}
        </ul>
      </Panel>

      <div
        aria-hidden
        className="flex items-center justify-center md:w-14 md:flex-col"
      >
        <span className="bg-primary/15 hidden w-px flex-1 md:block" />
        <span className="text-link border-link/40 flex size-9 rotate-90 items-center justify-center rounded-full border md:rotate-0">
          <ArrowRight className="size-4" />
        </span>
        <span className="bg-primary/15 hidden w-px flex-1 md:block" />
      </div>

      <Panel title="Na strežnikih">
        <ul className="divide-primary/8 divide-y">
          {SENT.map((item) => (
            <li key={item.name} className="py-3.5 first:pt-0 last:pb-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-semibold">{item.name}</span>
                <span className="text-primary/55 shrink-0 text-xs font-semibold">
                  {item.to}
                </span>
              </div>
              <p className="text-primary/70 mt-0.5 text-[15px] leading-snug">
                {item.what}
              </p>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="bg-surface-light shadow-vidik rounded-2xl p-5 md:p-6">
      <h3 className="text-primary mb-4 text-lg font-bold tracking-tight">
        {title}
      </h3>
      {children}
    </div>
  );
}

/** Shows this browser's anonymous ID and lets the reader copy or wipe it. */
function DeviceIdPanel() {
  const [id, setId] = useState<string | null | undefined>(undefined);
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(ANONYMOUS_USER_ID_KEY);
      setId(raw ? unwrapStoredUserId(raw) || null : null);
    } catch {
      setId(null);
    }
  }, []);

  async function copy() {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked: the ID stays selectable on screen.
    }
  }

  function wipe() {
    try {
      localStorage.clear();
      sessionStorage.clear();
      for (const c of document.cookie.split(";")) {
        const name = c.split("=")[0]?.trim();
        if (name) {
          document.cookie = `${name}=; Max-Age=0; path=/`;
          document.cookie = `${name}=; Max-Age=0; path=/; domain=.${location.hostname}`;
        }
      }
      window.posthog?.reset();
    } finally {
      location.reload();
    }
  }

  const mailto = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
    "Izbris podatkov",
  )}&body=${encodeURIComponent(
    `Prosim, izbrišite podatke, povezane z ID-jem:\n${id ?? ""}\n`,
  )}`;

  return (
    <div className="bg-surface-light shadow-vidik mt-10 rounded-2xl p-5 md:p-7">
      <div className="text-primary/60 text-sm font-medium">
        ID te naprave
      </div>
      <div className="mt-2 flex items-center gap-3">
        <code
          className={cn(
            "min-w-0 flex-1 font-mono text-base break-all select-all md:text-xl",
            id ? "text-primary" : "text-primary/45",
          )}
        >
          {id === undefined
            ? "…"
            : (id ?? "Ta naprava še nima ID-ja.")}
        </code>
        {id && (
          <button
            type="button"
            onClick={copy}
            className="border-primary/15 hover:border-primary/40 hover:bg-primary/[0.04] inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors duration-200"
          >
            {copied ? (
              <Check className="size-4" aria-hidden />
            ) : (
              <Copy className="size-4" aria-hidden />
            )}
            <span aria-live="polite">{copied ? "Kopirano" : "Kopiraj"}</span>
          </button>
        )}
      </div>

      <div className="border-primary/10 mt-6 flex flex-wrap items-center gap-3 border-t pt-5">
        {confirming ? (
          <>
            <p className="text-primary/80 basis-full text-[15px] leading-snug">
              Izbrisali bomo temo, izbor medijev, Utrinke in ID na tej napravi.
              Glasovi na strežniku ostanejo, a brez ID-ja jih ne bomo mogli
              najti.
            </p>
            <button
              type="button"
              onClick={wipe}
              className="inline-flex items-center gap-2 bg-primary text-primary-text rounded-full px-4 py-2 text-sm font-semibold transition-opacity duration-200 hover:opacity-85"
            >
              <Trash2 className="size-4" aria-hidden />
              Da, počisti
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="text-primary/70 hover:text-primary rounded-full px-3 py-2 text-sm font-semibold transition-colors"
            >
              Prekliči
            </button>
          </>
        ) : (
          <>
            {id && (
              <a
                href={mailto}
                className="bg-primary text-primary-text inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-opacity duration-200 hover:opacity-85"
              >
                <Mail className="size-4" aria-hidden />
                Zahtevaj izbris na strežniku
              </a>
            )}
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="border-primary/15 hover:border-primary/40 hover:bg-primary/[0.04] inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors duration-200"
            >
              <Trash2 className="size-4" aria-hidden />
              Počisti to napravo
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-primary mb-5 text-2xl leading-tight font-bold tracking-tight text-balance md:text-[2rem]">
      {children}
    </h2>
  );
}

function Prose({ children }: { children: ReactNode }) {
  return (
    <div className="text-primary/80 [&_strong]:text-primary max-w-[65ch] space-y-4 text-[17px] leading-relaxed [&_strong]:font-semibold">
      {children}
    </div>
  );
}

export function meta({ location }: Route.MetaArgs) {
  return getSeoMetas({
    title: "Politika zasebnosti | Vidik",
    description:
      "Kaj si Vidik zapomni, kam gre in kako to izbrišeš. Brez računa in brez oglasov.",
    pathname: location.pathname,
  });
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <ErrorComponent error={error} />;
}
