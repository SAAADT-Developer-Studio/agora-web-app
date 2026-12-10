import type { InferSelectModel } from "drizzle-orm";
import Autoplay from "embla-carousel-autoplay";
import useEmblaCarousel from "embla-carousel-react";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { href, Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Copy,
  Facebook,
  MessageCircle,
  Share,
  Sparkles,
} from "lucide-react";
import { XIcon } from "~/components/social-links";
import { SITE_URL } from "~/lib/seo";
import { coverageVerdict, type RelatedStory } from "~/lib/seo/story";
import type { BiasDistribution as BiasDistributionStats } from "~/lib/services/ranking";
import fallbackArticleImage from "~/assets/fallback.png";
import redditIcon from "~/assets/reddit.svg";
import { BiasDistribution } from "~/components/bias-distribution";
import { BiasInfoTooltip } from "~/components/bias-info-tooltip";
import {
  NextStories,
  StoryMeta,
  trackRelatedStoryClick,
  UtrinkiLink,
} from "~/components/story-next-stories";
import { Icon } from "~/components/icon";
import { ProviderImage } from "~/components/provider-image";
import { useSavedStories, type SaveableStory } from "~/hooks/use-saved-stories";
import { RelativeTime, useClientNow } from "~/components/render-clock";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "~/components/ui/tooltip";
import type { newsProvider } from "~/drizzle/schema";
import {
  formatSlovenianShortDate,
  formatSlovenianSpan,
  formatSlovenianWeekdayDate,
} from "~/lib/date";
import { cn } from "~/lib/utils";
import { biasKeyToColor } from "~/utils/biasKeyToColor";
import { getBiasDistribution } from "~/utils/getBiasDistribution";
import { getCarouselArticleIds } from "~/utils/getCarouselArticleIds";
import { groupByDay } from "~/utils/groupByDay";
import { resolvePlural } from "~/utils/resolvePlural";
import { biasSide, type BiasSide } from "~/utils/biasSide";
import type { StoryMention } from "~/utils/socialPost";
import type { StoryBullet } from "~/utils/storySummary";
import { config, isCategoryKey, type CategoryKeyValue } from "~/config";
import { timeDiffInSlovenian } from "~/utils/timeDiffInSlovenian";
import type { StoryEnrichment } from "~/lib/mock/storyEnrichment";
import {
  articlesNoun,
  outletsNoun,
  StoryArticleCard,
  type CoverageProps,
} from "~/components/story/coverage-shared";
import { DevelopmentsCoverage } from "~/components/story/coverage-developments";
import { OutletsCoverage } from "~/components/story/coverage-outlets";
import { PicksCoverage } from "~/components/story/coverage-picks";
import {
  LAYOUT_PARAM,
  LayoutSwitcher,
  parseStoryLayout,
  type StoryLayout,
} from "~/components/story/layout-switcher";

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
    /** ISO. When the current summary was written; null without one. */
    summarizedAt?: string | null;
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
  /** MOCK: to be computed by the scraper (see `app/lib/mock/storyEnrichment.ts`). */
  enrichment?: StoryEnrichment;
};

type SideFilter = "all" | BiasSide;

/** Related stories shown beside the summary; the rest go under the coverage. */
const NEXT_STORIES = 3;
/** Articles the timeline shows on narrow screens before "Prikaži vse". */
const COLLAPSED_ARTICLES = 4;
/** Up to this many articles every layout shows the plain timeline. */
const SHORT_STORY_ARTICLES = 5;

/** `dot` is the bias rating whose colour marks the filter chip. */
const biasSides: { key: SideFilter; label: string; dot: string | null }[] = [
  { key: "all", label: "Vsi", dot: null },
  { key: "left", label: "Leva", dot: "left" },
  { key: "center", label: "Center", dot: "center" },
  { key: "right", label: "Desna", dot: "right" },
];

