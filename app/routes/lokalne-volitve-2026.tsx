import { data } from "react-router";
import type { Route } from "./+types/lokalne-volitve-2026";
import { ErrorComponent } from "~/components/error-component";
import { Page } from "~/components/page";
import { getAppContext } from "~/lib/appContext";
import { getSeoMetas } from "~/lib/seo";
import { ELECTION_CACHE_KEY } from "~/lib/kvCache/keys";
import {
  ELECTION_TTL_SECONDS,
  fetchElectionCoverage,
} from "~/lib/services/electionCoverage";
import { electionPhase } from "~/lib/elections/lokalne2026";
import { ElectionPage } from "~/components/volitve/election-page";

const todayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Ljubljana",
});

export async function loader({ context }: Route.LoaderArgs) {
  const { db, kvCache, measurer } = getAppContext(context);
  const coverage = await measurer.time("fetchElectionCoverage", () =>
    kvCache.cached(() => fetchElectionCoverage(db), {
      key: ELECTION_CACHE_KEY,
      expirationTtl: ELECTION_TTL_SECONDS,
    }),
  );
  const now = new Date();
  return data(
    {
      coverage,
      phase: electionPhase(now),
      today: todayFormat.format(now),
    },
    { headers: { "Cache-Control": "max-age=300, s-maxage=300" } },
  );
}

export function headers({ loaderHeaders }: Route.HeadersArgs) {
  return loaderHeaders;
}

export default function VolitvePage({ loaderData }: Route.ComponentProps) {
  const { coverage, phase, today } = loaderData;
  return (
    <Page className="text-primary pb-24">
      <ElectionPage coverage={coverage} phase={phase} today={today} />
    </Page>
  );
}

export function meta({ location }: Route.MetaArgs): Route.MetaDescriptors {
  return getSeoMetas({
    title: "Lokalne volitve 2026: drugi krog | Vidik",
    description:
      "Drugi krog županskih volitev 29. novembra: v katerih občinah volite, kdo se pomeri v mestnih občinah in kako o kandidatih poročajo levi, sredinski in desni mediji.",
    pathname: location.pathname,
    keywords:
      "lokalne volitve 2026, drugi krog, županske volitve, Ljubljana, Maribor, Koper, Kranj, Nova Gorica, Ptuj, vidik",
    ogType: "website",
  });
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <ErrorComponent error={error} />;
}
