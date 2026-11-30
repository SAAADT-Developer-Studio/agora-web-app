import { ErrorComponent } from "~/components/error-component";
import type { Route } from "./+types/category";
import { isCategoryKey, type CategoryKeyValue } from "~/config";
import { categoryLabel } from "~/components/story-meta";
import { data, Link } from "react-router";
import { useMediaQuery } from "~/hooks/use-media-query";
import HeroArticles from "~/components/hero-articles";
import { Article } from "~/components/article";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Database } from "~/lib/db";
import { getMaxAge } from "~/utils/getMaxAge";
import type { ArticleType } from "~/lib/services/ranking";
import {
  createObservedRankSession,
  getStoryCategoryArticles,
  resolveObservedStoryRankRun,
  type ObservedRankSession,
} from "~/lib/services/storyRanking";
import { storyRankOrderFromEnv } from "~/lib/storyRankOrder";
import { getAppContext } from "~/lib/appContext";
import { getCategoryCacheKey } from "~/lib/kvCache/keys";
import { get } from "~/lib/fetcher";
import {
  breadcrumbJsonLd,
  CATEGORY_SEO,
  collectionPageJsonLd,
  getSeoMetas,
  SITE_URL,
} from "~/lib/seo";

async function fetchCategoryData(
  category: CategoryKeyValue,
  offset: number,
  count: number,
): Promise<{ articles: ArticleType[] }> {
  return await get<{ articles: ArticleType[] }>(
    `/api/category/${category}?count=${count}&offset=${offset}`,
  );
}

export async function fetchCategoryArticlesData({
  db,
  category,
  storyRankOrder = false,
  rankSession,
}: {
  db: Database;
  category: CategoryKeyValue;
  storyRankOrder?: boolean;
  /** Reuse across the home feed and category pages of one populate-cache call. */
  rankSession?: ObservedRankSession;
}) {
  const session = rankSession ?? createObservedRankSession();
  const observedRunId = await resolveObservedStoryRankRun(
    db,
    storyRankOrder,
    session,
  );
  const articles = await getStoryCategoryArticles({
    db,
    ignoredClusterIds: [],
    category,
    count: 21,
    offset: 0,
    observedRunId,
    rankSession: session,
  });
  return articles;
}

export function headers({ loaderHeaders }: Route.HeadersArgs) {
  return loaderHeaders;
}

export async function loader({ params, context }: Route.LoaderArgs) {
  const category = params.category;
  const { db, kvCache, measurer, cloudflare } = getAppContext(context);
  if (!isCategoryKey(category)) {
    throw new Response("Category Not Found", { status: 404 });
  }
  const storyRankOrder = storyRankOrderFromEnv(cloudflare.env);

  const articles = await measurer.time(
    "fetchCategoryArticles",
    async () =>
      await kvCache.cached(
        async () =>
          await fetchCategoryArticlesData({ db, category, storyRankOrder }),
        {
          key: getCategoryCacheKey(category, storyRankOrder),
          expirationTtl: 10 * 60,
        },
      ),
  );

  const maxAge = await getMaxAge(kvCache);

  return data(
    { articles },
    {
      headers: {
        "Cache-Control": `max-age=${maxAge}, s-maxage=${maxAge}, stale-while-revalidate=${5 * 60}, stale-if-error=${3 * 60 * 60}`,
      },
    },
  );
}

export default function CategoryPage({
  loaderData,
  params,
}: Route.ComponentProps) {
  const { articles } = loaderData;
  // Loader already 404s unknown categories; narrow for typed fetches.
  if (!isCategoryKey(params.category)) {
    throw new Error("Invalid category");
  }
  const category = params.category;

  const {
    data,
    fetchNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    hasNextPage,
  } = useInfiniteQuery({
    queryKey: ["category", category],
    queryFn: ({ pageParam }) => fetchCategoryData(category, pageParam ?? 0, 21),
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.articles.length === 21) {
        return allPages.length * 21;
      } else {
        return undefined;
      }
    },
    initialPageParam: 0,
    initialData: { pages: [{ articles }], pageParams: [0] },
    staleTime: 3 * 60 * 1000,
  });

  const isLarge = useMediaQuery("(min-width: 64rem)");
  const sliceEnd = isLarge ? 6 : 5;

  return (
    <div>
      <div className="mb-5 md:mb-8">
        <h1 className="text-primary text-[1.65rem] leading-tight font-bold tracking-tight md:text-4xl">
          {categoryLabel(category)}
        </h1>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-6 lg:grid-cols-3">
        <HeroArticles
          articles={data.pages[0].articles.slice(0, sliceEnd)}
          section={category}
        />
        {data.pages[0].articles.slice(sliceEnd).map((article) => (
          <Article key={article.id} {...article} section={category} />
        ))}
        {data.pages
          .slice(1)
          .map((page) =>
            page.articles.map((article) => (
              <Article key={article.id} {...article} section={category} />
            )),
          )}
        {isFetchingNextPage &&
          Array.from({ length: 6 }, (_, i) => <TileSkeleton key={i} />)}
      </div>
      <LoadMore
        loadedPages={data.pages.length}
        hasNextPage={hasNextPage}
        isFetching={isFetchingNextPage}
        failed={isFetchNextPageError}
        onLoad={fetchNextPage}
      />
    </div>
  );
}

