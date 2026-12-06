import type { Route } from "./+types/home";

import { HomeFeed } from "~/components/home-feed";
import { getSeoMetas, itemListJsonLd, SITE_URL } from "~/lib/seo";
import { fetchHomeArticlesData } from "~/lib/services/storyRanking";
import { storyRankOrderFromEnv } from "~/lib/storyRankOrder";
import { fetchRandomProviders } from "~/lib/services/randomProviders";
import { getEnv } from "~/utils/getEnv";
import { data } from "react-router";
import { getMaxAge } from "~/utils/getMaxAge";
import { ErrorComponent } from "~/components/error-component";
import { getAppContext } from "~/lib/appContext";
import { ELECTION_CACHE_KEY, homeCacheKey } from "~/lib/kvCache/keys";
import {
  ELECTION_TTL_SECONDS,
  fetchElectionCoverage,
} from "~/lib/services/electionCoverage";
import { PROMOTE_UNTIL } from "~/lib/elections/lokalne2026";

export function meta({ loaderData, location }: Route.MetaArgs) {
  const homeStories = (loaderData?.articles?.home ?? []).filter(
    (item): item is typeof item & { to: string } => Boolean(item.to),
  );
  return getSeoMetas({
    title: "Vidik - Slovenske novice iz vseh vidikov",
    description:
      "Vidik je platforma, ki združuje novice iz vseh slovenskih medijev. Odkrijte, kako različni mediji poročajo o istih dogodkih in razumejte zgodbo z vseh vidikov.",
    pathname: location.pathname,
    keywords:
      "vidik, vidik slovenija, slovenske novice, ground news slovenia, ground news slovenija, aktualno, novice brez pristranskosti, medijska pristranskost, politika, gospodarstvo, šport, kriminal, kultura, zdravje, okolje, lokalno, slovenski mediji, objektivne novice, news aggregator slovenia",
    ogType: "website",
    jsonLd: homeStories.length
      ? [
          itemListJsonLd({
            name: "Aktualne slovenske zgodbe na Vidiku",
            url: `${SITE_URL}/`,
            items: homeStories.map((story) => ({
              name: story.title,
              path: story.to,
            })),
          }),
        ]
      : [],
  });
}

export function headers({ loaderHeaders }: Route.HeadersArgs) {
  return loaderHeaders;
}

export async function loader({ context }: Route.LoaderArgs) {
  const { db, kvCache, measurer, cloudflare } = getAppContext(context);
  const storyRankOrder = storyRankOrderFromEnv(cloudflare.env);

  const articles = await measurer.time(
    "fetchHomeArticlesData",
    async () =>
      await kvCache.cached(
        async () =>
          await fetchHomeArticlesData({
            db,
            storyRankOrder,
          }),
        {
          key: homeCacheKey(storyRankOrder),
          expirationTtl: 10 * 60,
        },
      ),
  );

  const randomProviders = fetchRandomProviders({ db });

  // Streamed: the election strip renders without counts until this lands.
  const election =
    Date.now() < Date.parse(PROMOTE_UNTIL)
      ? kvCache
          .cached(() => fetchElectionCoverage(db), {
            key: ELECTION_CACHE_KEY,
            expirationTtl: ELECTION_TTL_SECONDS,
          })
          .catch((error: unknown) => {
            console.error("Election coverage failed", error);
            return null;
          })
      : Promise.resolve(null);

  const maxAge = await getMaxAge(kvCache);

  return data(
    {
      articles,
      randomProviders,
      election,
      env: getEnv(),
    },
    {
      headers: {
        "Cache-Control": `max-age=${maxAge}, s-maxage=${maxAge}, stale-while-revalidate=${5 * 60}, stale-if-error=${3 * 60 * 60}`,
      },
    },
  );
}

export default function Home({ loaderData }: Route.ComponentProps) {
  return (
    <HomeFeed
      articles={loaderData.articles}
      randomProviders={loaderData.randomProviders}
      election={loaderData.election}
    />
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <ErrorComponent error={error} />;
}
