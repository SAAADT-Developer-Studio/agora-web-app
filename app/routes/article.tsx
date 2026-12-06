import { ErrorComponent } from "~/components/error-component";
import type { Route } from "./+types/article";
import {
  breadcrumbJsonLd,
  CATEGORY_SEO,
  getSeoMetas,
  newsArticleJsonLd,
  SITE_URL,
} from "~/lib/seo";
import { config, isCategoryKey, type CategoryKeyValue } from "~/config";
import fallbackArticleImage from "~/assets/fallback.png";
import {
  ArrowRight,
  Info,
  Newspaper,
  Calendar,
  SatelliteDish,
  Copy,
  Share,
} from "lucide-react";
import { toast } from "sonner";
import { StoryMeta, UtrinkiLink } from "~/components/story-next-stories";
import {
  cleanSeoText,
  pickRelatedStories,
  selectRepresentativeSources,
  storyArticleBody,
  storyDescription,
  type RelatedStory,
} from "~/lib/seo/story";
import { getCategoryCacheKey, homeCacheKey } from "~/lib/kvCache/keys";
import { storyRankOrderFromEnv } from "~/lib/storyRankOrder";
import type { ArticleType } from "~/lib/services/ranking";
import { resolvePlural } from "~/utils/resolvePlural";
import { getBiasDistribution } from "~/utils/getBiasDistribution";
import { BiasDistribution } from "~/components/bias-distribution";
import {
  formatSlovenianLongDate,
  formatSlovenianShortDate,
  formatSlovenianTime,
  isSameLjubljanaDay,
} from "~/lib/date";
import { isSameHour } from "~/utils/isSameHour";
import { Link, data, redirect } from "react-router";
import { InfoCard } from "~/components/ui/info-card";
import { ArticleItem } from "~/components/article-item";
import { Tooltip, TooltipContent } from "~/components/ui/tooltip";
import { TooltipTrigger } from "@radix-ui/react-tooltip";
import { useState, useEffect } from "react";
import { cn } from "~/lib/utils";
import { getCarouselArticleIds } from "~/utils/getCarouselArticleIds";
import { ProviderImage } from "~/components/provider-image";
import { ArchiveNotice, NewerCopyNotice } from "~/components/archive-notice";
import { getAppContext } from "~/lib/appContext";
import {
  clanekCacheControl,
  clanekHttpStatus,
  clanekIndexing,
  clanekPath,
  clusterOwnCategory,
  findClusterForClanek,
  resolveClanekArchive,
} from "~/lib/articleClusterLookup";
import { extractHeroImage } from "~/utils/extractHeroImage";
import { resolveClanekOutcome } from "~/lib/clanekRedirect";
import { clanekRolloutFromEnv, inClanekRollout } from "~/lib/clanekRollout";

export function headers({ loaderHeaders }: Route.HeadersArgs) {
  if (loaderHeaders.has("Cache-Control")) return loaderHeaders;
  return {
    "Cache-Control": clanekCacheControl(false),
  };
}

export type ArticlePageData = {
  cluster: {
    id: number;
    title: string;
    articles: {
      id: number;
      title: string;
      url: string;
      publishedAt: string;
      summary: string | null;
      newsProviderKey: string;
      author: string | null;
      imageUrls: string[] | null;
      isPaywalled: boolean | null;
      newsProvider: {
        key: string;
        name: string;
        biasRating: string | null;
        rank: number;
      };
    }[];
  };
  uniqueCategories: string[];
  heroImageUrl: string;
  archived: boolean;
  newerClusterPath: string | null;
  relatedStoryPath: string | null;
  relatedStories: RelatedStory[];
  canonicalPath: string | null;
  canonicalCategory: string | null;
};

