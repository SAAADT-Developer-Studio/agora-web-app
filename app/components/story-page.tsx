import type { InferSelectModel } from "drizzle-orm";
import Autoplay from "embla-carousel-autoplay";
import useEmblaCarousel from "embla-carousel-react";
import { useEffect, useState } from "react";

import { href, Link, useLocation, useNavigate } from "react-router";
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
  StoryMeta,
  trackRelatedStoryClick,
  UtrinkiLink,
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
  /** Other live stories, linked under the coverage. */
  related: RelatedStory[];
};

const layouts = { a: "Izbor", b: "Mediji", c: "Potek" } as const;
type Layout = keyof typeof layouts;

function readLayout(search: string): Layout {
  const value = new URLSearchParams(search).get("postavitev");
  return value === "b" || value === "c" ? value : "a";
}

function revealArticle(hash: string) {
  if (!/^#article-\d+$/.test(hash)) return;
  const article = document.getElementById(hash.slice(1));
  const details = article?.closest("details");
  if (details) details.open = true;
  article?.scrollIntoView();
}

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
  const location = useLocation();
  const [layout, setLayout] = useState(() => readLayout(location.search));
  useEffect(() => {
    setLayout(readLayout(window.location.search));
  }, [location.key]);
  useEffect(() => {
    const reveal = () => revealArticle(window.location.hash);
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [layout, story.id]);
  const followSource = () =>
    requestAnimationFrame(() => revealArticle(window.location.hash));
  function switchLayout(next: Layout) {
    const url = new URL(window.location.href);
    url.searchParams.set("postavitev", next);
    window.history.replaceState(window.history.state, "", url);
    setLayout(next);
  }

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
    <article className="mx-auto max-w-6xl px-1 pt-1 pb-24 md:pt-6">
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
          both rows; on narrow screens it falls between hero and coverage. */}
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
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
            onCaptionClick={followSource}
            title={story.title}
          />
          <div className="mt-6">
            {story.bullets.length > 0 ? (
              <KeyPoints
                bullets={story.bullets}
                articlesById={articlesById}
                onSourceClick={followSource}
                storyId={story.id}
                storyTitle={story.title}
                canonicalUrl={canonicalUrl}
                categoryKey={primaryCategory?.key ?? null}
              />
            ) : fallbackSummaryArticle ? (
              <FallbackSummary
                article={fallbackSummaryArticle}
                onSourceClick={followSource}
                storyId={story.id}
                storyTitle={story.title}
                canonicalUrl={canonicalUrl}
                categoryKey={primaryCategory?.key ?? null}
              />
            ) : null}
          </div>
        </div>
        <aside className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <BiasStrip biasStats={biasStats} verdict={verdict} />
          <div className="hidden lg:sticky lg:top-20 lg:block xl:top-32">
            <BiasDistribution
              biasDistribution={biasStats}
              providers={providers}
              verdict={verdict}
              minRows={3}
            />
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-10">
          <CoverageTimeline
            articles={articles}
            totalArticleCount={totalArticleCount}
            storyCategory={primaryCategory?.key ?? null}
            layout={layout}
            bullets={story.bullets}
            onExpand={() => {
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
          {mentions.length > 0 && (
            <SocialMentions mentions={mentions} articlesById={articlesById} />
          )}
        </div>
      </div>

      {data.related.length > 0 && (
        <RelatedStories
          stories={data.related}
          storyId={story.id}
          category={primaryCategory}
        />
      )}

      <div
        role="group"
        aria-label="Postavitev poročanja"
        className="border-primary/20 bg-surface-light fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-40 flex -translate-x-1/2 rounded-full border p-1 shadow-lg"
      >
        {(["a", "b", "c"] as const).map((key) => (
          <button
            type="button"
            aria-pressed={layout === key}
            key={key}
            onClick={() => switchLayout(key)}
            className={cn(
              "flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold",
              layout === key
                ? "bg-primary text-surface"
                : "text-primary/70 hover:bg-primary/5",
            )}
          >
            <span className="font-mono text-xs opacity-70">
              {key.toUpperCase()}
            </span>
            {layouts[key]}
          </button>
        ))}
      </div>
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
                  position: index,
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
                <span className="text-primary group-hover:text-link line-clamp-3 block text-base leading-relaxed font-semibold text-pretty transition-colors first-letter:uppercase">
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

function KeyPoints({
  bullets,
  articlesById,
  onSourceClick,
  storyId,
  storyTitle,
  canonicalUrl,
  categoryKey,
}: {
  bullets: StoryBullet[];
  articlesById: Map<number, StoryArticle>;
  onSourceClick: () => void;
  storyId: number;
  storyTitle: string;
  canonicalUrl: string;
  categoryKey: string | null;
}) {
  return (
    <section
      aria-labelledby="key-points"
      className="border-primary/20 border-t pt-5"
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
              <p className="text-primary text-base leading-relaxed text-pretty">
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
  onSourceClick,
  storyId,
  storyTitle,
  canonicalUrl,
  categoryKey,
}: {
  article: StoryArticle;
  onSourceClick: () => void;
  storyId: number;
  storyTitle: string;
  canonicalUrl: string;
  categoryKey: string | null;
}) {
  return (
    <section
      aria-labelledby="key-points"
      className="border-primary/20 border-t pt-5"
    >
      <h2 id="key-points" className="mb-3 font-bold tracking-wide uppercase">
        Na kratko
      </h2>
      <p className="text-primary text-base leading-relaxed text-pretty">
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
      <InlineShareStrip
        storyId={storyId}
        storyTitle={storyTitle}
        canonicalUrl={canonicalUrl}
        categoryKey={categoryKey}
      />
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
  if (
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function"
  ) {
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

type ReadingGroup = { label: string; lead: StoryArticle; rest: StoryArticle[] };

function readingGroups(
  layout: Layout,
  articles: StoryArticle[],
  bullets: StoryBullet[],
): ReadingGroup[] {
  if (!articles.length) return [];
  if (layout === "c") {
    return groupByDay(articles)
      .reverse()
      .map(({ date, items }) => ({
        label: formatSlovenianWeekdayDate(date),
        lead: items[0],
        rest: items.slice(1),
      }));
  }
  if (layout === "b") {
    const outlets = new Map<string, StoryArticle[]>();
    for (const article of articles) {
      const group = outlets.get(article.newsProviderKey);
      if (group) group.push(article);
      else outlets.set(article.newsProviderKey, [article]);
    }
    return [...outlets.values()]
      .sort((a, b) => b.length - a.length)
      .map(([lead, ...rest]) => ({
        label: lead.newsProvider.name,
        lead,
        rest,
      }));
  }
  const cited = new Set(bullets.flatMap((b) => b.articleIds));
  const first = articles[articles.length - 1];
  const picks: ReadingGroup[] = [
    { label: "Najnovejši članek", lead: articles[0], rest: [] },
  ];
  const source = articles.find(
    (a) => cited.has(a.id) && a !== first && a !== articles[0],
  );
  if (source) picks.push({ label: "Vir povzetka", lead: source, rest: [] });
  if (first !== articles[0])
    picks.push({
      label: "Najstarejši prikazani članek",
      lead: first,
      rest: [],
    });
  // Keep the remaining coverage accessible from one disclosure after the picks.
  const selected = new Set(picks.map((p) => p.lead.id));
  picks[picks.length - 1].rest = articles.filter((a) => !selected.has(a.id));
  return picks;
}

function CoverageTimeline({
  articles,
  totalArticleCount,
  storyCategory,
  layout,
  bullets,
  onExpand,
  mentionCounts,
  oldestDate,
  newestDate,
}: {
  articles: StoryArticle[];
  totalArticleCount: number;
  storyCategory: string | null;
  layout: Layout;
  bullets: StoryBullet[];
  onExpand: () => void;
  mentionCounts: Map<number, number>;
  oldestDate: Date;
  newestDate: Date;
}) {
  const groups = readingGroups(layout, articles, bullets);
  const title = {
    a: "Izbor za branje",
    b: "Poročanje po medijih",
    c: "Potek poročanja",
  }[layout];
  const card = (article: StoryArticle) => (
    <StoryArticleCard
      article={article}
      mentionCount={mentionCounts.get(article.id) ?? 0}
      storyCategory={storyCategory}
    />
  );
  return (
    <section key={layout} aria-labelledby="coverage" className="min-w-0">
      <header className="border-primary mb-6 border-t-2 pt-4">
        <h2
          id="coverage"
          className="text-2xl font-bold tracking-tight md:text-3xl"
        >
          {title}
        </h2>
        <p className="text-primary/65 mt-2 text-sm">
          {formatSlovenianSpan(oldestDate, newestDate)}
        </p>
      </header>
      <div
        className={cn(
          "space-y-7",
          layout === "c" && "border-primary/20 ml-1 border-l pl-5",
        )}
      >
        {groups.map(({ label, lead, rest }) => (
          <section key={lead.id} className="relative min-w-0">
            {layout === "c" && (
              <span
                aria-hidden
                className="bg-electricblue absolute top-1.5 -left-[25px] size-2 rounded-full"
              />
            )}
            <h3 className="mb-2 flex items-center gap-2 text-sm font-bold">
              {layout === "b" && (
                <ProviderImage
                  provider={lead.newsProvider}
                  className="size-6 rounded-full object-contain"
                />
              )}
              {label}
              {layout === "b" && (
                <span className="text-primary/65 ml-auto text-xs font-medium">
                  {biasKeyToLabel(lead.newsProvider.biasRating ?? "")}
                </span>
              )}
            </h3>
            {layout === "b" ? (
              <PublisherArticleLink
                id={`article-${lead.id}`}
                href={lead.url}
                articleId={lead.id}
                outletKey={lead.newsProviderKey}
                source="story"
                storyCategory={storyCategory}
                className="group border-primary/15 target:ring-electricblue flex scroll-mt-32 items-start justify-between gap-4 border-t pt-3 target:ring-2"
              >
                <span className="min-w-0">
                  <span className="text-primary/65 mb-1 block text-xs">
                    Najnovejša objava ·{" "}
                    {formatSlovenianWeekdayDate(new Date(lead.publishedAt))}
                  </span>
                  <span className="group-hover:text-link block text-lg leading-snug font-semibold first-letter:uppercase">
                    {lead.title}
                  </span>
                </span>
                <ArrowUpRight aria-hidden className="mt-1 size-4 shrink-0" />
              </PublisherArticleLink>
            ) : (
              card(lead)
            )}
            {rest.length > 0 && (
              <details
                className="mt-2"
                onToggle={(e) => {
                  if (e.currentTarget.open) onExpand();
                }}
              >
                <summary className="text-primary/75 hover:text-link cursor-pointer py-2 text-sm font-semibold">
                  {layout === "a"
                    ? "Preostali članki"
                    : layout === "b"
                      ? "Več iz tega medija"
                      : "Drugi članki tega dne"}{" "}
                  ({rest.length})
                </summary>
                <ul className="space-y-2">
                  {rest.map((article) => (
                    <li key={article.id}>{card(article)}</li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        ))}
      </div>
      {totalArticleCount > articles.length && (
        <p className="text-primary/50 mt-4 text-xs">
          Prikazanih je zadnjih {articles.length} od {totalArticleCount} člankov
          v tej zgodbi.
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
