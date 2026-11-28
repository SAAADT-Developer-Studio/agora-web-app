import { breadcrumbJsonLd, faqPageJsonLd, getSeoMetas } from "~/lib/seo";
import type { Route } from "./+types/bias-methodology";
import { ErrorComponent } from "~/components/error-component";
import { getAppContext } from "~/lib/appContext";
import { MEDIA_LANDSCAPE_CACHE_KEY } from "~/lib/kvCache/keys";
import {
  LANDSCAPE_TTL_SECONDS,
  fetchMediaLandscape,
} from "~/lib/services/mediaLandscape";
import { METHODOLOGY_FAQS } from "~/components/metodologija/content";
import { toMethodologyData } from "~/components/metodologija/data";
import { VariantSwitcher, useVariant } from "~/components/metodologija/shared";
import { VariantVodnik } from "~/components/metodologija/variant-vodnik";
import { VariantAtlas } from "~/components/metodologija/variant-atlas";
import { VariantVprasanja } from "~/components/metodologija/variant-vprasanja";

export async function loader({ context }: Route.LoaderArgs) {
  const { db, kvCache, measurer } = getAppContext(context);
  try {
    // Same KV entry as /mediji, so the two pages share one warm cache.
    const landscape = await measurer.time("fetchMediaLandscape", () =>
      kvCache.cached(() => fetchMediaLandscape(db), {
        key: MEDIA_LANDSCAPE_CACHE_KEY,
        expirationTtl: LANDSCAPE_TTL_SECONDS,
      }),
    );
    return toMethodologyData(landscape);
  } catch (error) {
    // The method text stands on its own; outlet data is a bonus.
    console.error("metodologija: media landscape unavailable", error);
    return null;
  }
}

export function headers() {
  // Prevent caching, for now, since we have some sort of caching issue
  return {
    "Cache-Control": "max-age=0, must-revalidate",
  };
}

export default function BiasMethodologyPage({
  loaderData,
}: Route.ComponentProps) {
  const variant = useVariant();
  return (
    <>
      {variant === "a" && <VariantVodnik data={loaderData} />}
      {variant === "b" && <VariantAtlas data={loaderData} />}
      {variant === "c" && <VariantVprasanja data={loaderData} />}
      <VariantSwitcher />
    </>
  );
}

export function meta({ location }: Route.MetaArgs) {
  return getSeoMetas({
    title: "Kako ocenjujemo medije | Vidik",
    description:
      "Kako Vidik ocenjuje politično usmeritev slovenskih medijev, kako iz teh ocen nastane trak pokritosti pod vsako zgodbo in kdaj je zgodba spregledana na eni strani.",
    pathname: location.pathname,
    keywords:
      "metodologija, medijska pristranskost, ocena medijev, Caporusso, Besednjak Valič, vidik",
    jsonLd: [
      faqPageJsonLd(METHODOLOGY_FAQS),
      breadcrumbJsonLd([
        { name: "Domov", path: "/" },
        { name: "Metodologija", path: "/metodologija" },
      ]),
    ],
  });
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <ErrorComponent error={error} />;
}
