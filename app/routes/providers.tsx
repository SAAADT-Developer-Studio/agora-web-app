import { Link, data, href } from "react-router";
import { ArrowRight } from "lucide-react";
import { ErrorComponent } from "~/components/error-component";
import type { Route } from "./+types/providers";
import { getSeoMetas } from "~/lib/seo";
import { getAppContext } from "~/lib/appContext";
import { MEDIA_LANDSCAPE_CACHE_KEY } from "~/lib/kvCache/keys";
import {
  LANDSCAPE_TTL_SECONDS,
  fetchMediaLandscape,
} from "~/lib/services/mediaLandscape";
import { Page } from "~/components/page";
import {
  OutletAtlas,
  ReadersVsVidik,
  toAtlasOutlets,
} from "~/components/mediji/outlet-atlas";

export async function loader({ context }: Route.LoaderArgs) {
  const { db, kvCache, measurer } = getAppContext(context);

  const landscape = await measurer.time("fetchMediaLandscape", () =>
    kvCache.cached(() => fetchMediaLandscape(db), {
      key: MEDIA_LANDSCAPE_CACHE_KEY,
      expirationTtl: LANDSCAPE_TTL_SECONDS,
    }),
  );

  return data(toAtlasOutlets(landscape.outlets), {
    headers: { "Cache-Control": "max-age=60, s-maxage=60" },
  });
}

export function headers() {
  // Prevent caching, for now, since we have some sort of caching issue
  return {
    "Cache-Control": "max-age=0, must-revalidate",
  };
}

export default function ProvidersPage({ loaderData }: Route.ComponentProps) {
  return (
    <Page className="text-primary pb-24">
      <header className="mb-10 grid gap-4 md:mb-14 md:grid-cols-[1fr_22rem] md:items-end md:gap-12">
        <h1 className="text-[2.1rem] leading-[1.02] font-bold tracking-tight text-balance md:text-6xl">
          Kje stoji kateri medij
        </h1>
        <p className="text-primary/70 text-[15px] leading-snug md:pb-1.5 md:text-base">
          Vsak slovenski medij na Vidiku ima eno oceno politične usmeritve.
          Izberi medij in poglej, ali se bralci z nami strinjajo.{" "}
          <Link
            to={href("/metodologija")}
            className="text-link font-semibold whitespace-nowrap hover:underline"
          >
            Kako ocenjujemo
          </Link>
        </p>
      </header>

      <OutletAtlas outlets={loaderData} />

      <section className="mt-24 grid gap-8 md:mt-32 lg:grid-cols-[20rem_1fr] lg:gap-16">
        <div>
          <h2 className="text-2xl leading-tight font-bold tracking-tight text-balance md:text-[2rem]">
            Kje se bralci ne strinjajo z nami
          </h2>
          <p className="text-primary/70 mt-4 leading-relaxed">
            Na profilu medija lahko vsak glasuje, kam ga uvršča. Glasovi ocene
            ne spremenijo samodejno, so pa javni. Na vrhu so mediji, pri katerih
            je razkorak največji.
          </p>
          <a
            href="#mediji"
            className="text-link mt-5 inline-flex items-center gap-1.5 text-sm font-semibold hover:underline"
          >
            Izberi medij in glasuj
            <ArrowRight className="size-4" />
          </a>
        </div>
        <ReadersVsVidik outlets={loaderData} />
      </section>
    </Page>
  );
}

export function meta({ location }: Route.MetaArgs): Route.MetaDescriptors {
  return getSeoMetas({
    title: "Mediji | Vidik",
    description:
      "Kje stoji kateri slovenski medij: ocene politične usmeritve vseh medijev na Vidiku in kako se z njimi strinjajo bralci.",
    pathname: location.pathname,
    keywords:
      "vidik, mediji, slovenski mediji, medijska pristranskost, novičarske organizacije",
    ogType: "website",
  });
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <ErrorComponent error={error} />;
}
