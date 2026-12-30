import type { InferSelectModel } from "drizzle-orm";
import Autoplay from "embla-carousel-autoplay";
import useEmblaCarousel from "embla-carousel-react";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Await, href, Link, useNavigate } from "react-router";
import { toast } from "sonner";
import {
  ArrowUpRight,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Copy,
  DollarSign,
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
  NextStoriesSkeleton,
  StoryMeta,
  trackRelatedStoryClick,
} from "~/components/story-next-stories";
import { Icon } from "~/components/icon";
import { ProviderImage } from "~/components/provider-image";
import { PublisherArticleLink } from "~/components/publisher-article-link";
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
  formatSlovenianTime,
  formatSlovenianWeekdayDate,
} from "~/lib/date";
import { cn } from "~/lib/utils";
import { biasKeyToColor } from "~/utils/biasKeyToColor";
import { biasKeyToLabel } from "~/utils/biasKeyToLabel";
import { getBiasDistribution } from "~/utils/getBiasDistribution";
import { getCarouselArticleIds } from "~/utils/getCarouselArticleIds";
import { groupByDay } from "~/utils/groupByDay";
import { resolvePlural } from "~/utils/resolvePlural";
import { biasSide, type BiasSide } from "~/utils/biasSide";
import type { StoryMention } from "~/utils/socialPost";
import type { StoryBullet } from "~/utils/storySummary";
import { config, isCategoryKey, type CategoryKeyValue } from "~/config";
import { timeDiffInSlovenian } from "~/utils/timeDiffInSlovenian";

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
  /** Fresh stories from the category and home lists. */
  related: RelatedStory[];
  /** Stories on the same topic, best first. A promise when not cached yet. */
  topicStories: RelatedStory[] | Promise<RelatedStory[]>;
};

type SideFilter = "all" | BiasSide;

