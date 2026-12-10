import type { InferSelectModel } from "drizzle-orm";
import { useCallback, useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { useLocation } from "react-router";
import {
  LayoutSwitcher,
  parseLayoutParam,
  slPlural,
  StoryBreadcrumbBar,
  uniqueProviders,
  type LayoutVariant,
} from "~/components/story/shared";
import { VariantAAngles } from "~/components/story/variant-a-angles";
import { VariantBOutlets } from "~/components/story/variant-b-outlets";
import { VariantCDevelopments } from "~/components/story/variant-c-developments";
import { config, isCategoryKey, type CategoryKeyValue } from "~/config";
import type { newsProvider } from "~/drizzle/schema";
import {
  buildMockStoryEnrichment,
  type StoryEnrichment,
} from "~/lib/mock/storyEnrichment";
import { SITE_URL } from "~/lib/seo";
import { coverageVerdict, type RelatedStory } from "~/lib/seo/story";
import type { BiasDistribution as BiasDistributionStats } from "~/lib/services/ranking";
import { cn } from "~/lib/utils";
import { getBiasDistribution } from "~/utils/getBiasDistribution";
import type { StoryMention } from "~/utils/socialPost";
import type { StoryBullet } from "~/utils/storySummary";

export type StoryArticle = {
  id: number;
  title: string;
  url: string;
  publishedAt: string;
  summary: string | null;
  newsProviderKey: string;
  author: string | null;
  imageUrls: string[] | null;
  isPaywalled: boolean | null;
  newsProvider: InferSelectModel<typeof newsProvider>;
};

export type StoryProviderSummary = InferSelectModel<typeof newsProvider> & {
  articleCount: number;
};

export type StoryPageData = {
  story: {
    id: number;
    title: string;
    bullets: StoryBullet[];
    /** Newest article landed recently enough to call the story developing. */
    isDeveloping: boolean;
    /** ISO. When Vidik first published the story. */
    publishedAt: string;
    /** ISO. Latest of publication, coverage, or a summary rewrite. */
    modifiedAt: string;
  };
  /** Newest first (capped on mega-stories so HTML stays fast for crawlers). */
  articles: StoryArticle[];
  /** Total member articles before any mega-story render cap. */
  totalArticleCount: number;
  oldestArticleAt: string;
  newestArticleAt: string;
  /** Precomputed across all members (even when mega-story timeline is capped). */
  biasDistribution: BiasDistributionStats;
  allProviders: StoryProviderSummary[];
  mentions: StoryMention[];
  uniqueCategories: string[];
  /** The category most members list first; the breadcrumb and "more stories" link to it. */
  primaryCategory: { key: CategoryKeyValue; name: string; path: string } | null;
  /** Absolute photo URLs for structured data and social cards, best first. */
  images: string[];
  /** Other live stories, linked under the coverage. */
  related: RelatedStory[];
  // MOCK: to be computed by the scraper
  enrichment?: StoryEnrichment;
};

export default function StoryPage({ data }: { data: StoryPageData }) {
  const { story, articles, mentions, uniqueCategories, primaryCategory } = data;
  const location = useLocation();

  const [layout, setLayout] = useState<LayoutVariant>(() =>
    parseLayoutParam(location.search),
  );
  const [revealedArticleId, setRevealedArticleId] = useState<number | null>(
    null,
  );

  // Sync variant if navigating between stories with a different ?postavitev= param.
  useEffect(() => {
    setLayout(parseLayoutParam(location.search));
  }, [location.key, location.search]);

  const handleLayoutChange = useCallback((next: LayoutVariant) => {
    setLayout(next);
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.set("postavitev", next);
    window.history.replaceState(window.history.state, "", url);
  }, []);

  // Reveal any collapsed article (wire duplicate, sub-topic tail, outlet history,
  // or development wave) before scrolling to its #article-:id anchor.
  const revealArticle = useCallback((articleId: number) => {
    flushSync(() => {
      setRevealedArticleId(articleId);
    });
    requestAnimationFrame(() => {
      document
        .getElementById(`article-${articleId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }, []);

  // Support direct links carrying #article-:id and in-page hash navigation.
  useEffect(() => {
    const syncHash = () => {
      const match = /^#article-(\d+)$/.exec(window.location.hash);
      if (!match) return;
      revealArticle(Number(match[1]));
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, [layout, story.id, revealArticle]);

  // Primary first, then the other real categories the members list.
  const crumbCategories = useMemo(
    () =>
      [
        ...new Set([
          ...(primaryCategory ? [primaryCategory.key] : []),
          ...uniqueCategories.filter(isCategoryKey),
        ]),
      ]
        .slice(0, 3)
        .flatMap((key) => config.categories.filter((c) => c.key === key)),
    [primaryCategory, uniqueCategories],
  );

  const articlesById = useMemo(
    () => new Map(articles.map((a) => [a.id, a])),
    [articles],
  );

  const providers = useMemo(
    () =>
      data.allProviders?.length > 0
        ? data.allProviders
        : uniqueProviders(articles),
    [data.allProviders, articles],
  );

  const totalArticleCount = data.totalArticleCount ?? articles.length;
  const biasStats = data.biasDistribution ?? getBiasDistribution(articles);

  const verdict = useMemo(
    () =>
      coverageVerdict({
        leftPercent: biasStats.leftPercent,
        centerPercent: biasStats.centerPercent,
        rightPercent: biasStats.rightPercent,
        ratedCount: biasStats.totalCount,
        providerCount: providers.length,
        providerNames: providers.map((p) => p.name),
      }),
    [biasStats, providers],
  );

  const fallbackSummaryArticle = useMemo(
    () =>
      story.bullets.length === 0
        ? (articles.find((a) => a.summary && a.summary.trim().length > 0) ??
          null)
        : null,
    [story.bullets.length, articles],
  );

  const enrichment = useMemo(
    () =>
      data.enrichment ??
      buildMockStoryEnrichment({
        storyTitle: story.title,
        bullets: story.bullets,
        articles,
        allProviders: providers,
      }),
    [data.enrichment, story.title, story.bullets, articles, providers],
  );

  const { oldestDate, newestDate } = useMemo(() => {
    const times = articles.map((a) => Date.parse(a.publishedAt));
    return {
      oldestDate: data.oldestArticleAt
        ? new Date(data.oldestArticleAt)
        : new Date(Math.min(...times)),
      newestDate: data.newestArticleAt
        ? new Date(data.newestArticleAt)
        : new Date(Math.max(...times)),
    };
  }, [articles, data.oldestArticleAt, data.newestArticleAt]);

  const canonicalUrl = `${SITE_URL}/zgodba/${story.id}`;
  const isBlindspot =
    providers.length >= 2 &&
    biasStats.totalCount >= 2 &&
    ((biasStats.leftPercent >= 65 && biasStats.rightPercent === 0) ||
      (biasStats.rightPercent >= 65 && biasStats.leftPercent === 0));

  useEffect(() => {
    window.posthog?.capture("story_view", {
      story_id: story.id,
      story_category: primaryCategory?.key ?? null,
      provider_count: providers.length,
      article_count: totalArticleCount,
      has_summary: story.bullets.length > 0 || fallbackSummaryArticle !== null,
      is_blindspot: isBlindspot,
    });
  }, [
    story.id,
    primaryCategory?.key,
    providers.length,
    totalArticleCount,
    story.bullets.length,
    fallbackSummaryArticle,
    isBlindspot,
  ]);

  const handleTrackExpand = useCallback(() => {
    window.posthog?.capture("story_timeline_expand", {
      story_id: story.id,
      article_count: totalArticleCount,
      ...(primaryCategory?.key ? { story_category: primaryCategory.key } : {}),
    });
  }, [story.id, totalArticleCount, primaryCategory?.key]);

  const mentionCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const mention of mentions) {
      for (const id of mention.articleIds) {
        map.set(id, (map.get(id) ?? 0) + 1);
      }
    }
    return map;
  }, [mentions]);

  const sharedVariantProps = {
    data,
    enrichment,
    articlesById,
    providers,
    totalArticleCount,
    biasStats,
    verdict,
    isBlindspot,
    fallbackSummaryArticle,
    mentionCounts,
    oldestDate,
    newestDate,
    canonicalUrl,
    revealedArticleId,
    onRevealArticle: revealArticle,
    onTrackExpand: handleTrackExpand,
  };

  return (
    <article
      className={cn(
        "mx-auto px-1 pt-1 pb-24 md:pt-5",
        layout === "b" ? "max-w-4xl" : "max-w-6xl",
      )}
    >
      <StoryBreadcrumbBar
        crumbCategories={crumbCategories}
        storyTitle={story.title}
        canonicalUrl={canonicalUrl}
        categoryKey={primaryCategory?.key ?? null}
        save={{
          id: story.id,
          title: story.title,
          imageUrl: data.images[0] ?? null,
          categoryLabel: primaryCategory?.name ?? "",
          updatedAt: story.modifiedAt,
        }}
      />

      {layout === "a" && <VariantAAngles {...sharedVariantProps} />}
      {layout === "b" && <VariantBOutlets {...sharedVariantProps} />}
      {layout === "c" && <VariantCDevelopments {...sharedVariantProps} />}

      <p className="text-primary/70 mx-auto mt-14 max-w-xl text-center text-xs leading-relaxed text-pretty">
        Vidik je to zgodbo samodejno sestavil iz {totalArticleCount}{" "}
        {slPlural(totalArticleCount, "članka", "člankov", "člankov", "člankov")}{" "}
        {providers.length}{" "}
        {slPlural(providers.length, "medija", "medijev", "medijev", "medijev")}.
        Članki se dodajajo sproti, ko o dogodku poročajo novi viri.
      </p>

      <LayoutSwitcher value={layout} onChange={handleLayoutChange} />
    </article>
  );
}
