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
    name: "ID za glasovanje",
    what: "Naključna oznaka, ki nastane, ko prvič glasuješ o mediju. Z njo vemo, da gre za isti glas, če ga kasneje spremeniš.",
  },
];

const ON_SERVER: Row[] = [
  {
    name: "Analitika obiskov",
    what: (
      <>
        Obiskane strani, tip naprave in brskalnika, čas dostopa in IP naslov
        (anonimiziran). Merimo jo s storitvijo PostHog, da vemo, katere strani
        so uporabne. PostHog v brskalniku shrani naključni ID obiskovalca, da
        obiske iste naprave šteje skupaj.
      </>
    ),
  },
  {
    name: "Glasovi o medijih",
    what: "Tvoj glas in naključni ID za glasovanje. Ime, e-pošta ali drugi podatki o tebi niso del glasu.",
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

      <div className="mt-12 max-w-3xl space-y-16 md:mt-16 md:space-y-20">
        <section>
          <SectionTitle>Samo v tvojem brskalniku</SectionTitle>
          <Prose>
            <p>
              Te nastavitve so shranjene v tvojem brskalniku in jih ne
              pošiljamo nikamor. Izjema je ID za glasovanje, ki ga pošljemo
              skupaj z glasom.
            </p>
          </Prose>
          <Rows rows={ON_DEVICE} />
        </section>

        <section>
          <SectionTitle>Na naših strežnikih</SectionTitle>
          <Rows rows={ON_SERVER} />
        </section>

        <section>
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
              </a>{" "}
              in pripiši ID za glasovanje, če ga imaš.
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

function Rows({ rows }: { rows: Row[] }) {
  return (
    <dl className="border-primary/10 mt-6 border-b">
      {rows.map((r) => (
        <div
          key={r.name}
          className="border-primary/10 grid gap-1 border-t py-4 sm:grid-cols-[11rem_1fr] sm:gap-6"
        >
          <dt className="text-primary font-semibold">{r.name}</dt>
          <dd className="text-primary/75 leading-relaxed">{r.what}</dd>
        </div>
      ))}
    </dl>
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