/** Category stories shown beside the summary when none share the topic. */
const NEXT_STORIES = 3;
/** Stories in "Več zgodb". */
const MORE_STORIES = 6;
/** Articles the timeline shows on narrow screens before "Prikaži vse". */
const COLLAPSED_ARTICLES = 4;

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
  const [side, setSide] = useState<SideFilter>("all");
  const [expanded, setExpanded] = useState(false);
  // Render the full, unfiltered timeline before the browser follows an
  // #article- anchor, so a linked article hidden by the bias filter or the
  // collapsed mobile list exists to scroll to.
  const showAll = () =>
    flushSync(() => {
      setSide("all");
      setExpanded(true);
    });
  // Same for a shared link that already carries the anchor.
  useEffect(() => {
    const hash = window.location.hash;
    if (!/^#article-\d+$/.test(hash)) return;
    setExpanded(true);
    // The browser already tried (and missed) the hidden card; scroll once
    // the expanded list has rendered.
    requestAnimationFrame(() =>
      document.getElementById(hash.slice(1))?.scrollIntoView(),
    );
  }, []);
  const articlesById = new Map(articles.map((a) => [a.id, a]));
  const providers =
    data.allProviders?.length > 0
      ? data.allProviders
      : uniqueProviders(articles);
  const totalArticleCount = data.totalArticleCount ?? articles.length;
  // One outlet leaves nothing to compare: its article moves up under the
  // summary, and the bias chart and coverage timeline are left out.
  const singleSource = providers.length === 1;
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

  const mentionCounts = new Map<number, number>();
  for (const mention of mentions) {
    for (const id of mention.articleIds) {
      mentionCounts.set(id, (mentionCounts.get(id) ?? 0) + 1);
    }
  }

  return (
    <article className="mx-auto max-w-6xl px-1 py-1 md:py-6">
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

      {/* lg: main column (header, hero, coverage) + sidebar. The sidebar spans
          both rows; on narrow screens it falls between hero and coverage. A
          sidebar taller than the main column stretches the second row only. */}
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[auto_1fr] xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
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
        </div>

        <aside className="flex min-w-0 flex-col gap-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {story.bullets.length > 0 ? (
            <KeyPoints
              bullets={story.bullets}
              articlesById={articlesById}
              showSources={!singleSource}
              onSourceClick={showAll}
              storyId={story.id}
              storyTitle={story.title}
              canonicalUrl={canonicalUrl}
              categoryKey={primaryCategory?.key ?? null}
            />
          ) : fallbackSummaryArticle ? (
            <FallbackSummary
              article={fallbackSummaryArticle}
              showSource={!singleSource}
              onSourceClick={showAll}
              storyId={story.id}
              storyTitle={story.title}
              canonicalUrl={canonicalUrl}
              categoryKey={primaryCategory?.key ?? null}
            />
          ) : null}
          {singleSource ? (
            <SourceCard
              articles={articles}
              storyTitle={story.title}
              summarizedArticleId={fallbackSummaryArticle?.id ?? null}
              storyCategory={primaryCategory?.key ?? null}
              mentionCounts={mentionCounts}
            />
          ) : (
            <BiasStrip biasStats={biasStats} verdict={verdict} />
          )}
          <WithTopicStories
            topicStories={data.topicStories}
            fallback={<NextStoriesSkeleton />}
          >
            {(topic) => (
              <NextStories
                stories={nextStories(topic, data.related)}
                relation={topic.length > 0 ? "topic" : "category"}
                storyId={story.id}
                category={primaryCategory}
              />
            )}
          </WithTopicStories>
          {!singleSource && (
            <div className="hidden lg:sticky lg:top-20 lg:block xl:top-32">
              <BiasDistribution
                biasDistribution={biasStats}
                providers={providers}
                verdict={verdict}
                minRows={3}
              />
            </div>
          )}
        </aside>

        <div className="flex min-w-0 flex-col gap-10">
          {mentions.length > 0 && (
            <SocialMentions mentions={mentions} articlesById={articlesById} />
          )}
          {singleSource ? (
            <MoreStories data={data} />
          ) : (
            <CoverageTimeline
              articles={articles}
              totalArticleCount={totalArticleCount}
              storyCategory={primaryCategory?.key ?? null}
              side={side}
              onSideChange={setSide}
              expanded={expanded}
              onExpand={() => {
                setExpanded(true);
                window.posthog?.capture("story_timeline_expand", {
                  story_id: story.id,
                  article_count: totalArticleCount,
                  ...(primaryCategory?.key
                    ? { story_category: primaryCategory.key }
                    : {}),
                });
              }}
              mentionCounts={mentionCounts}
              oldestDate={oldestDate}
              newestDate={newestDate}
            />
          )}
        </div>
      </div>

      {!singleSource && <MoreStories data={data} wide />}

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
    </article>
  );
}

/**
 * Renders `children` with the same-topic stories: at once when they were
 * cached, otherwise after the page as they stream in. A failed stream counts
 * as no matches rather than taking the page down.
 */
function WithTopicStories({
  topicStories,
  fallback,
  children,
}: {
  topicStories: StoryPageData["topicStories"];
  fallback: ReactNode;
  children: (topic: RelatedStory[]) => ReactNode;
}) {
  return (
    <Suspense fallback={fallback}>
      <Await resolve={topicStories} errorElement={children([])}>
        {children}
      </Await>
    </Suspense>
  );
}

/** Beside the summary: the same topic, or the category when nothing matches. */
function nextStories(topic: RelatedStory[], related: RelatedStory[]) {
  return topic.length > 0 ? topic : related.slice(0, NEXT_STORIES);
}

/** "Več zgodb", without the stories already linked beside the summary. */
function MoreStories({
  data: { story, related, topicStories, primaryCategory },
  wide = false,
}: {
  data: StoryPageData;
  wide?: boolean;
}) {
  return (
    <WithTopicStories topicStories={topicStories} fallback={null}>
      {(topic) => {
        const shown = new Set(nextStories(topic, related).map((s) => s.to));
        return (
          <RelatedStories
            stories={related
              .filter((s) => !shown.has(s.to))
              .slice(0, MORE_STORIES)}
            storyId={story.id}
            category={primaryCategory}
            wide={wide}
          />
        );
      }}
    </WithTopicStories>
  );
}