export async function loader({ params, context, url }: Route.LoaderArgs) {
  const articleId = params.articleId;
  const { db, kvCache, measurer, cloudflare } = getAppContext(context);

  const rollout = clanekRolloutFromEnv(cloudflare.env);
  let redirectLookupFailed = false;
  let relatedStoryPath: string | null = null;
  if (inClanekRollout(articleId, rollout.percent)) {
    const outcome = await measurer
      .time("clanekRedirect", () =>
        resolveClanekOutcome(db, articleId, params.category, rollout.scope),
      )
      .catch((error: unknown) => {
        redirectLookupFailed = true;
        console.warn(
          "Clanek redirect lookup failed",
          error instanceof Error ? error.name : "unknown error",
        );
        return { redirectTo: null, relatedStoryPath: null };
      });
    if (outcome.redirectTo) {
      throw redirect(outcome.redirectTo + url.search, {
        status: 301,
        headers: { "Cache-Control": "public, max-age=300, s-maxage=300" },
      });
    }
    relatedStoryPath = outcome.relatedStoryPath;
  }

  // One pg Client cannot run two queries at once. Resolve the cluster first
  // so a missing row never starts the selection lookup.
  const cluster = await measurer.time("fetchClusterData", () =>
    findClusterForClanek(db, articleId),
  );

  if (!cluster) {
    throw new Response("Article Not Found", {
      status: clanekHttpStatus(false),
    });
  }

  const articles = cluster.articleClusters.map((ac) => ac.article);

  articles.sort(
    (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
  );

  const allCategories = articles.flatMap((a) => a.categories || []);
  const uniqueCategories = Array.from(new Set(allCategories));
  const heroImageUrl = extractHeroImage(articles);
  const canonicalCategory = clusterOwnCategory(articles);
  const timeRange = articleTimeRange(articles.map((item) => item.publishedAt));
  const archive = await measurer.time("resolveClanekArchive", () =>
    resolveClanekArchive(
      db,
      {
        id: cluster.id,
        runId: cluster.runId,
        createdAt: cluster.createdAt,
        articleIds: articles.map((item) => item.id),
        newestPublishedAt: timeRange?.newest ?? null,
        category: canonicalCategory,
      },
      new Date(),
    ),
  );

  // Bridge legacy /clanek readers and crawlers into live /zgodba stories
  // using cached listings only (zero extra DB load).
  const storyRankOrder = storyRankOrderFromEnv(cloudflare.env);
  const categoryKey: CategoryKeyValue | null =
    canonicalCategory && isCategoryKey(canonicalCategory)
      ? canonicalCategory
      : isCategoryKey(params.category)
        ? params.category
        : null;
  const [categoryList, homeData] = kvCache
    ? await measurer.time("relatedStories", () =>
        Promise.all([
          categoryKey
            ? kvCache
                .get<
                  ArticleType[]
                >(getCategoryCacheKey(categoryKey, storyRankOrder))
                .catch(() => null)
            : Promise.resolve(null),
          kvCache
            .get<{ home?: ArticleType[] }>(homeCacheKey(storyRankOrder))
            .catch(() => null),
        ]),
      )
    : [null, null];
  const relatedStories = pickRelatedStories(
    [categoryList ?? [], homeData?.home ?? []],
    cluster.id,
    6,
    { diversify: true },
  );

  return data(
    {
      cluster: {
        id: cluster.id,
        title: cleanSeoText(cluster.title),
        articles,
      },
      uniqueCategories,
      heroImageUrl,
      archived: archive.archived,
      newerClusterPath: archive.newerClusterPath,
      relatedStoryPath,
      relatedStories,
      canonicalCategory,
      canonicalPath: clanekPath(canonicalCategory, articleId),
    } satisfies ArticlePageData,
    {
      headers: {
        "Cache-Control": clanekCacheControl(
          archive.archived,
          archive.newerClusterDegraded || redirectLookupFailed,
        ),
      },
    },
  );
}

function articleTimeRange(publishedAt: string[]) {
  const times = publishedAt
    .map((value) => new Date(value).getTime())
    .filter((time) => Number.isFinite(time));
  if (times.length === 0) return null;
  const oldestMs = Math.min(...times);
  const newestMs = Math.max(...times);
  return {
    oldest: new Date(oldestMs),
    newest: new Date(newestMs),
    publishedTime: new Date(oldestMs).toISOString(),
    modifiedTime: new Date(newestMs).toISOString(),
  };
}

export default function ArticlePage({ loaderData }: Route.ComponentProps) {
  const {
    cluster,
    uniqueCategories,
    archived,
    newerClusterPath,
    relatedStoryPath,
    relatedStories,
    canonicalCategory,
  } = loaderData;
  const timeRange = articleTimeRange(
    cluster.articles.map((article) => article.publishedAt),
  );
  const crumbCategories = [
    ...new Set(uniqueCategories.filter(isCategoryKey)),
  ]
    .slice(0, 3)
    .flatMap((key) => config.categories.filter((c) => c.key === key));
  const primaryCategoryObj =
    canonicalCategory && isCategoryKey(canonicalCategory)
      ? config.categories.find((c) => c.key === canonicalCategory) ?? null
      : crumbCategories[0] ?? null;
  const utrinkiStart =
    relatedStories.find((s) => s.storyId !== null)?.storyId ?? null;

  const uniqueProviders = Array.from(
    new Set(cluster.articles.map((a) => a.newsProviderKey)),
  );

  const biasDistribution = getBiasDistribution(cluster.articles);
  const providersMap = new Map(
    cluster.articles.map((a) => [a.newsProviderKey, a.newsProvider]),
  );

  const providers = Array.from(providersMap.values()).map((p) => ({
    ...p,
    articleCount: cluster.articles.filter((a) => a.newsProviderKey === p.key)
      .length,
  }));

  return (
    <article className="mx-auto max-w-5xl px-1 py-1 md:py-6">
      <div className="mb-6 flex items-center gap-3 text-sm">
        <Link to="/" className="hover:text-link tracking-wider">
          VIDIK
        </Link>
        <nav aria-label="Drobtine" className="min-w-0">
          <ol className="flex max-h-5 flex-wrap gap-3 overflow-clip">
            {crumbCategories.map((category) => (
              <li className="flex gap-3" key={category.key}>
                <span aria-hidden>•</span>
                <Link to={category.path} className="hover:text-link">
                  {CATEGORY_SEO[category.key].title.replace(" | Vidik", "")}
                </Link>
              </li>
            ))}
          </ol>
        </nav>

        <ShareButtons />
      </div>

      {relatedStoryPath && (
        <div className="border-electricblue/30 bg-electricblue/[0.08] mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm">
          <span className="text-primary font-medium">
            Ta tema ima posodobljeno stran zgodbe s povzetkom in primerjavo
            medijev.
          </span>
          <Link
            to={relatedStoryPath}
            className="text-link inline-flex items-center gap-1 font-semibold hover:underline"
          >
            Odpri celotno zgodbo
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      )}

      {archived ? (
        <ArchiveNotice newerTo={relatedStoryPath ?? newerClusterPath} />
      ) : newerClusterPath ? (
        <NewerCopyNotice newerTo={relatedStoryPath ?? newerClusterPath} />
      ) : null}

      <h1 className="text-primary mb-8 line-clamp-3 text-xl leading-normal font-bold tracking-tight text-balance first-letter:uppercase md:text-3xl md:leading-tight lg:text-4xl">
        {cluster.title}
      </h1>

      <div className="mb-12 grid gap-6 md:grid-cols-3">
        <HeroImageCarousel
          articles={cluster.articles}
          title={cluster.title}
          className="md:col-span-2"
        />
        <BiasDistribution
          biasDistribution={biasDistribution}
          providers={providers}
        />
      </div>

      <ArticleInfoBanner
        providerCount={uniqueProviders.length}
        articleCount={cluster.articles.length}
        oldestDate={timeRange?.oldest ?? null}
        newestDate={timeRange?.newest ?? null}
      />

      <div className="mb-8">
        <h2 className="text-primary mb-6 text-xl font-bold md:text-3xl">
          Pokritje iz {cluster.articles.length}{" "}
          {resolvePlural({
            count: cluster.articles.length,
            singular: "članek",
            dual: "članka",
            plural: "člankov",
          })}
        </h2>

        <div className="space-y-3 md:space-y-5">
          {cluster.articles.map((article) => (
            <ArticleItem key={article.id} article={article} />
          ))}
        </div>
      </div>
      <ArticleBottomBanner
        articleCount={cluster.articles.length}
        providerCount={uniqueProviders.length}
        newestDate={timeRange?.newest ?? null}
      />

      {relatedStories.length > 0 && (
        <section aria-labelledby="legacy-related-stories" className="mt-12">
          <div className="border-primary/10 mb-5 flex items-baseline justify-between gap-4 border-t pt-6">
            <h2
              id="legacy-related-stories"
              className="text-primary text-xl font-bold tracking-tight md:text-2xl"
            >
              Aktualne zgodbe na Vidiku
            </h2>
            <Link
              to={primaryCategoryObj?.path ?? "/"}
              className="text-link shrink-0 text-sm font-semibold hover:underline"
            >
              {primaryCategoryObj
                ? `Vse iz rubrike ${CATEGORY_SEO[primaryCategoryObj.key].title.replace(" | Vidik", "")}`
                : "Vse zgodbe"}
            </Link>
          </div>
          <ul className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            {relatedStories.map((related) => (
              <li key={related.to}>
                <Link to={related.to} className="group flex gap-3">
                  {related.image ? (
                    <img
                      src={related.image}
                      alt=""
                      loading="lazy"
                      className="bg-primary/5 aspect-[4/3] w-24 shrink-0 self-start rounded-lg object-cover"
                    />
                  ) : null}
                  <span className="min-w-0 flex-1">
                    <span className="text-primary group-hover:text-link line-clamp-3 block text-[0.95rem] leading-snug font-semibold text-pretty transition-colors first-letter:uppercase">
                      {related.title}
                    </span>
                    <StoryMeta story={related} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {utrinkiStart !== null && (
            <div className="mt-8 flex justify-center">
              <UtrinkiLink
                storyId={utrinkiStart}
                fromStoryId={cluster.id}
                module="more_stories"
              />
            </div>
          )}
        </section>
      )}
    </article>
  );
}

function ArticleInfoBanner({
  providerCount,
  articleCount,
  oldestDate,
  newestDate,
}: {
  providerCount: number;
  articleCount: number;
  oldestDate: Date | null;
  newestDate: Date | null;
}) {
  return (
    <InfoCard className="mb-12">
      <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <Info className="text-accent mt-1 h-5 w-5 flex-shrink-0" />
          <div>
            <h2 className="mb-2 font-bold">VEČ POGLEDOV, EN DOGODEK</h2>
            <p className="text-surface-text/70 text-sm leading-relaxed text-pretty">
              Ta razdelek združuje več člankov iz različnih virov, ki pokrivajo
              isto zgodbo. To vam omogoča celovit pogled na to, kako različni
              mediji poročajo o istem dogodku.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-6 md:flex-shrink-0">
          <div className="flex items-center gap-3">
            <Newspaper className="h-6 w-6" />
            <div>
              <div className="text-2xl font-bold">{articleCount}</div>
              <div className="text-xs">
                {resolvePlural({
                  count: articleCount,
                  singular: "Članek",
                  dual: "Članka",
                  plural: "Člankov",
                })}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <SatelliteDish className="h-6 w-6" />
            <div>
              <div className="text-2xl font-bold">{providerCount}</div>
              <div className="text-xs">
                {resolvePlural({
                  count: providerCount,
                  singular: "Vir",
                  dual: "Vira",
                  plural: "Virov",
                })}
              </div>
            </div>
          </div>
          {oldestDate && newestDate ? (
            <div className="flex items-center gap-3">
              <Calendar className="h-6 w-6" />
              <Timespan oldestDate={oldestDate} newestDate={newestDate} />
            </div>
          ) : null}
          <div className="flex items-center gap-3"></div>
        </div>
      </div>
    </InfoCard>
  );
}

function Timespan({
  oldestDate,
  newestDate,
}: {
  oldestDate: Date;
  newestDate: Date;
}) {
  return (
    <div className="flex flex-col items-start space-y-0.5">
      <div className="text-sm font-semibold">
        {isSameLjubljanaDay(oldestDate, newestDate) ? (
          <div>
            <div className="font-bold">
              {formatSlovenianShortDate(oldestDate)}
            </div>
            <span className="text-xs">
              {formatSlovenianTime(oldestDate)}
              {!isSameHour(oldestDate, newestDate) && " - "}
              {!isSameHour(oldestDate, newestDate) &&
                formatSlovenianTime(newestDate)}
            </span>
          </div>
        ) : (
          <>
            {formatSlovenianShortDate(oldestDate)} –{" "}
            {formatSlovenianShortDate(newestDate)}
          </>
        )}
      </div>
      <div className="text-xs">Obdobje</div>
    </div>
  );
}

function ArticleBottomBanner({
  articleCount,
  providerCount,
  newestDate,
}: {
  articleCount: number;
  providerCount: number;
  newestDate: Date | null;
}) {
  return (
    <InfoCard className="mt-12 text-center">
      <p className="text-sm leading-relaxed">
        Ta sklop je bil avtomatsko generiran z analizo{" "}
        <strong className="font-semibold">
          {articleCount}{" "}
          {resolvePlural({
            count: articleCount,
            singular: "članka",
            dual: "člankov",
            plural: "člankov",
          })}
        </strong>{" "}
        iz{" "}
        <strong className="font-semibold">
          {providerCount}{" "}
          {resolvePlural({
            count: providerCount,
            singular: "vira",
            dual: "različnih virov",
            plural: "različnih virov",
          })}
        </strong>
        .
        {newestDate ? (
          <> Nazadnje posodobljeno {formatSlovenianLongDate(newestDate)}.</>
        ) : null}
      </p>
    </InfoCard>
  );
}

function ShareButtons() {
  const [hasCopied, setHasCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard
      .writeText(window.location.href)
      .then(() => {
        setHasCopied(true);
        setTimeout(() => setHasCopied(false), 3000);
      })
      .catch((e) => {
        console.error("Failed to copy: ", e);
      });
  };

  const handleShare = () => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      navigator
        .share({
          title: document.title,
          url: window.location.href,
        })
        .catch((error) => {
          if (error instanceof DOMException && error.name === "AbortError") {
            return;
          }
          handleCopy();
        });
      return;
    }
    handleCopy();
    toast.success("Povezava je kopirana.");
  };

  return (
    <div className="ml-auto flex items-center gap-1.5">
      <div className="relative flex flex-col items-center">
        <Tooltip>
          <TooltipTrigger
            className="rounded-md border border-current/20 bg-current/10 p-2 transition-colors hover:bg-current/15 focus:ring-2 focus:ring-current/50 focus:ring-offset-1 focus:outline-none active:bg-current/20"
            onClick={handleCopy}
          >
            <Copy className="size-3" />
          </TooltipTrigger>
          <TooltipContent>Kopiraj povezavo</TooltipContent>
        </Tooltip>
        <span
          className={cn(
            "pointer-events-none absolute top-full mt-1.5 text-xs transition-opacity duration-200",
            hasCopied ? "opacity-100" : "opacity-0",
          )}
        >
          Kopirano!
        </span>
      </div>
      <Tooltip>
        <TooltipTrigger
          onClick={handleShare}
          className="rounded-md border border-current/20 bg-current/10 p-2 transition-colors hover:bg-current/15 focus:ring-2 focus:ring-current/50 focus:ring-offset-1 focus:outline-none active:bg-current/20"
        >
          <Share className="size-3" />
        </TooltipTrigger>
        <TooltipContent>Deli</TooltipContent>
      </Tooltip>
    </div>
  );
}

function HeroImageCarousel({
  articles,
  title,
  className,
}: {
  articles: ArticlePageData["cluster"]["articles"];
  title: string;
  className?: string;
}) {
  const [currentIndex, setCurrentIndex] = useState(0);

  const carouselArticleIds = getCarouselArticleIds(articles);

  const carouselItems = carouselArticleIds
    .map((id) => {
      const article = articles.find((a) => a.id === id);
      if (!article) return null;
      return {
        id: article.id,
        title: article.title,
        newsProviderKey: article.newsProvider.key,
        newsProviderName: article.newsProvider.name,
        imageUrl: article.imageUrls?.[0] || fallbackArticleImage,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  useEffect(() => {
    if (carouselItems.length <= 1) return;

    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % carouselItems.length);
    }, 4500);

    return () => clearInterval(interval);
  }, [carouselItems.length]);

  return (
    <figure className={className}>
      <div
        className="bg-muted border-primary/20 relative overflow-hidden rounded-lg border"
        style={{ aspectRatio: "16/9" }}
      >
        {carouselItems.map((item, index) => (
          <img
            key={item.id}
            src={item.imageUrl}
            alt={title}
            className="h-full w-full object-cover transition-opacity duration-1800 ease-in-out"
            style={{
              opacity: index === currentIndex ? 1 : 0,
              position: index === currentIndex ? "relative" : "absolute",
              top: 0,
              left: 0,
            }}
          />
        ))}
        {carouselItems.length > 1 && (
          <div className="absolute inset-0 flex items-end [background-image:linear-gradient(to_top,rgba(0,0,0,0.7)_0%,rgba(0,0,0,0.55)_15%,rgba(0,0,0,0)_50%)]">
            <div
              className="relative w-full overflow-hidden"
              style={{ minHeight: "3.5rem" }}
            >
              {carouselItems.map((item, index) => (
                <a
                  href={`#article-${item.id}`}
                  key={item.id}
                  // TODO: use container query to show/hide caption
                  className="absolute inset-x-0 bottom-0 hidden items-center gap-2 px-3 py-1.5 text-sm font-semibold text-white transition-all duration-700 ease-in-out sm:flex"
                  style={{
                    opacity: index === currentIndex ? 1 : 0,
                    transform:
                      index === currentIndex
                        ? "translateY(0)"
                        : "translateY(0.5rem)",
                    padding: "1rem",
                    pointerEvents: index === currentIndex ? "auto" : "none",
                  }}
                >
                  <ProviderImage
                    className="size-6 rounded-full border-2 border-current"
                    provider={{
                      key: item.newsProviderKey,
                      name: item.newsProviderName,
                    }}
                  />
                  <span className="first-letter:uppercase">{item.title}</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </figure>
  );
}

export function meta({
  loaderData,
  location,
  params,
}: Route.MetaArgs): Route.MetaDescriptors {
  if (!loaderData?.cluster) {
    return getSeoMetas({
      title: "Članek ni najden | Vidik",
      description: "Oprostite, iskani članek ni bil najden.",
      pathname: location.pathname,
      noindex: clanekIndexing(false).noindex,
      includeSiteSchema: false,
    });
  }

  const {
    cluster,
    uniqueCategories,
    heroImageUrl,
    canonicalPath,
    canonicalCategory,
  } = loaderData;
  const title = cleanSeoText(cluster.title);
  const category =
    canonicalCategory && isCategoryKey(canonicalCategory)
      ? canonicalCategory
      : params.category;
  const categoryLabel = isCategoryKey(category)
    ? CATEGORY_SEO[category].title.replace(" | Vidik", "")
    : category;
  const pathname = canonicalPath ?? location.pathname;

  const providers = Array.from(
    new Map(
      cluster.articles.map((a) => [a.newsProviderKey, a.newsProvider.name]),
    ).values(),
  );

  const timeRange = articleTimeRange(
    cluster.articles.map((article) => article.publishedAt),
  );

  const articleSummaries = cluster.articles.map((a) => a.summary);
  const description = storyDescription({
    title,
    bullets: [],
    articleSummaries,
    providers,
  });
  const articleBody = storyArticleBody({
    bullets: [],
    articleSummaries,
  });
  const representativeSources = selectRepresentativeSources(
    cluster.articles,
    20,
  );

  const keywords = [
    ...uniqueCategories,
    ...providers.slice(0, 5),
    "vidik",
    "medijska pristranskost",
  ].join(", ");

  const pageUrl = new URL(pathname, SITE_URL).href;

  return getSeoMetas({
    title: `${title} | Vidik`,
    description,
    image: heroImageUrl || undefined,
    pathname,
    keywords,
    ogType: "article",
    publishedTime: timeRange?.publishedTime,
    modifiedTime: timeRange?.modifiedTime,
    section: categoryLabel,
    authors: providers,
    noindex: clanekIndexing(true).noindex,
    jsonLd: [
      ...(timeRange
        ? [
            newsArticleJsonLd({
              headline: title,
              description,
              image: heroImageUrl || undefined,
              url: pageUrl,
              datePublished: timeRange.publishedTime,
              dateModified: timeRange.modifiedTime,
              keywords: uniqueCategories,
              section: categoryLabel,
              articleBody,
              sources: representativeSources.map((a) => ({
                title: a.title,
                url: a.url,
                publishedAt: new Date(a.publishedAt).toISOString(),
                providerName: a.newsProvider.name,
              })),
            }),
          ]
        : []),
      breadcrumbJsonLd([
        { name: "Domov", path: "/" },
        { name: categoryLabel, path: `/${category}` },
        { name: title, path: pathname },
      ]),
    ],
  });
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <ErrorComponent error={error} />;
}
