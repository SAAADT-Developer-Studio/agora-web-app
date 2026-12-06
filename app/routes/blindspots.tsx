import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { data, href, Link } from "react-router";
import type { Route } from "./+types/blindspots";
import {
  BLINDSPOT_COLUMNS,
  BlindspotRow,
  hasBlindspotLink,
} from "~/components/blindspots";
import { ErrorComponent } from "~/components/error-component";
import { Page } from "~/components/page";
import { getAppContext } from "~/lib/appContext";
import { blindspotsCacheKey } from "~/lib/kvCache/keys";
import {
  breadcrumbJsonLd,
  collectionPageJsonLd,
  faqPageJsonLd,
  getSeoMetas,
  itemListJsonLd,
  SITE_URL,
} from "~/lib/seo";
import { fetchBlindspotsData } from "~/lib/services/storyRanking";
import { storyRankOrderFromEnv } from "~/lib/storyRankOrder";
import { cn } from "~/lib/utils";
import { biasKeyToColor } from "~/utils/biasKeyToColor";
import {
  BLINDSPOT_MIN_PERCENT,
  BLINDSPOT_MIN_RATED,
  type BlindspotSide,
} from "~/utils/blindspots";
import { getMaxAge } from "~/utils/getMaxAge";

const BLINDSPOTS_TITLE =
  "Spregledane zgodbe — kaj zamolčijo levi ali desni mediji | Vidik";
const BLINDSPOTS_DESCRIPTION =
  "Zgodbe iz slovenskih medijev, o katerih poroča večinoma ena stran političnega spektra. Odkrijte, katere novice spregledajo levi ali desni mediji.";

const BLINDSPOTS_FAQS = [
  {
    question: "Kaj je spregledana zgodba na Vidiku?",
    answer: `Spregledana zgodba je novica z vsaj ${BLINDSPOT_MIN_RATED} ocenjenimi članki, pri kateri najmanj ${BLINDSPOT_MIN_PERCENT} % poročanja prihaja z leve ali z desne strani političnega spektra slovenskih medijev.`,
  },
  {
    question: "Kako Vidik določi politično usmeritev medijev?",
    answer:
      "Vidik združuje javne raziskave slovenskega medijskega prostora, analizo lastništva in uredniške drže ter javno glasovanje bralcev na profilih posameznih medijev.",
  },
];

export async function loader({ context }: Route.LoaderArgs) {
  const { db, kvCache, measurer, cloudflare } = getAppContext(context);
  const storyRankOrder = storyRankOrderFromEnv(cloudflare.env);

  const blindspots = await measurer.time("fetchBlindspotsData", () =>
    kvCache.cached(() => fetchBlindspotsData({ db, storyRankOrder }), {
      key: blindspotsCacheKey(storyRankOrder),
      expirationTtl: 10 * 60,
    }),
  );

  const maxAge = await getMaxAge(kvCache);

  return data(
    { blindspots },
    {
      headers: {
        "Cache-Control": `max-age=${maxAge}, s-maxage=${maxAge}, stale-while-revalidate=${5 * 60}, stale-if-error=${3 * 60 * 60}`,
      },
    },
  );
}

export function headers({ loaderHeaders }: Route.HeadersArgs) {
  return loaderHeaders;
}

export function meta({ loaderData, location }: Route.MetaArgs) {
  const left = (loaderData?.blindspots?.left ?? []).filter(hasBlindspotLink);
  const right = (loaderData?.blindspots?.right ?? []).filter(hasBlindspotLink);
  const combined = [...left, ...right];

  return getSeoMetas({
    title: BLINDSPOTS_TITLE,
    description: BLINDSPOTS_DESCRIPTION,
    pathname: location.pathname,
    keywords:
      "spregledane zgodbe, medijska pristranskost, blindspot slovenija, levi mediji, desni mediji, slovenske novice, vidik",
    ogType: "website",
    jsonLd: [
      collectionPageJsonLd({
        name: "Spregledane zgodbe",
        description: BLINDSPOTS_DESCRIPTION,
        url: `${SITE_URL}${location.pathname}`,
      }),
      breadcrumbJsonLd([
        { name: "Domov", path: "/" },
        { name: "Spregledane zgodbe", path: location.pathname },
      ]),
      ...(combined.length
        ? [
            itemListJsonLd({
              name: "Aktualne spregledane zgodbe v slovenskih medijih",
              url: `${SITE_URL}${location.pathname}`,
              items: combined.map((story) => ({
                name: story.title,
                path: story.to,
              })),
            }),
          ]
        : []),
      faqPageJsonLd(BLINDSPOTS_FAQS),
    ],
  });
}

type SideFilter = "all" | BlindspotSide;

