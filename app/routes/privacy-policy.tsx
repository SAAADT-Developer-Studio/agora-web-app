import type { ReactNode } from "react";
import { Link, href } from "react-router";
import { getSeoMetas } from "~/lib/seo";
import type { Route } from "./+types/privacy-policy";
import { ErrorComponent } from "~/components/error-component";
import { formatSlovenianLongDate } from "~/lib/date";

export const LAST_UPDATED = new Date("2026-11-28");

export function headers() {
  // Prevent caching, for now, since we have some sort of caching issue
  return {
    "Cache-Control": "max-age=0, must-revalidate",
  };
}

type Row = { name: string; what: ReactNode };

/** Lives only in localStorage; never sent to us unless noted. */
const ON_DEVICE: Row[] = [
  { name: "Barvna tema", what: "Ali uporabljaš svetlo ali temno temo." },
  {
    name: "Moje branje",
    what: "Medije, ki si jih izbral na strani Mediji, da vidiš svojo mešanico virov.",
  },
  {
    name: "Utrinki",
    what: "Katere zgodbe si že videl, skril ali shranil, in kje si nazadnje ostal.",
  },
  {
    name: "Anonimni ID",
    what: "Naključna oznaka, ki nastane ob prvem obisku. Z njo analitika šteje obiske iste naprave skupaj, tvoj glas pa ostane isti, če ga spremeniš.",
  },
];

const ON_SERVER: Row[] = [
  {
    name: "Analitika obiskov",
    what: (
      <>
        Obiskane strani, tip naprave in brskalnika, čas dostopa in IP naslov
        (anonimiziran). Merimo jo s storitvijo PostHog, da vemo, katere strani
        so uporabne. Obiske iste naprave poveže anonimni ID.
      </>
    ),
  },
  {
    name: "Glasovi o medijih",
    what: "Tvoj glas in anonimni ID. Ime, e-pošta ali drugi podatki o tebi niso del glasu.",
  },
  {
    name: "Povratne informacije",
    what: (
      <>
        Kar nam sam pošlješ prek obrazca na strani{" "}
        <Link
          to={href("/kontakt")}
          className="text-link font-semibold hover:underline"
        >
          Kontakt
        </Link>
        . Obrazec deluje prek storitve Feedback Fish.
      </>
    ),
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
          Za branje Vidika ne potrebuješ računa. Tu je vse, kar se ob obisku
          shrani, kje in zakaj.
        </p>
        <p className="text-primary/55 mt-4 text-sm">
          Nazadnje posodobljeno {formatSlovenianLongDate(LAST_UPDATED)}
        </p>
      </header>

      <div className="mt-12 space-y-16 md:mt-16 md:space-y-20">
        <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
          <Panel
            title="Samo v tvojem brskalniku"
            note="Ostane na tvoji napravi. Izjema je anonimni ID, ki ga pošljemo z analitiko in glasovi."
            rows={ON_DEVICE}
          />
          <Panel
            title="Na naših strežnikih"
            note="To, kar pride do nas ali do storitev, ki jih uporabljamo."
            rows={ON_SERVER}
          />
        </div>

        <section className="max-w-3xl">
          <SectionTitle>Kako podatke izbrišeš</SectionTitle>
          <Prose>
            <p>
              Vse, kar je shranjeno v brskalniku, izbrišeš tako, da v
              nastavitvah brskalnika počistiš podatke strani vidik.si. Tvoji
              glasovi ostanejo, a jih nihče več ne more povezati s tvojo
              napravo.
            </p>
            <p>
              Imaš pravico do dostopa do svojih podatkov, njihovega popravka
              in izbrisa. Če želiš, da izbrišemo glasove ali analitiko, nam piši
              na{" "}
              <a
                href="mailto:info@vidik.si"
                className="text-link font-semibold hover:underline"
              >
                info@vidik.si
              </a>
              .
            </p>
          </Prose>
        </section>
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
    <div className="text-primary/80 max-w-[65ch] space-y-4 text-[17px] leading-relaxed">
      {children}
    </div>
  );
}

function Panel({
  title,
  note,
  rows,
}: {
  title: string;
  note: string;
  rows: Row[];
}) {
  return (
    <section className="bg-surface-light shadow-vidik rounded-2xl p-5 md:p-7">
      <h2 className="text-primary text-xl font-bold tracking-tight md:text-2xl">
        {title}
      </h2>
      <p className="text-primary/60 mt-1.5 text-[15px] leading-snug">{note}</p>
      <dl className="divide-primary/10 mt-5 divide-y">
        {rows.map((r) => (
          <div key={r.name} className="py-3.5 first:pt-0 last:pb-0">
            <dt className="text-primary font-semibold">{r.name}</dt>
            <dd className="text-primary/75 mt-0.5 leading-relaxed">{r.what}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function meta({ location }: Route.MetaArgs) {
  return getSeoMetas({
    title: "Politika zasebnosti | Vidik",
    description:
      "Kateri podatki se ob obisku Vidika shranijo, kje in zakaj, ter kako jih izbrišeš.",
    pathname: location.pathname,
  });
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <ErrorComponent error={error} />;
}