export default function StoryPage({ data }: { data: StoryPageData }) {
  const { story, articles, mentions, uniqueCategories, primaryCategory } = data;
  // Primary first, then the other real categories the members list.
  const crumbCategories = [
    ...new Set([
      ...(primaryCategory ? [primaryCategory.key] : []),
      ...uniqueCategories.filter(isCategoryKey),
    ]),
  ]
    .slice(0, 3)
    .flatMap((key) => config.categories.filter((c) => c.key === key));
  const [searchParams] = useSearchParams();
  const [layout, setLayout] = useState<StoryLayout>(() =>
    parseStoryLayout(searchParams.get(LAYOUT_PARAM)),
  );
  const [side, setSide] = useState<SideFilter>("all");
  const [expanded, setExpanded] = useState(false);
  // Bumped to open every collapsed group in the coverage layouts.
  const [revealToken, setRevealToken] = useState(0);
  // Render the full, unfiltered coverage before the browser follows an
  // #article- anchor, so a linked article hidden by a filter or a collapsed
  // group exists to scroll to.
  const showAll = () =>
    flushSync(() => {
      setSide("all");
      setExpanded(true);
      setRevealToken((n) => n + 1);
    });
  // Same for a shared link that already carries the anchor.
  useEffect(() => {
    const hash = window.location.hash;
    if (!/^#article-\d+$/.test(hash)) return;
    showAll();
    // The browser already tried (and missed) the hidden card; scroll once
    // the expanded list has rendered.
    requestAnimationFrame(() =>
      document.getElementById(hash.slice(1))?.scrollIntoView(),
    );
  }, []);

  const changeLayout = (next: StoryLayout) => {
    if (next === layout) return;
    setLayout(next);
    // No navigation: the loader stays put, the link keeps the choice.
    const url = new URL(window.location.href);
    if (next === "a") url.searchParams.delete(LAYOUT_PARAM);
    else url.searchParams.set(LAYOUT_PARAM, next);
    window.history.replaceState(window.history.state, "", url);
    window.posthog?.capture("story_layout_switch", {
      story_id: story.id,
      layout: next,
      from_layout: layout,
    });
  };

  const nextStories = data.related.slice(0, NEXT_STORIES);
  const moreStories = data.related.slice(NEXT_STORIES);

  const articlesById = new Map(articles.map((a) => [a.id, a]));
  const providers =
    data.allProviders?.length > 0
      ? data.allProviders
      : uniqueProviders(articles);
  const totalArticleCount = data.totalArticleCount ?? articles.length;
  const biasStats = data.biasDistribution ?? getBiasDistribution(articles);
  const verdict = coverageVerdict({
    leftPercent: biasStats.leftPercent,
    centerPercent: biasStats.centerPercent,
    rightPercent: biasStats.rightPercent,
    ratedCount: biasStats.totalCount,
    providerCount: providers.length,
    providerNames: providers.map((p) => p.name),
  });
  const fallbackSummaryArticle =
    story.bullets.length === 0
      ? (articles.find((a) => a.summary && a.summary.trim().length > 0) ?? null)
      : null;

  const times = articles.map((a) => Date.parse(a.publishedAt));
  const oldestDate = data.oldestArticleAt
    ? new Date(data.oldestArticleAt)
    : new Date(Math.min(...times));
  const newestDate = data.newestArticleAt
    ? new Date(data.newestArticleAt)
    : new Date(Math.max(...times));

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
      layout,
    });
    // The layout at load only: a switch is its own event.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    story.id,
    primaryCategory?.key,
    providers.length,
    totalArticleCount,
    story.bullets.length,
    fallbackSummaryArticle,
    isBlindspot,
  ]);

  const mentionCounts = new Map<number, number>();
  for (const mention of mentions) {
    for (const id of mention.articleIds) {
      mentionCounts.set(id, (mentionCounts.get(id) ?? 0) + 1);
    }
  }

  // Coverage the summary doesn't know about yet.
  const summarizedAt = story.summarizedAt ?? null;
  const newSinceSummary =
    summarizedAt && story.bullets.length > 0
      ? articles.filter(
          (a) => Date.parse(a.publishedAt) > Date.parse(summarizedAt),
        ).length
      : 0;

  const trackExpand = (group: string) =>
    window.posthog?.capture("story_timeline_expand", {
      story_id: story.id,
      article_count: totalArticleCount,
      layout,
      group,
      ...(primaryCategory?.key ? { story_category: primaryCategory.key } : {}),
    });

  const coverageProps: CoverageProps = {
    articles,
    storyCategory: primaryCategory?.key ?? null,
    mentionCounts,
    revealToken,
    onExpand: trackExpand,
  };
  const enrichment = data.enrichment;
  const isShort = articles.length <= SHORT_STORY_ARTICLES || !enrichment;

  return (
    <article className="mx-auto max-w-6xl px-1 py-1 pb-24 md:py-6 md:pb-28">
      <div className="text-primary/60 mb-6 flex items-center gap-3 text-xs font-semibold tracking-widest uppercase md:mb-8">
        <nav aria-label="Drobtine" className="min-w-0">
          <ol className="flex max-h-5 flex-wrap gap-3 overflow-clip">
            <li>
              <Link to="/" className="text-primary hover:text-link">
                Vidik
              </Link>
            </li>
            {crumbCategories.map((category) => (
              <li className="flex gap-3" key={category.key}>
                <span aria-hidden>/</span>
                <Link to={category.path} className="hover:text-link">
                  {category.name}
                </Link>
              </li>
            ))}
          </ol>
        </nav>
        <ShareButtons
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
      </div>

      {/* lg: the reading column (headline, photo, summary, coverage) beside a
          sticky rail with the bias chart and the next story. On narrow
          screens the rail falls after the coverage. */}
      <div className="grid gap-x-10 gap-y-12 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col">
          <header className="mb-5 md:mb-6">
            <h1 className="text-primary text-[1.65rem] leading-[1.15] font-bold tracking-tight text-balance first-letter:uppercase md:text-4xl lg:text-[2.6rem] lg:leading-[1.08]">
              {story.title}
            </h1>

            <CoverageMeta
              providers={providers}
              articleCount={totalArticleCount}
              modifiedAt={story.modifiedAt}
              isDeveloping={story.isDeveloping}
            />
          </header>

          <HeroImageCarousel
            articles={articles}
            onCaptionClick={showAll}
            title={story.title}
          />

          {/* The lead: straight under the photo, where readers look first. */}
          {story.bullets.length > 0 ? (
            <KeyPoints
              bullets={story.bullets}
              articlesById={articlesById}
              onSourceClick={showAll}
              summarizedAt={summarizedAt}
              newSinceSummary={newSinceSummary}
            />
          ) : fallbackSummaryArticle ? (
            <FallbackSummary
              article={fallbackSummaryArticle}
              onSourceClick={showAll}
            />
          ) : null}

          <BiasStrip biasStats={biasStats} verdict={verdict} />

          <div className="mt-12 flex min-w-0 flex-col gap-12">
            {isShort ? (
              <CoverageTimeline
                articles={articles}
                totalArticleCount={totalArticleCount}
                storyCategory={primaryCategory?.key ?? null}
                side={side}
                onSideChange={setSide}
                expanded={expanded}
                onExpand={() => {
                  setExpanded(true);
                  trackExpand("timeline");
                }}
                mentionCounts={mentionCounts}
                oldestDate={oldestDate}
                newestDate={newestDate}
              />
            ) : (
              <section
                id="pokritost"
                aria-labelledby="coverage"
                className="min-w-0 scroll-mt-24"
              >
                <div className="mb-6">
                  <h2
                    id="coverage"
                    className="text-primary text-xl font-bold tracking-tight md:text-2xl"
                  >
                    Kako so poročali mediji
                  </h2>
                  <p className="text-primary/70 mt-1 text-sm">
                    {totalArticleCount} {articlesNoun(totalArticleCount)} iz{" "}
                    {providers.length} {outletsNoun(providers.length)} ·{" "}
                    {formatSlovenianSpan(oldestDate, newestDate)}
                  </p>
                </div>
                {layout === "a" && enrichment.developments.length >= 2 ? (
                  <DevelopmentsCoverage
                    {...coverageProps}
                    developments={enrichment.developments}
                    summarizedAt={story.bullets.length > 0 ? summarizedAt : null}
                  />
                ) : layout === "b" ? (
                  <OutletsCoverage
                    {...coverageProps}
                    framing={enrichment.framing}
                    firstReportArticleId={enrichment.firstReportArticleId}
                    onAnchorClick={showAll}
                  />
                ) : (
                  <PicksCoverage
                    {...coverageProps}
                    picks={enrichment.picks}
                    echoGroups={enrichment.echoGroups}
                  />
                )}
                {totalArticleCount > articles.length && (
                  <p className="text-primary/50 mt-6 text-xs">
                    Prikazanih je zadnjih {articles.length} od{" "}
                    {totalArticleCount} člankov v tej zgodbi.
                  </p>
                )}
              </section>
            )}
            {mentions.length > 0 && (
              <SocialMentions mentions={mentions} articlesById={articlesById} />
            )}
            <InlineShareStrip
              storyId={story.id}
              storyTitle={story.title}
              canonicalUrl={canonicalUrl}
              categoryKey={primaryCategory?.key ?? null}
            />
          </div>
        </div>

        <aside className="flex min-w-0 flex-col gap-6 lg:sticky lg:top-20 lg:self-start xl:top-32">
          <div className="hidden lg:block">
            <BiasDistribution
              biasDistribution={biasStats}
              providers={providers}
              verdict={verdict}
              minRows={3}
            />
          </div>
          <NextStories
            stories={nextStories}
            storyId={story.id}
            category={primaryCategory}
          />
        </aside>
      </div>

      {moreStories.length > 0 && (
        <RelatedStories
          stories={moreStories}
          storyId={story.id}
          category={primaryCategory}
        />
      )}

      <p className="text-primary/50 mx-auto mt-16 max-w-xl text-center text-xs leading-relaxed text-pretty">
        Vidik je to zgodbo samodejno sestavil iz {totalArticleCount}{" "}
        {resolvePlural({
          count: totalArticleCount,
          singular: "članka",
          dual: "člankov",
          plural: "člankov",
        })}{" "}
        {providers.length}{" "}
        {resolvePlural({
          count: providers.length,
          singular: "medija",
          dual: "medijev",
          plural: "medijev",
        })}
        . Članki se dodajajo sproti, ko o dogodku poročajo novi viri.
      </p>

      {/* Short stories render the same list in every layout. */}
      {!isShort && (
        <LayoutSwitcher
          value={layout}
          onChange={changeLayout}
          sectionId="pokritost"
        />
      )}
    </article>
  );
}