export default function BlindspotsPage({ loaderData }: Route.ComponentProps) {
  const [filter, setFilter] = useState<SideFilter>("all");
  const linked = {
    left: loaderData.blindspots.left.filter(hasBlindspotLink),
    right: loaderData.blindspots.right.filter(hasBlindspotLink),
  };

  const visibleColumns =
    filter === "all"
      ? BLINDSPOT_COLUMNS
      : BLINDSPOT_COLUMNS.filter((c) => c.side === filter);

  return (
    <Page className="text-primary pb-20">
      <header className="mb-8 grid gap-4 md:mb-12 md:grid-cols-[1fr_24rem] md:items-end md:gap-12">
        <div>
          <p className="text-primary/50 mb-2 text-xs font-semibold tracking-wider uppercase">
            Medijska pristranskost v Sloveniji
          </p>
          <h1 className="text-[2.1rem] leading-[1.04] font-bold tracking-tight text-balance md:text-5xl">
            Spregledane zgodbe
          </h1>
        </div>
        <p className="text-primary/70 text-[15px] leading-snug md:pb-1 md:text-base">
          Zgodbe z vsaj {BLINDSPOT_MIN_RATED} ocenjenimi članki, pri katerih{" "}
          {BLINDSPOT_MIN_PERCENT} % ali več poročanja prihaja z ene strani
          političnega spektra.{" "}
          <Link
            to={href("/metodologija")}
            className="text-link font-semibold whitespace-nowrap hover:underline"
          >
            Kako ocenjujemo
          </Link>
        </p>
      </header>

      <div
        role="tablist"
        aria-label="Filtriraj po strani političnega spektra"
        className="mb-6 flex flex-wrap gap-2"
      >
        {(
          [
            {
              key: "all",
              label: `Vse (${linked.left.length + linked.right.length})`,
            },
            {
              key: "left",
              label: `Spregledano na desni (${linked.left.length})`,
            },
            {
              key: "right",
              label: `Spregledano na levi (${linked.right.length})`,
            },
          ] as const
        ).map((tab) => {
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(tab.key)}
              className={cn(
                "cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                active
                  ? "bg-primary text-primary-text border-primary"
                  : "border-primary/15 text-primary/75 hover:bg-primary/5 hover:text-primary",
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div
        className={cn(
          "grid gap-4 md:gap-6",
          visibleColumns.length === 2 ? "md:grid-cols-2" : "max-w-3xl",
        )}
      >
        {visibleColumns.map((column) => (
          <section
            key={column.side}
            aria-labelledby={`blindspot-col-${column.side}`}
            className="bg-surface-light border-primary/10 rounded-xl border p-4 shadow-xs md:p-6"
          >
            <div className="mb-3 flex items-center gap-2">
              <span
                aria-hidden
                className={cn(
                  "size-2.5 rounded-full border-0",
                  biasKeyToColor(column.side),
                )}
              />
              <h2
                id={`blindspot-col-${column.side}`}
                className="text-primary font-bold tracking-wide uppercase"
              >
                {column.title}
              </h2>
            </div>
            <p className="text-primary/60 -mt-2 mb-4 text-sm">
              {column.description}
            </p>

            {linked[column.side].length === 0 ? (
              <p className="text-primary/50 py-8 text-center text-sm">
                {column.empty}
              </p>
            ) : (
              <ul className="divide-primary/10 -mx-2 divide-y">
                {linked[column.side].map((story) => (
                  <li key={story.id}>
                    <BlindspotRow
                      story={story}
                      side={column.side}
                      showTimestamp
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      <section className="border-primary/10 mt-14 grid gap-6 border-t pt-10 md:grid-cols-2 md:gap-10">
        {BLINDSPOTS_FAQS.map((faq) => (
          <div key={faq.question}>
            <h2 className="text-primary text-base font-bold">{faq.question}</h2>
            <p className="text-primary/70 mt-2 text-sm leading-relaxed">
              {faq.answer}
            </p>
          </div>
        ))}
      </section>

      <div className="bg-surface-light border-primary/10 mt-10 flex flex-col items-start justify-between gap-4 rounded-xl border p-5 sm:flex-row sm:items-center">
        <div>
          <p className="text-primary font-semibold">
            Želiš hiter pregled vseh današnjih zgodb?
          </p>
          <p className="text-primary/65 mt-0.5 text-sm">
            Prelistaj Utrinke ali preveri ocene politične usmeritve slovenskih
            medijev.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to={href("/utrinki")}
            prefetch="intent"
            className="bg-primary text-primary-text hover:bg-primary/90 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition-colors"
          >
            Odpri Utrinke
            <ArrowRight className="size-4" aria-hidden />
          </Link>
          <Link
            to={href("/mediji")}
            prefetch="intent"
            className="border-primary/15 text-primary hover:bg-primary/5 inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition-colors"
          >
            Ocene medijev
          </Link>
        </div>
      </div>
    </Page>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <ErrorComponent error={error} />;
}
