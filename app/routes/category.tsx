import { ErrorComponent } from "~/components/error-component";
import type { Route } from "./+types/category";
import { isCategoryKey, type CategoryKeyValue } from "~/config";
import { data, Link } from "react-router";
import { useMediaQuery } from "~/hooks/use-media-query";
import HeroArticles from "~/components/hero-articles";
import { Article } from "~/components/article";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ChevronDown, GalleryVerticalEnd } from "lucide-react";
import { useEffect, useRef } from "react";
import { utrinkiCategoryHref } from "~/lib/utrinki/model";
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
  itemListJsonLd,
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

  const { data, fetchNextPage, isFetchingNextPage, hasNextPage } =
    useInfiniteQuery({
      queryKey: ["category", category],
      queryFn: ({ pageParam }) =>
        fetchCategoryData(category, pageParam ?? 0, 21),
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

  const seo = CATEGORY_SEO[category];
  const categoryTitle = seo.title.replace(" | Vidik", "");

  return (
    <div className="">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3 md:mb-6">
        <div className="min-w-0">
          <nav
            aria-label="Drobtine"
            className="text-primary/55 mb-1.5 flex items-center gap-2 text-xs font-semibold tracking-wider uppercase"
          >
            <Link to="/" className="hover:text-link">
              Domov
            </Link>
            <span aria-hidden>·</span>
            <span className="text-primary/80">{categoryTitle}</span>
          </nav>
          <h1 className="text-primary text-2xl font-bold tracking-tight md:text-3xl">
            {categoryTitle}
          </h1>
          <p className="text-primary/65 mt-1 max-w-2xl text-sm text-pretty">
            {seo.description}
          </p>
        </div>
        <Link
          to={utrinkiCategoryHref(category)}
          prefetch="intent"
          className="border-primary/15 text-primary hover:bg-primary/5 inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors"
        >
          <GalleryVerticalEnd className="size-3.5" aria-hidden />
          Prelistaj v Utrinkih
        </Link>
      </header>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-6 lg:grid-cols-3">
        <HeroArticles articles={data.pages[0].articles.slice(0, sliceEnd)} />
        {data.pages[0].articles.slice(sliceEnd).map((article) => (
          <Article key={article.id} {...article} />
        ))}
        {data.pages
          .slice(1)
          .map((page) =>
            page.articles.map((article) => (
              <Article key={article.id} {...article} />
            )),
          )}
        {isFetchingNextPage &&
          Array.from({ length: 6 }, (_, i) => <TileSkeleton key={i} />)}
      </div>
      <LoadMore
        loadedPages={data.pages.length}
        hasNextPage={hasNextPage}
        isFetching={isFetchingNextPage}
        onLoad={fetchNextPage}
      />
    </div>
  );
}

function TileSkeleton() {
  return (
    <div
      aria-hidden
      className="border-primary/10 bg-primary/[0.05] h-[240px] rounded-xl border motion-safe:animate-pulse"
    />
  );
}

/** Pages loaded on scroll before we ask; keeps the footer reachable. */
const AUTO_LOAD_PAGES = 4;

function LoadMore({
  loadedPages,
  hasNextPage,
  isFetching,
  onLoad,
}: {
  loadedPages: number;
  hasNextPage: boolean;
  isFetching: boolean;
  onLoad: () => void;
}) {
  const sentinelRef = useRef<HTMLDivElement>(null);
  const autoLoad = hasNextPage && loadedPages < AUTO_LOAD_PAGES;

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
    <div className="mt-10 flex items-center gap-4">
      <span className="bg-primary/10 h-px flex-1" />
      <button
        type="button"
        onClick={() => onLoad()}
        disabled={isFetching}
        className="border-primary/15 text-primary/80 hover:border-primary/30 hover:bg-primary/5 hover:text-primary focus-visible:ring-electricblue focus-visible:ring-offset-surface inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60"
      >
        {isFetching ? "Nalagam …" : "Več zgodb"}
        <ChevronDown aria-hidden className="size-4" />
      </button>
      <span className="bg-primary/10 h-px flex-1" />
    </div>
  );
}

export function meta({
  loaderData,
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
  const categoryName = seo.title.replace(" | Vidik", "");
  const url = new URL(location.pathname || "/", SITE_URL).href;
  const listedStories = (loaderData?.articles ?? []).filter(
    (item): item is typeof item & { to: string } => Boolean(item.to),
  );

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
      ...(listedStories.length > 0
        ? [
            itemListJsonLd({
              name: `${categoryName} — aktualne zgodbe`,
              url,
              items: listedStories.slice(0, 20).map((story) => ({
                name: story.title,
                path: story.to,
              })),
            }),
          ]
        : []),
      breadcrumbJsonLd([
        { name: "Domov", path: "/" },
        { name: categoryName, path: location.pathname },
      ]),
    ],
  });
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <ErrorComponent error={error} />;
}