/** Live stories from the same category (then the home feed): readers get a
 * next click, crawlers a path from every story to the fresh ones. */
function RelatedStories({
  stories,
  storyId,
  category,
}: {
  stories: RelatedStory[];
  storyId: number;
  category: StoryPageData["primaryCategory"];
}) {
  const utrinkiStart = stories.find((s) => s.storyId !== null)?.storyId;
  return (
    <section aria-labelledby="related-stories" className="mt-16">
      <div className="border-primary/10 mb-5 flex items-baseline justify-between gap-4 border-t pt-6">
        <h2
          id="related-stories"
          className="text-primary text-xl font-bold tracking-tight md:text-2xl"
        >
          Več zgodb
        </h2>
        <Link
          to={category?.path ?? "/"}
          className="text-link shrink-0 text-sm font-semibold hover:underline"
        >
          {category ? `Vse iz rubrike ${category.name}` : "Vse zgodbe"}
        </Link>
      </div>
      <ul className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        {stories.map((related, index) => (
          <li key={related.to}>
            <Link
              to={related.to}
              className="group flex gap-3"
              onClick={() =>
                trackRelatedStoryClick({
                  module: "more_stories",
                  position: NEXT_STORIES + index,
                  fromStoryId: storyId,
                  toStoryId: related.storyId,
                  fromCategory: category?.key ?? null,
                })
              }
            >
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
      {utrinkiStart != null && (
        <div className="mt-8 flex justify-center">
          <UtrinkiLink
            storyId={utrinkiStart}
            fromStoryId={storyId}
            module="more_stories"
            fromCategory={category?.key ?? null}
          />
        </div>
      )}
    </section>
  );
}

function uniqueProviders(articles: StoryArticle[]) {
  const byKey = new Map<
    string,
    StoryArticle["newsProvider"] & { articleCount: number }
  >();
  for (const article of articles) {
    const existing = byKey.get(article.newsProviderKey);
    if (existing) existing.articleCount += 1;
    else
      byKey.set(article.newsProviderKey, {
        ...article.newsProvider,
        articleCount: 1,
      });
  }
  return [...byKey.values()].sort(
    (a, b) => b.articleCount - a.articleCount || a.rank - b.rank,
  );
}

function CoverageMeta({
  providers,
  articleCount,
  modifiedAt,
  isDeveloping,
}: {
  providers: ReturnType<typeof uniqueProviders>;
  articleCount: number;
  modifiedAt: string;
  isDeveloping: boolean;
}) {
  const shown = providers.slice(0, 5);
  const hidden = providers.length - shown.length;

  return (
    <div className="text-primary/70 mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
      <div className="flex items-center">
        {shown.map((provider) => (
          <Link
            key={provider.key}
            to={href("/medij/:providerKey", { providerKey: provider.key })}
            prefetch="intent"
            title={provider.name}
            className="-ml-2 first:ml-0"
          >
            <ProviderImage
              provider={provider}
              className="border-surface bg-surface-light size-7 rounded-full border-2 object-contain"
            />
          </Link>
        ))}
        {hidden > 0 && (
          <span className="border-surface bg-primary text-primary-text -ml-2 flex size-7 items-center justify-center rounded-full border-2 text-[10px] font-bold">
            +{hidden}
          </span>
        )}
      </div>
      <span>
        <strong className="text-primary font-semibold">{articleCount}</strong>{" "}
        {resolvePlural({
          count: articleCount,
          singular: "članek",
          dual: "članka",
          plural: "člankov",
        })}{" "}
        iz{" "}
        <strong className="text-primary font-semibold">
          {providers.length}
        </strong>{" "}
        {resolvePlural({
          count: providers.length,
          singular: "vira",
          dual: "virov",
          plural: "virov",
        })}
      </span>
      <span className="flex items-center gap-2">
        {isDeveloping && (
          <span
            className="relative flex size-2"
            title="Zgodba se razvija"
            aria-label="Zgodba se razvija"
          >
            <span className="bg-vidikgreen absolute inline-flex size-full animate-ping rounded-full opacity-60" />
            <span className="bg-vidikgreen relative inline-flex size-2 rounded-full" />
          </span>
        )}
        <span>
          posodobljeno{" "}
          <time dateTime={modifiedAt}>
            <RelativeTime date={modifiedAt} />
          </time>
        </span>
      </span>
    </div>
  );
}

/**
 * The lead: the LLM summary set as body text right under the photo, each
 * point with the outlets it rests on. Says so when newer coverage arrived
 * after it was written.
 */
function KeyPoints({
  bullets,
  articlesById,
  onSourceClick,
  summarizedAt,
  newSinceSummary,
}: {
  bullets: StoryBullet[];
  articlesById: Map<number, StoryArticle>;
  onSourceClick: () => void;
  summarizedAt: string | null;
  newSinceSummary: number;
}) {
  return (
    <section aria-labelledby="key-points" className="mt-6 md:mt-8">
      <h2
        id="key-points"
        className="text-primary mb-3 text-lg font-bold tracking-tight md:text-xl"
      >
        Na kratko
      </h2>

      <ul className="space-y-4">
        {bullets.map((bullet, index) => (
          <li key={index} className="flex gap-3">
            <span
              aria-hidden
              className="bg-electricblue mt-[0.7rem] size-1.5 shrink-0 rounded-full"
            />
            <div className="min-w-0 flex-1">
              <p className="text-primary max-w-[68ch] text-[1.0625rem] leading-relaxed text-pretty md:text-lg md:leading-relaxed">
                {bullet.text}
              </p>
              <BulletSources
                articles={bullet.articleIds.flatMap((id) => {
                  const article = articlesById.get(id);
                  return article ? [article] : [];
                })}
                onClick={onSourceClick}
              />
            </div>
          </li>
        ))}
      </ul>

      <p className="text-primary/70 mt-4 flex items-start gap-1.5 text-xs leading-snug">
        <Sparkles className="mt-px size-3 shrink-0" aria-hidden />
        <span>
          Samodejni povzetek poročanja
          {summarizedAt && (
            <>
              {" "}
              z dne{" "}
              <time dateTime={summarizedAt}>
                {/* The short date already ends in a period. */}
                {formatSlovenianShortDate(new Date(summarizedAt)).replace(/\.$/, "")}
              </time>
            </>
          )}
          .
          {newSinceSummary > 0 && (
            <>
              {" "}
              Od takrat še{" "}
              <a href="#pokritost" className="text-link font-semibold hover:underline">
                {newSinceSummary}{" "}
                {resolvePlural({
                  count: newSinceSummary,
                  singular: "nov članek",
                  dual: "nova članka",
                  plural: "novih člankov",
                })}
              </a>
              .
            </>
          )}
        </span>
      </p>
    </section>
  );
}

/** Lead-article summary when no multi-article story_summary exists yet. */
function FallbackSummary({
  article,
  onSourceClick,
}: {
  article: StoryArticle;
  onSourceClick: () => void;
}) {
  return (
    <section aria-labelledby="key-points" className="mt-6 md:mt-8">
      <h2
        id="key-points"
        className="text-primary mb-3 text-lg font-bold tracking-tight md:text-xl"
      >
        Na kratko
      </h2>
      <p className="text-primary max-w-[68ch] text-[1.0625rem] leading-relaxed text-pretty md:text-lg md:leading-relaxed">
        {article.summary}
      </p>
      <div className="mt-2.5 flex items-center gap-2">
        <a
          href={`#article-${article.id}`}
          onClick={onSourceClick}
          className="border-primary/10 bg-primary/[0.04] hover:border-electricblue/50 hover:bg-electricblue/10 text-primary/70 inline-flex items-center gap-1 rounded-full border py-0.5 pr-2 pl-0.5 text-[11px] font-semibold transition-colors"
        >
          <ProviderImage
            provider={article.newsProvider}
            className="size-4 rounded-full object-contain"
          />
          {article.newsProvider.name}
        </a>
      </div>
    </section>
  );
}

function trackStoryShare(
  storyId: number,
  method: "native" | "copy" | "facebook" | "x" | "reddit",
  categoryKey: string | null,
) {
  window.posthog?.capture("story_share", {
    story_id: storyId,
    method,
    ...(categoryKey ? { story_category: categoryKey } : {}),
  });
}

async function copyStoryUrl(
  url: string,
  storyId: number,
  categoryKey: string | null,
) {
  trackStoryShare(storyId, "copy", categoryKey);
  try {
    await navigator.clipboard.writeText(url);
    toast.success("Povezava je kopirana.");
    return true;
  } catch {
    toast.error("Povezave ni bilo mogoče kopirati.");
    return false;
  }
}

async function nativeOrCopyShare(
  title: string,
  url: string,
  storyId: number,
  categoryKey: string | null,
) {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title, url });
      trackStoryShare(storyId, "native", categoryKey);
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  await copyStoryUrl(url, storyId, categoryKey);
}

/** One-tap share strip below the summary so readers can share right after reading. */
function InlineShareStrip({
  storyId,
  storyTitle,
  canonicalUrl,
  categoryKey,
}: {
  storyId: number;
  storyTitle: string;
  canonicalUrl: string;
  categoryKey: string | null;
}) {
  const encodedUrl = encodeURIComponent(canonicalUrl);
  const encodedTitle = encodeURIComponent(storyTitle);
  const pillClass =
    "text-primary/70 hover:text-primary border-primary/10 bg-primary/[0.03] hover:bg-primary/[0.08] inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors";

  return (
    <div className="border-primary/10 flex flex-wrap items-center gap-1.5 border-t pt-4">
      <span className="text-primary/55 mr-1 text-xs font-semibold">Deli:</span>
      <button
        type="button"
        onClick={() =>
          void nativeOrCopyShare(storyTitle, canonicalUrl, storyId, categoryKey)
        }
        className={pillClass}
      >
        <Share className="size-3.5" aria-hidden />
        Deli
      </button>
      <a
        href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Deli na Facebooku"
        onClick={() => trackStoryShare(storyId, "facebook", categoryKey)}
        className={pillClass}
      >
        <Facebook className="size-3.5" aria-hidden />
        <span className="sr-only sm:not-sr-only">Facebook</span>
      </a>
      <a
        href={`https://x.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Deli na X"
        onClick={() => trackStoryShare(storyId, "x", categoryKey)}
        className={pillClass}
      >
        <XIcon className="size-3" aria-hidden />
      </a>
      <a
        href={`https://www.reddit.com/submit?url=${encodedUrl}&title=${encodedTitle}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Deli na Redditu"
        onClick={() => trackStoryShare(storyId, "reddit", categoryKey)}
        className={pillClass}
      >
        <Icon href={redditIcon} className="size-3.5" />
        <span className="sr-only sm:not-sr-only">Reddit</span>
      </a>
    </div>
  );
}

function BulletSources({
  articles,
  onClick,
}: {
  articles: StoryArticle[];
  onClick: () => void;
}) {
  if (articles.length === 0) return null;
  const shown = articles.slice(0, 4);
  const hidden = articles.length - shown.length;

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1">
      {shown.map((article) => (
        <Tooltip key={article.id}>
          <TooltipTrigger asChild>
            <a
              href={`#article-${article.id}`}
              onClick={onClick}
              className="border-primary/10 bg-primary/[0.04] hover:border-electricblue/50 hover:bg-electricblue/10 text-primary/70 flex items-center gap-1 rounded-full border py-0.5 pr-2 pl-0.5 text-[11px] font-semibold transition-colors"
            >
              <ProviderImage
                provider={article.newsProvider}
                className="size-4 rounded-full object-contain"
              />
              {article.newsProvider.name}
            </a>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs first-letter:uppercase">
            {article.title}
          </TooltipContent>
        </Tooltip>
      ))}
      {hidden > 0 && (
        <span className="text-primary/50 text-[11px] font-semibold">
          +{hidden}
        </span>
      )}
    </div>
  );
}

function CoverageTimeline({
  articles,
  totalArticleCount,
  storyCategory,
  side,
  onSideChange,
  expanded,
  onExpand,
  mentionCounts,
  oldestDate,
  newestDate,
}: {
  articles: StoryArticle[];
  totalArticleCount: number;
  storyCategory: string | null;
  oldestDate: Date;
  newestDate: Date;
  side: SideFilter;
  onSideChange: (side: SideFilter) => void;
  expanded: boolean;
  onExpand: () => void;
  mentionCounts: Map<number, number>;
}) {
  const counts = new Map<SideFilter, number>([["all", articles.length]]);
  for (const article of articles) {
    const key = biasSide(article.newsProvider.biasRating);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const visible =
    side === "all"
      ? articles
      : articles.filter((a) => biasSide(a.newsProvider.biasRating) === side);
  // Below lg the list is trimmed with CSS only, so the server still renders
  // every article (crawlers, anchors) and "Več zgodb" moves into reach.
  const collapsed = !expanded && visible.length > COLLAPSED_ARTICLES + 1;
  let shownBefore = 0;

  return (
    <section aria-labelledby="coverage" className="min-w-0">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 md:mb-6">
        <div>
          <h2
            id="coverage"
            className="text-primary text-xl font-bold tracking-tight md:text-2xl"
          >
            Kako so poročali mediji
          </h2>
          <p className="text-primary/60 mt-1 text-sm">
            {formatSlovenianSpan(oldestDate, newestDate)} · najnovejši na vrhu
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filtriraj po pristranskosti"
          className="bg-primary/[0.06] grid w-full grid-cols-4 rounded-lg p-1 sm:flex sm:w-auto"
        >
          {biasSides.map(({ key, label, dot }) => {
            const count = counts.get(key) ?? 0;
            const active = side === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={count === 0}
                onClick={() => onSideChange(key)}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 md:px-3",
                  active
                    ? "bg-surface-light text-primary shadow-xs"
                    : "text-primary/60 hover:text-primary",
                )}
              >
                {dot && (
                  <span
                    className={cn("size-2 rounded-full", biasKeyToColor(dot))}
                  />
                )}
                {label}
                <span className="text-primary/40 tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-8">
        {groupByDay(visible).map((group) => {
          const offset = shownBefore;
          shownBefore += group.items.length;
          return (
            <div
              key={`${group.dayKey}-${group.items[0].id}`}
              className={cn(
                collapsed && offset >= COLLAPSED_ARTICLES && "max-lg:hidden",
              )}
            >
              <h3 className="text-primary/50 mb-3 text-xs font-bold tracking-wider uppercase">
                {formatSlovenianWeekdayDate(group.date)}
              </h3>
              <ol className="border-primary/10 space-y-3 sm:ml-1.5 sm:border-l sm:pl-5 md:pl-6">
                {group.items.map((article, index) => (
                  <li
                    key={article.id}
                    className={cn(
                      "relative",
                      collapsed &&
                        offset + index >= COLLAPSED_ARTICLES &&
                        "max-lg:hidden",
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "ring-surface absolute top-6 -left-[25px] hidden size-2.5 rounded-full ring-4 sm:block md:-left-[29px]",
                        biasKeyToColor(article.newsProvider.biasRating ?? ""),
                      )}
                    />
                    <StoryArticleCard
                      article={article}
                      mentionCount={mentionCounts.get(article.id) ?? 0}
                      storyCategory={storyCategory}
                    />
                  </li>
                ))}
              </ol>
            </div>
          );
        })}
      </div>

      {collapsed && (
        <button
          type="button"
          onClick={onExpand}
          className="border-primary/15 text-primary hover:bg-primary/[0.04] mt-5 w-full rounded-lg border py-2.5 text-sm font-semibold transition-colors lg:hidden"
        >
          Prikaži vse članke ({visible.length})
        </button>
      )}

      {totalArticleCount > articles.length && (
        <p className="text-primary/50 mt-4 text-xs">
          Prikazanih je zadnjih {articles.length} od {totalArticleCount}{" "}
          člankov v tej zgodbi.
        </p>
      )}
    </section>
  );
}

const MENTIONS_PREVIEW = 4;

function SocialMentions({
  mentions,
  articlesById,
}: {
  mentions: StoryPageData["mentions"];
  articlesById: Map<number, StoryArticle>;
}) {
  const [expanded, setExpanded] = useState(false);
  const now = new Date(useClientNow());

  return (
    <section aria-labelledby="social-mentions" className="min-w-0">
      <div className="mb-3 flex items-baseline gap-2">
        <h2
          id="social-mentions"
          className="text-primary text-lg font-bold tracking-tight md:text-xl"
        >
          Na družbenih omrežjih
        </h2>
        <span className="text-primary/50 text-sm tabular-nums">
          {mentions.length}{" "}
          {resolvePlural({
            count: mentions.length,
            singular: "objava",
            dual: "objavi",
            plural: "objav",
          })}
        </span>
      </div>

      {/* Swipe row on phones; a two-column grid with a preview cap above. */}
      <ul className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0">
        {mentions.map((mention, index) => {
          const article = articlesById.get(mention.articleIds[0]);
          return (
            <li
              key={mention.id}
              className={cn(
                "w-[80%] shrink-0 snap-start sm:w-auto",
                !expanded && index >= MENTIONS_PREVIEW && "sm:hidden",
              )}
            >
              <a
                href={mention.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group bg-surface-light border-primary/10 hover:border-primary/25 hover:shadow-vidik flex h-full gap-3 rounded-xl border p-3.5 shadow-xs transition-all"
              >
                {mention.platform === "reddit" ? (
                  <Icon href={redditIcon} className="size-7 shrink-0" />
                ) : (
                  <MessageCircle className="size-7 shrink-0" />
                )}
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="text-primary group-hover:text-link line-clamp-2 text-sm leading-snug font-semibold transition-colors">
                    {mention.title ?? article?.title ?? mention.url}
                  </p>
                  <p className="text-primary/50 mt-1 truncate text-xs">
                    {[
                      mention.community && `r/${mention.community}`,
                      mention.postedAt &&
                        timeDiffInSlovenian(new Date(mention.postedAt), now),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {article && (
                    <p className="text-primary/60 mt-auto flex items-center gap-1.5 pt-2 text-xs">
                      <ProviderImage
                        provider={article.newsProvider}
                        className="size-3.5 rounded-full object-contain"
                      />
                      <span className="truncate">
                        Deli članek: {article.newsProvider.name}
                      </span>
                    </p>
                  )}
                </div>
              </a>
            </li>
          );
        })}
      </ul>

      {mentions.length > MENTIONS_PREVIEW && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="text-link mt-3 hidden text-xs font-semibold hover:underline sm:block"
        >
          {expanded ? "Pokaži manj" : `Pokaži vse (${mentions.length})`}
        </button>
      )}
    </section>
  );
}

/** One-line bias summary for narrow screens, where the full chart is too tall. */
function BiasStrip({
  biasStats,
  verdict,
}: {
  biasStats: BiasDistributionStats;
  verdict: string | null;
}) {
  const { leftPercent, centerPercent, rightPercent, totalCount } = biasStats;
  if (totalCount === 0) return null;
  const segments = [
    { label: "Leva", percent: leftPercent, color: biasKeyToColor("left") },
    {
      label: "Center",
      percent: centerPercent,
      color: biasKeyToColor("center"),
    },
    { label: "Desna", percent: rightPercent, color: biasKeyToColor("right") },
  ];

  return (
    <section
      aria-label="Distribucija pristranskosti"
      className="bg-surface-light text-surface-light-text mt-8 rounded-lg border border-current/10 p-4 shadow-xs lg:hidden"
    >
      <div className="mb-2.5 flex items-center justify-between text-sm font-bold tracking-wide uppercase">
        Pristranskost virov
        <BiasInfoTooltip />
      </div>
      <div className="ring-primary/15 flex h-2.5 overflow-hidden rounded-full ring-1">
        {segments.map(
          (segment) =>
            segment.percent > 0 && (
              <div
                key={segment.label}
                className={cn(segment.color, "h-full border-0")}
                style={{ width: `${segment.percent}%` }}
              />
            ),
        )}
      </div>
      <div className="mt-2 flex justify-between text-xs font-semibold">
        {segments.map((segment) => (
          <span key={segment.label}>
            <span className="text-primary/60 font-medium">{segment.label}</span>{" "}
            {segment.percent}%
          </span>
        ))}
      </div>
      {verdict && (
        <p className="text-primary/70 mt-2.5 text-xs leading-relaxed text-pretty">
          {verdict}
        </p>
      )}
    </section>
  );
}

function ShareButtons({
  save,
  storyTitle,
  canonicalUrl,
  categoryKey,
}: {
  save: SaveableStory;
  storyTitle: string;
  canonicalUrl: string;
  categoryKey: string | null;
}) {
  const [hasCopied, setHasCopied] = useState(false);
  const savedStories = useSavedStories();
  const saved = savedStories.isSaved(save.id);
  const navigate = useNavigate();

  const handleSave = () => {
    const nowSaved = savedStories.toggle(save);
    window.posthog?.capture("story_save", {
      story_id: save.id,
      saved: nowSaved,
      ...(categoryKey ? { story_category: categoryKey } : {}),
    });
    toast(
      nowSaved ? "Shranjeno." : "Odstranjeno iz shranjenih.",
      nowSaved
        ? {
            action: {
              label: "Shranjeno",
              onClick: () => void navigate("/shranjeno"),
            },
          }
        : undefined,
    );
  };

  const handleCopy = () => {
    void copyStoryUrl(canonicalUrl, save.id, categoryKey).then((ok) => {
      if (!ok) return;
      setHasCopied(true);
      setTimeout(() => setHasCopied(false), 3000);
    });
  };

  const handleShare = () => {
    void nativeOrCopyShare(storyTitle, canonicalUrl, save.id, categoryKey);
  };

  const buttonClassName =
    "text-primary grid size-8 place-items-center rounded-md border border-current/20 bg-current/10 transition-colors hover:bg-current/15 focus:ring-2 focus:ring-current/50 focus:ring-offset-1 focus:outline-none active:bg-current/20";

  return (
    <div className="ml-auto flex items-center gap-1.5 normal-case">
      <div className="relative flex flex-col items-center">
        <Tooltip>
          <TooltipTrigger
            className={buttonClassName}
            aria-label="Kopiraj povezavo"
            onClick={handleCopy}
          >
            <Copy className="size-3.5" />
          </TooltipTrigger>
          <TooltipContent>Kopiraj povezavo</TooltipContent>
        </Tooltip>
        <span
          className={cn(
            "pointer-events-none absolute top-full mt-1.5 text-xs tracking-normal transition-opacity duration-200",
            hasCopied ? "opacity-100" : "opacity-0",
          )}
        >
          Kopirano!
        </span>
      </div>
      <Tooltip>
        <TooltipTrigger
          onClick={handleShare}
          aria-label="Deli zgodbo"
          className={buttonClassName}
        >
          <Share className="size-3.5" />
        </TooltipTrigger>
        <TooltipContent>Deli</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          onClick={handleSave}
          aria-pressed={saved}
          aria-label={saved ? "Odstrani iz shranjenih" : "Shrani zgodbo"}
          className={cn(buttonClassName, saved && "text-link")}
        >
          <Bookmark
            className="size-3.5"
            fill={saved ? "currentColor" : "none"}
          />
        </TooltipTrigger>
        <TooltipContent>
          {saved ? "Odstrani iz shranjenih" : "Shrani zgodbo"}
        </TooltipContent>
      </Tooltip>
    </div>
  );
}

const MAX_CAROUSEL_ITEMS = 8;

function HeroImageCarousel({
  articles,
  onCaptionClick,
  title,
}: {
  articles: StoryArticle[];
  onCaptionClick: () => void;
  title: string;
}) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: true }, [
    // Hold the current image while a mouse rests on the carousel, so it
    // doesn't flip away right before the reader clicks an arrow.
    Autoplay({ delay: 4500, stopOnInteraction: false, stopOnMouseEnter: true }),
  ]);

  useEffect(() => {
    if (!emblaApi) return;
    const onSelect = () => setCurrentIndex(emblaApi.selectedScrollSnap());
    onSelect();
    emblaApi.on("select", onSelect).on("reInit", onSelect);
    return () => {
      emblaApi.off("select", onSelect).off("reInit", onSelect);
    };
  }, [emblaApi]);

  const carouselItems = getCarouselArticleIds(articles)
    .slice(0, MAX_CAROUSEL_ITEMS)
    .flatMap((id) => {
      const article = articles.find((a) => a.id === id);
      if (!article) return [];
      return [
        {
          id: article.id,
          title: article.title,
          provider: article.newsProvider,
          imageUrl: article.imageUrls?.[0] || fallbackArticleImage,
        },
      ];
    });

  if (carouselItems.length === 0) {
    return (
      <figure className="bg-muted border-primary/10 relative aspect-video overflow-hidden rounded-xl border">
        <img
          src={fallbackArticleImage}
          alt={title}
          className="h-full w-full object-cover"
        />
      </figure>
    );
  }

  const current = carouselItems[currentIndex % carouselItems.length];
  const selectSlide = (index: number) => {
    emblaApi?.scrollTo(index);
    emblaApi?.plugins().autoplay?.reset();
  };

  const step = (direction: -1 | 1) => {
    if (direction < 0) emblaApi?.scrollPrev();
    else emblaApi?.scrollNext();
    emblaApi?.plugins().autoplay?.reset();
  };

  return (
    <figure className="group/carousel bg-muted border-primary/10 relative aspect-video overflow-hidden rounded-xl border">
      {/* Embla viewport: swipe (touch) or drag (mouse) between images. */}
      <div
        ref={emblaRef}
        className={cn(
          "h-full overflow-hidden",
          carouselItems.length > 1 && "cursor-grab active:cursor-grabbing",
        )}
      >
        <div className="flex h-full touch-pan-y">
          {carouselItems.map((item) => (
            <img
              key={item.id}
              src={item.imageUrl}
              alt={title}
              draggable={false}
              className="h-full w-full min-w-0 shrink-0 grow-0 basis-full object-cover select-none"
            />
          ))}
        </div>
      </div>
      {carouselItems.length > 1 && (
        <>
          <CarouselArrow direction={-1} onClick={() => step(-1)} />
          <CarouselArrow direction={1} onClick={() => step(1)} />
        </>
      )}
      {carouselItems.length > 1 && (
        // On narrow screens the dots sit top right so the caption keeps the
        // full width.
        <CarouselDots
          count={carouselItems.length}
          currentIndex={currentIndex}
          onSelect={selectSlide}
          className="absolute top-3 right-3 rounded-full bg-black/35 px-2 py-1.5 backdrop-blur-sm sm:hidden"
        />
      )}
      {/* pointer-events-none so a swipe that starts on the gradient still
          reaches the carousel; only the link and dots take clicks. */}
      <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-3 pt-16 md:p-4 md:pt-20">
        <a
          key={current.id}
          href={`#article-${current.id}`}
          onClick={onCaptionClick}
          className="animate-in fade-in slide-in-from-bottom-1 pointer-events-auto flex min-w-0 items-center gap-2 text-sm font-semibold text-white duration-700"
        >
          <ProviderImage
            className="size-6 shrink-0 rounded-full border-2 border-white/80 bg-white object-contain"
            provider={current.provider}
          />
          <span className="line-clamp-2 first-letter:uppercase sm:line-clamp-1">
            {current.title}
          </span>
        </a>
        {carouselItems.length > 1 && (
          <CarouselDots
            count={carouselItems.length}
            currentIndex={currentIndex}
            onSelect={selectSlide}
            className="pointer-events-auto mb-2.5 hidden sm:flex"
          />
        )}
      </figcaption>
    </figure>
  );
}

// Desktop-only prev/next affordance. Touch readers swipe, so the arrows only
// exist for fine pointers and stay out of the photo until the mouse is over it
// (or a keyboard user tabs onto them).
function CarouselArrow({
  direction,
  onClick,
}: {
  direction: -1 | 1;
  onClick: () => void;
}) {
  const Chevron = direction < 0 ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      aria-label={direction < 0 ? "Prejšnja slika" : "Naslednja slika"}
      onClick={onClick}
      className={cn(
        "absolute top-1/2 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white shadow-[0_2px_8px_rgb(0_0_0/0.25)] ring-1 ring-white/15 backdrop-blur-sm pointer-fine:flex",
        "opacity-0 transition-[opacity,translate,background-color] duration-300 ease-out",
        "group-hover/carousel:translate-x-0 group-hover/carousel:opacity-100 hover:bg-black/65 focus-visible:translate-x-0 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none active:scale-95",
        direction < 0
          ? "left-3 -translate-x-1 md:left-4"
          : "right-3 translate-x-1 md:right-4",
      )}
    >
      <Chevron className="size-5" strokeWidth={2.25} aria-hidden />
    </button>
  );
}

function CarouselDots({
  count,
  currentIndex,
  onSelect,
  className,
}: {
  count: number;
  currentIndex: number;
  onSelect: (index: number) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex shrink-0 gap-1", className)}>
      {Array.from({ length: count }, (_, index) => (
        <button
          key={index}
          type="button"
          aria-label={`Slika ${index + 1}`}
          onClick={() => onSelect(index)}
          className={cn(
            "h-1.5 rounded-full bg-white transition-all",
            index === currentIndex ? "w-4" : "w-1.5 opacity-50",
          )}
        />
      ))}
    </div>
  );
}