/** Live stories from the same category (then the home feed): readers get a
 * next click, crawlers a path from every story to the fresh ones. */
function RelatedStories({
  stories,
  storyId,
  category,
  wide,
}: {
  stories: RelatedStory[];
  storyId: number;
  category: StoryPageData["primaryCategory"];
  /** Spans the page under both columns instead of sitting in the main one. */
  wide: boolean;
}) {
  if (stories.length === 0) return null;
  return (
    <section aria-labelledby="related-stories" className={cn(wide && "mt-16")}>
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
      <ul
        className={cn(
          "grid gap-x-6 gap-y-5 sm:grid-cols-2",
          wide && "lg:grid-cols-3",
        )}
      >
        {stories.map((related, index) => (
          <li key={related.to}>
            <Link
              to={related.to}
              className="group flex gap-3"
              onClick={() =>
                trackRelatedStoryClick({
                  module: "more_stories",
                  relation: "category",
                  position: NEXT_STORIES + index,
                  fromStoryId: storyId,
                  toStory: related,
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

function KeyPoints({
  bullets,
  articlesById,
  showSources,
  onSourceClick,
  storyId,
  storyTitle,
  canonicalUrl,
  categoryKey,
}: {
  bullets: StoryBullet[];
  articlesById: Map<number, StoryArticle>;
  /** Off for a single outlet, where every bullet would repeat the same name. */
  showSources: boolean;
  onSourceClick: () => void;
  storyId: number;
  storyTitle: string;
  canonicalUrl: string;
  categoryKey: string | null;
}) {
  return (
    <section
      aria-labelledby="key-points"
      className="bg-surface-light text-surface-light-text rounded-lg border border-current/10 p-4 shadow-xs"
    >
      <h2 id="key-points" className="mb-4 font-bold tracking-wide uppercase">
        Na kratko
      </h2>

      <ul className="space-y-4">
        {bullets.map((bullet, index) => (
          <li key={index} className="flex gap-3">
            <span
              aria-hidden
              className="bg-electricblue mt-[0.55rem] size-1.5 shrink-0 rounded-full"
            />
            <div className="min-w-0 flex-1">
              <p className="text-primary text-[0.95rem] leading-snug text-pretty">
                {bullet.text}
              </p>
              {showSources && (
                <BulletSources
                  articles={bullet.articleIds.flatMap((id) => {
                    const article = articlesById.get(id);
                    return article ? [article] : [];
                  })}
                  onClick={onSourceClick}
                />
              )}
            </div>
          </li>
        ))}
      </ul>

      <p className="text-primary/50 mt-4 flex items-start gap-1.5 text-[11px] leading-snug">
        <Sparkles className="mt-px size-3 shrink-0" />
        Samodejni povzetek poročanja. Lahko se posodobi, ko pridejo novi članki.
      </p>

      <InlineShareStrip
        storyId={storyId}
        storyTitle={storyTitle}
        canonicalUrl={canonicalUrl}
        categoryKey={categoryKey}
      />
    </section>
  );
}

/** Lead-article summary when no multi-article story_summary exists yet. */
function FallbackSummary({
  article,
  showSource,
  onSourceClick,
  storyId,
  storyTitle,
  canonicalUrl,
  categoryKey,
}: {
  article: StoryArticle;
  showSource: boolean;
  onSourceClick: () => void;
  storyId: number;
  storyTitle: string;
  canonicalUrl: string;
  categoryKey: string | null;
}) {
  return (
    <section
      aria-labelledby="key-points"
      className="bg-surface-light text-surface-light-text rounded-lg border border-current/10 p-4 shadow-xs"
    >
      <h2 id="key-points" className="mb-3 font-bold tracking-wide uppercase">
        Na kratko
      </h2>
      <p className="text-primary text-[0.95rem] leading-snug text-pretty">
        {article.summary}
      </p>
      {showSource && (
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
      )}
      <InlineShareStrip
        storyId={storyId}
        storyTitle={storyTitle}
        canonicalUrl={canonicalUrl}
        categoryKey={categoryKey}
      />
    </section>
  );
}

/**
 * The one outlet covering a story, right under the summary: its newest article
 * with a button, then any others it published on the story.
 */
function SourceCard({
  articles: [lead, ...others],
  storyTitle,
  summarizedArticleId,
  storyCategory,
  mentionCounts,
}: {
  articles: StoryArticle[];
  /** Often the article's own headline, which then isn't repeated here. */
  storyTitle: string;
  /** The article "Na kratko" already quotes, so its summary isn't repeated. */
  summarizedArticleId: number | null;
  storyCategory: string | null;
  mentionCounts: Map<number, number>;
}) {
  const biasRating = lead.newsProvider.biasRating ?? "";
  const linkProps = (article: StoryArticle) => ({
    id: `article-${article.id}`,
    href: article.url,
    articleId: article.id,
    outletKey: article.newsProviderKey,
    source: "story" as const,
    storyCategory,
  });

  return (
    <section
      aria-labelledby="source"
      className="bg-surface-light text-surface-light-text rounded-lg border border-current/10 p-4 shadow-xs"
    >
      <h2 id="source" className="mb-3 font-bold tracking-wide uppercase">
        Vir
      </h2>
      <PublisherArticleLink
        {...linkProps(lead)}
        className="group target:ring-electricblue/60 block scroll-mt-28 rounded-md target:ring-2 target:ring-offset-4 xl:scroll-mt-40"
      >
        <span className="flex items-center gap-2 text-sm">
          <ProviderImage
            provider={lead.newsProvider}
            className="border-primary/10 size-6 shrink-0 rounded-full border object-contain"
          />
          <span className="text-primary min-w-0 truncate font-bold">
            {lead.newsProvider.name}
          </span>
          <span
            className={cn(
              "shrink-0 rounded-sm px-1.5 py-px text-[10px] font-semibold uppercase",
              biasKeyToColor(biasRating),
            )}
          >
            {biasKeyToLabel(biasRating)}
          </span>
        </span>
        {lead.title !== storyTitle && (
          <span className="text-primary group-hover:text-link mt-2.5 line-clamp-3 block leading-snug font-semibold text-pretty transition-colors first-letter:uppercase">
            {lead.title}
          </span>
        )}
        {lead.summary && lead.id !== summarizedArticleId && (
          <span className="text-primary/65 mt-1.5 line-clamp-2 block text-sm leading-relaxed text-pretty">
            {lead.summary}
          </span>
        )}
        <SourceArticleMeta
          article={lead}
          mentionCount={mentionCounts.get(lead.id) ?? 0}
        />
        <span className="bg-primary text-primary-text mt-3.5 flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold transition-opacity group-hover:opacity-90">
          Preberi celoten članek
          <ArrowUpRight className="size-4" aria-hidden />
        </span>
      </PublisherArticleLink>

      {others.length > 0 && (
        <ul className="border-primary/10 mt-4 space-y-3 border-t pt-4">
          {others.map((article) => (
            <li key={article.id}>
              <PublisherArticleLink
                {...linkProps(article)}
                className="group target:ring-electricblue/60 block scroll-mt-28 rounded-md target:ring-2 target:ring-offset-4 xl:scroll-mt-40"
              >
                <span className="text-primary group-hover:text-link line-clamp-2 block text-sm leading-snug font-semibold text-pretty transition-colors first-letter:uppercase">
                  {article.title}
                </span>
                <SourceArticleMeta
                  article={article}
                  mentionCount={mentionCounts.get(article.id) ?? 0}
                />
              </PublisherArticleLink>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SourceArticleMeta({
  article,
  mentionCount,
}: {
  article: StoryArticle;
  mentionCount: number;
}) {
  const publishedAt = new Date(article.publishedAt);
  return (
    <span className="text-primary/50 mt-1 flex flex-wrap items-center gap-x-2 text-xs">
      <time dateTime={article.publishedAt} className="tabular-nums">
        {formatSlovenianShortDate(publishedAt)},{" "}
        {formatSlovenianTime(publishedAt)}
      </time>
      {article.author && <span className="truncate">{article.author}</span>}
      {article.isPaywalled && <span>Plačljiv članek</span>}
      {mentionCount > 0 && (
        <span className="flex items-center gap-1">
          <MessageCircle className="size-3.5" aria-hidden />
          {mentionCount}
        </span>
      )}
    </span>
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
    <div className="border-primary/10 mt-4 flex flex-wrap items-center gap-1.5 border-t pt-3">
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

function StoryArticleCard({
  article,
  mentionCount,
  storyCategory,
}: {
  article: StoryArticle;
  mentionCount: number;
  storyCategory: string | null;
}) {
  const publishedAt = new Date(article.publishedAt);
  const image = article.imageUrls?.find(
    (url) => !url.toLowerCase().endsWith(".mp4"),
  );

  return (
    <PublisherArticleLink
      id={`article-${article.id}`}
      href={article.url}
      articleId={article.id}
      outletKey={article.newsProviderKey}
      source="story"
      storyCategory={storyCategory}
      className={cn(
        "group bg-surface-light border-primary/10 flex scroll-mt-24 gap-3 rounded-xl border p-3.5 shadow-xs transition-all duration-200 sm:gap-4 md:p-5 xl:scroll-mt-36",
        "hover:border-primary/25 hover:shadow-vidik",
        "target:ring-electricblue/60 target:ring-2",
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <ProviderImage
            provider={article.newsProvider}
            className="border-primary/10 size-5 rounded-full border object-contain"
          />
          <span className="text-primary font-bold">
            {article.newsProvider.name}
          </span>
          <span
            className={cn(
              "rounded-sm px-1.5 py-px text-[10px] font-semibold uppercase",
              biasKeyToColor(article.newsProvider.biasRating ?? ""),
            )}
          >
            {biasKeyToLabel(article.newsProvider.biasRating ?? "")}
          </span>
          <time
            dateTime={article.publishedAt}
            className="text-primary/50 tabular-nums"
          >
            {formatSlovenianTime(publishedAt)}
          </time>
          {article.isPaywalled && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="text-primary/50">
                  <DollarSign className="size-3.5" />
                </span>
              </TooltipTrigger>
              <TooltipContent>Članek je plačljiv</TooltipContent>
            </Tooltip>
          )}
          {mentionCount > 0 && (
            <span className="text-primary/60 flex items-center gap-1">
              <MessageCircle className="size-3.5" />
              {mentionCount}
            </span>
          )}
        </div>

        <h4 className="text-primary group-hover:text-link line-clamp-2 text-base leading-snug font-semibold text-pretty transition-colors first-letter:uppercase md:text-lg">
          {article.title}
          <ArrowUpRight className="ml-1 inline size-4 opacity-0 transition-opacity group-hover:opacity-60" />
        </h4>

        {article.summary && (
          <p className="text-primary/65 mt-1.5 line-clamp-2 text-sm leading-relaxed text-pretty">
            {article.summary}
          </p>
        )}

        {article.author && (
          <p className="text-primary/45 mt-2 truncate text-xs">
            {article.author}
          </p>
        )}
      </div>

      {image && (
        <img
          src={image}
          alt=""
          loading="lazy"
          className="bg-primary/5 aspect-square w-16 shrink-0 self-start rounded-md object-cover sm:aspect-[4/3] sm:w-28 sm:rounded-lg md:w-36"
        />
      )}
    </PublisherArticleLink>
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
      className="bg-surface-light text-surface-light-text rounded-lg border border-current/10 p-4 shadow-xs lg:hidden"
    >
      <div className="mb-2.5 flex items-center justify-between text-sm font-bold tracking-wide uppercase">
        Pristranskost virov
        <BiasInfoTooltip />
      </div>
      <div className="flex h-2.5 overflow-hidden rounded-full">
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
    // A stand-in keeps the desktop column from looking empty. On phones it
    // would only push the summary down.
    return (
      <figure className="bg-muted border-primary/10 relative aspect-video overflow-hidden rounded-xl border max-lg:hidden">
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