function TileSkeleton() {
  return (
    <div
      aria-hidden
      className="border-primary/10 bg-primary/[0.05] h-[96px] rounded-xl border motion-safe:animate-pulse sm:h-[240px]"
    />
  );
}

/** Pages loaded on scroll before we ask; keeps the footer reachable. */
const AUTO_LOAD_PAGES = 4;

function LoadMore({
  loadedPages,
  hasNextPage,
  isFetching,
  failed,
  onLoad,
}: {
  loadedPages: number;
  hasNextPage: boolean;
  isFetching: boolean;
  failed: boolean;
  onLoad: () => void;
}) {
  const sentinelRef = useRef<HTMLDivElement>(null);
  // A failed page stops auto-loading so the sentinel doesn't retry in a loop.
  const autoLoad = hasNextPage && loadedPages < AUTO_LOAD_PAGES && !failed;

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !autoLoad || isFetching) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onLoad();
      },
      { rootMargin: "800px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [autoLoad, isFetching, onLoad]);

  if (!hasNextPage) {
    if (loadedPages < 2) return null;
    return (
      <p className="text-primary/50 mt-10 flex items-center gap-4 text-sm font-medium">
        <span className="bg-primary/10 h-px flex-1" />
        To so vse zgodbe
        <span className="bg-primary/10 h-px flex-1" />
      </p>
    );
  }

  if (autoLoad) {
    return <div ref={sentinelRef} aria-hidden className="h-px" />;
  }

  return (
    <div className="mt-10 flex flex-col items-center gap-3">
      {failed && !isFetching && (
        <p role="status" className="text-primary/75 text-sm">
          Več zgodb ni bilo mogoče naložiti.
        </p>
      )}
      <div className="flex w-full items-center gap-4">
        <span className="bg-primary/10 h-px flex-1" />
        <button
          type="button"
          onClick={() => onLoad()}
          disabled={isFetching}
          className="border-primary/15 text-primary/80 hover:border-primary/30 hover:bg-primary/5 hover:text-primary focus-visible:ring-electricblue focus-visible:ring-offset-surface inline-flex min-h-11 items-center gap-1.5 rounded-full border px-5 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60"
        >
          {isFetching ? "Nalagam …" : failed ? "Poskusi znova" : "Več zgodb"}
          <ChevronDown aria-hidden className="size-4" />
        </button>
        <span className="bg-primary/10 h-px flex-1" />
      </div>
    </div>
  );
}

export function meta({
  params,
  location,
}: Route.MetaArgs): Route.MetaDescriptors {
  if (!isCategoryKey(params.category)) {
    return getSeoMetas({
      title: "Kategorija ni najdena | Vidik",
      description: "Zahtevana kategorija ne obstaja.",
      pathname: location.pathname,
      noindex: true,
      includeSiteSchema: false,
    });
  }

  const seo = CATEGORY_SEO[params.category];
  const url = new URL(location.pathname || "/", SITE_URL).href;

  return getSeoMetas({
    title: seo.title,
    description: seo.description,
    pathname: location.pathname,
    keywords: seo.keywords,
    ogType: "website",
    jsonLd: [
      collectionPageJsonLd({
        name: seo.title,
        description: seo.description,
        url,
      }),
      breadcrumbJsonLd([
        { name: "Domov", path: "/" },
        { name: seo.title.replace(" | Vidik", ""), path: location.pathname },
      ]),
    ],
  });
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <ErrorComponent error={error} />;
}
