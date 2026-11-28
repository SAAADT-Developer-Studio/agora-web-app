import {
  data,
  useSearchParams,
  type ShouldRevalidateFunctionArgs,
} from "react-router";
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
import { VersionVodnik } from "~/components/volitve/version-vodnik";
import { VersionKdoOKom } from "~/components/volitve/version-kdo-o-kom";
import { VersionDnevnik } from "~/components/volitve/version-dnevnik";
import {
  VersionSwitch,
  parseVersion,
} from "~/components/volitve/version-switch";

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

/** Switching versions only changes `?v`; the data stays the same. */
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (currentUrl.pathname === nextUrl.pathname) return false;
  return defaultShouldRevalidate;
}

export default function VolitvePage({ loaderData }: Route.ComponentProps) {
  const [searchParams] = useSearchParams();
  const version = parseVersion(searchParams.get("v"));
  const { coverage, phase, today } = loaderData;
  return (
    <Page className="text-primary pb-32">
      {version === "a" && <VersionVodnik coverage={coverage} phase={phase} />}
      {version === "b" && <VersionKdoOKom coverage={coverage} phase={phase} />}
      {version === "c" && (
        <VersionDnevnik coverage={coverage} phase={phase} today={today} />
      )}
      <VersionSwitch current={version} />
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
