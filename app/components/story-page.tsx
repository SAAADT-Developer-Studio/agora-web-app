import type { InferSelectModel } from "drizzle-orm";
import useEmblaCarousel from "embla-carousel-react";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import {
  ArrowUpRight,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  DollarSign,
  MessageCircle,
  Share,
  Sparkles,
} from "lucide-react";
import fallbackArticleImage from "~/assets/fallback.png";
import redditIcon from "~/assets/reddit.svg";
import { BiasDistribution } from "~/components/bias-distribution";
import { BiasInfoTooltip } from "~/components/bias-info-tooltip";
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
import { biasKeyToColor, biasSegmentClass } from "~/utils/biasKeyToColor";
import { BiasBar } from "~/components/story-meta";
import { biasKeyToLabel } from "~/utils/biasKeyToLabel";
import { getBiasDistribution } from "~/utils/getBiasDistribution";
import { getCarouselArticleIds } from "~/utils/getCarouselArticleIds";
import { groupByDay } from "~/utils/groupByDay";
import { resolvePlural } from "~/utils/resolvePlural";
import { biasSide, type BiasSide } from "~/utils/biasSide";
import type { StoryMention } from "~/utils/socialPost";
import type { StoryBullet } from "~/utils/storySummary";
import { config, isCategoryKey, type CategoryKeyValue } from "~/config";
import type { RelatedStory } from "~/lib/seo/story";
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
  /** Newest first. */
  articles: StoryArticle[];
  mentions: StoryMention[];
  uniqueCategories: string[];
  /** The category most members list first; the breadcrumb and "more stories" link to it. */
  primaryCategory: { key: CategoryKeyValue; name: string; path: string } | null;
  /** Absolute photo URLs for structured data and social cards, best first. */
  images: string[];
  /** Other live stories, linked under the coverage. */
  related: RelatedStory[];
};

type SideFilter = "all" | BiasSide;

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
    // One crumb: a story isn't nested under several categories, and extra
    // crumbs wrapped out of view on phones.
    .slice(0, 1)
    .flatMap((key) => config.categories.filter((c) => c.key === key));
  const [side, setSide] = useState<SideFilter>("all");
  const [limit, setLimit] = useState(TIMELINE_PREVIEW);
  // Render the full, unfiltered timeline before the browser follows an
  // #article- anchor, so a linked article hidden by the filter or the
  // collapsed list exists to scroll to.
  const showAll = () =>
    flushSync(() => {
      setSide("all");
      setLimit(Infinity);
    });

  const articlesById = new Map(articles.map((a) => [a.id, a]));
  const providers = uniqueProviders(articles);
  const times = articles.map((a) => Date.parse(a.publishedAt));
  const oldestDate = new Date(Math.min(...times));
  const newestDate = new Date(Math.max(...times));

  const mentionCounts = new Map<number, number>();
  for (const mention of mentions) {
    for (const id of mention.articleIds) {
      mentionCounts.set(id, (mentionCounts.get(id) ?? 0) + 1);
    }
  }

  return (
    <article className="mx-auto max-w-6xl py-1 md:py-6">
      <div className="text-primary/70 mb-6 flex items-center gap-3 text-xs font-semibold tracking-widest uppercase md:mb-8">
        <nav aria-label="Drobtine" className="min-w-0">
          <ol className="flex min-w-0 gap-3">
            <li>
              <Link
                to="/"
                className="text-primary hover:text-link -my-3 inline-flex min-h-11 items-center"
              >
                Vidik
              </Link>
            </li>
            {crumbCategories.map((category) => (
              <li className="flex min-w-0 gap-3" key={category.key}>
                <span aria-hidden>/</span>
                <Link
                  to={category.path}
                  className="hover:text-link -my-3 block min-h-11 truncate py-3 leading-5"
                >
                  {category.name}
                </Link>
              </li>
            ))}
          </ol>
        </nav>
        <ShareButtons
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
              articleCount={articles.length}
              modifiedAt={story.modifiedAt}
              isDeveloping={story.isDeveloping}
            />
            <CoverageSummary articles={articles} />
          </header>

          <HeroImageCarousel
            articles={articles}
            onCaptionClick={showAll}
            title={story.title}
          />
        </div>

        <aside className="flex min-w-0 flex-col gap-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {story.bullets.length > 0 && (
            <KeyPoints
              bullets={story.bullets}
              articlesById={articlesById}
              onSourceClick={showAll}
            />
          )}
          <div className="hidden lg:sticky lg:top-28 lg:block xl:top-32">
            <BiasDistribution
              biasDistribution={getBiasDistribution(articles)}
              providers={providers}
            />
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-10">
          <CoverageTimeline
            articles={articles}
            side={side}
            onSideChange={setSide}
            limit={limit}
            onMore={() => setLimit((l) => l + TIMELINE_BATCH)}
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
        <RelatedStories stories={data.related} category={primaryCategory} />
      )}

      <p className="text-primary/65 mx-auto mt-16 max-w-xl text-center text-xs leading-relaxed text-pretty">
        Vidik je to zgodbo samodejno sestavil iz {articles.length}{" "}
        {resolvePlural({
          count: articles.length,
          singular: "članka",
          dual: "člankov",
          plural: "člankov",
        })}{" "}
        iz {providers.length}{" "}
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
  category,
}: {
  stories: RelatedStory[];
  category: StoryPageData["primaryCategory"];
}) {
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
        {stories.map((related) => (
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
                <span className="text-primary/65 mt-1 block text-xs">
                  {related.providerCount} {sourcesNoun(related.providerCount)}
                  {related.lastPublishedAt && (
                    <>
                      {" · "}
                      <time dateTime={related.lastPublishedAt}>
                        <RelativeTime date={related.lastPublishedAt} />
                      </time>
                    </>
                  )}
                </span>
                {related.biasDistribution && (
                  <BiasBar
                    distribution={related.biasDistribution}
                    labels="row"
                    className="mt-2"
                  />
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 1 vir, 2 vira, 3–4 viri, 5+ virov (by the last two digits). */
function sourcesNoun(count: number) {
  const mod = count % 100;
  if (mod === 1) return "vir";
  if (mod === 2) return "vira";
  if (mod === 3 || mod === 4) return "viri";
  return "virov";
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
      {/* Below lg the logos appear grouped by side under the split. */}
      <div className="hidden items-center lg:flex">
        {shown.map((provider) => (
          <ProviderImage
            key={provider.key}
            provider={provider}
            className="border-surface bg-surface-light -ml-2 size-7 rounded-full border-2 object-contain first:ml-0"
          />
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
}: {
  bullets: StoryBullet[];
  articlesById: Map<number, StoryArticle>;
  onSourceClick: () => void;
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

      <p className="text-primary/65 mt-4 flex items-start gap-1.5 text-[11px] leading-snug">
        <Sparkles className="mt-px size-3 shrink-0" />
        Samodejni povzetek poročanja. Lahko se posodobi, ko pridejo novi članki.
      </p>
    </section>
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
  // One chip per outlet: the same outlet cited twice on a bullet is noise.
  const byOutlet = articles.filter(
    (a, i) =>
      articles.findIndex((b) => b.newsProviderKey === a.newsProviderKey) === i,
  );
  const shown = byOutlet.slice(0, 4);
  const hidden = byOutlet.length - shown.length;

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1">
      {shown.map((article) => (
        <Tooltip key={article.id}>
          <TooltipTrigger asChild>
            <a
              href={`#article-${article.id}`}
              onClick={onClick}
              aria-label={`${article.newsProvider.name}: ${article.title}`}
              className="border-primary/10 bg-primary/[0.04] hover:border-electricblue/50 hover:bg-electricblue/10 text-primary/70 flex min-h-8 items-center gap-1.5 rounded-full border py-1 pr-2.5 pl-1 text-xs font-semibold transition-colors"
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
        <span className="text-primary/65 text-[11px] font-semibold">
          +{hidden}
        </span>
      )}
    </div>
  );
}

function CoverageTimeline({
  articles,
  side,
  onSideChange,
  limit,
  onMore,
  mentionCounts,
  oldestDate,
  newestDate,
}: {
  articles: StoryArticle[];
  oldestDate: Date;
  newestDate: Date;
  side: SideFilter;
  onSideChange: (side: SideFilter) => void;
  limit: number;
  onMore: () => void;
  mentionCounts: Map<number, number>;
}) {
  const counts = new Map<SideFilter, number>([["all", articles.length]]);
  for (const article of articles) {
    const key = biasSide(article.newsProvider.biasRating);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  // A filter with one usable option isn't a choice; hide it.
  const sidesWithArticles = (["left", "center", "right"] as const).filter(
    (key) => (counts.get(key) ?? 0) > 0,
  ).length;
  const filtered =
    side === "all"
      ? articles
      : articles.filter((a) => biasSide(a.newsProvider.biasRating) === side);
  // Big stories ran to 9,000px on phones: show the newest few, then load
  // more in batches. A tail of one or two isn't worth a button.
  const collapsed = filtered.length > limit + 2;
  const visible = collapsed ? filtered.slice(0, limit) : filtered;
  // After "Pokaži še", move focus to the first newly shown article so
  // keyboard readers continue where the list grew, not past it.
  const [focusFrom, setFocusFrom] = useState<number | null>(null);
  useEffect(() => {
    if (focusFrom === null) return;
    const first = visible[focusFrom];
    if (first)
      document
        .getElementById(`article-${first.id}`)
        ?.focus({ preventScroll: false });
    setFocusFrom(null);
  }, [focusFrom, visible]);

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
          <p className="text-primary/70 mt-1 text-sm">
            {formatSlovenianSpan(oldestDate, newestDate)} · najnovejši na vrhu
          </p>
        </div>

        {sidesWithArticles >= 2 && (
          <div
            role="group"
            aria-label="Filtriraj po pristranskosti"
            className="bg-primary/[0.06] grid w-full grid-cols-4 gap-1 rounded-lg p-1 sm:flex sm:w-auto"
          >
            {biasSides.map(({ key, label, dot }) => {
              const count = counts.get(key) ?? 0;
              const active = side === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  disabled={count === 0}
                  onClick={() => onSideChange(key)}
                  className={cn(
                    "flex min-h-11 min-w-0 flex-wrap items-center justify-center gap-x-1.5 rounded-md px-1 py-1 text-sm leading-tight font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-10 sm:flex-nowrap sm:px-3 md:min-h-8 md:text-xs",
                    active
                      ? "bg-surface-light text-primary shadow-xs"
                      : "text-primary/70 hover:text-primary",
                  )}
                >
                  {dot && (
                    <span
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        biasKeyToColor(dot),
                      )}
                    />
                  )}
                  {label}
                  <span className="text-primary/65 basis-full text-center text-xs tabular-nums sm:basis-auto sm:text-sm">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="space-y-8">
        {groupByDay(visible).map((group) => (
          <div key={`${group.dayKey}-${group.items[0].id}`}>
            <h3 className="text-primary/65 mb-3 text-xs font-bold tracking-wider uppercase">
              {formatSlovenianWeekdayDate(group.date)}
            </h3>
            <ol className="border-primary/10 space-y-3 sm:ml-1.5 sm:border-l sm:pl-5 md:pl-6">
              {group.items.map((article) => (
                <li key={article.id} className="relative">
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
                  />
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
      {collapsed && (
        <button
          type="button"
          onClick={() => {
            setFocusFrom(visible.length);
            onMore();
          }}
          className="border-primary/15 text-primary hover:bg-primary/5 focus-visible:ring-electricblue mt-6 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none"
        >
          {filtered.length - limit > TIMELINE_BATCH
            ? `Pokaži še ${TIMELINE_BATCH} od ${filtered.length - limit}`
            : `Pokaži še ${filtered.length - limit}`}
          <ChevronDown aria-hidden className="size-4" />
        </button>
      )}
    </section>
  );
}

const TIMELINE_PREVIEW = 8;
const TIMELINE_BATCH = 30;

function StoryArticleCard({
  article,
  mentionCount,
}: {
  article: StoryArticle;
  mentionCount: number;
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
      className={cn(
        "group bg-surface-light border-primary/10 flex gap-3 rounded-xl border p-3.5 shadow-xs transition-all duration-200 sm:gap-4 md:p-5",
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
          {/* Unrated outlets get no chip: "neznano" read as a broken tag. */}
          {article.newsProvider.biasRating && (
            <span
              className={cn(
                "rounded-sm px-1.5 py-px text-[11px] font-semibold uppercase",
                biasKeyToColor(article.newsProvider.biasRating),
              )}
            >
              {biasKeyToLabel(article.newsProvider.biasRating)}
            </span>
          )}
          <time
            dateTime={article.publishedAt}
            className="text-primary/65 tabular-nums"
          >
            {formatSlovenianTime(publishedAt)}
          </time>
          {article.isPaywalled && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="text-primary/65">
                  <DollarSign className="size-3.5" />
                </span>
              </TooltipTrigger>
              <TooltipContent>Članek je plačljiv</TooltipContent>
            </Tooltip>
          )}
          {mentionCount > 0 && (
            <span className="text-primary/70 flex items-center gap-1">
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
          <p className="text-primary/65 mt-1.5 line-clamp-2 hidden text-sm leading-relaxed text-pretty sm:block">
            {article.summary}
          </p>
        )}

        {article.author && (
          <p className="text-primary/65 mt-2 truncate text-xs">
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
        <span className="text-primary/65 text-sm tabular-nums">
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
                  <p className="text-primary/65 mt-1 truncate text-xs">
                    {[
                      mention.community && `r/${mention.community}`,
                      mention.postedAt &&
                        timeDiffInSlovenian(new Date(mention.postedAt), now),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {article && (
                    <p className="text-primary/70 mt-auto flex items-center gap-1.5 pt-2 text-xs">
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

const OUTLETS_PER_SIDE = 6;

/**
 * Who covered it, by side: the per-outlet view the desktop sidebar shows,
 * compacted into three logo rows for phones and tablets.
 */
function OutletsBySide({ articles }: { articles: StoryArticle[] }) {
  const bySide = { left: [], center: [], right: [] } as Record<
    "left" | "center" | "right",
    StoryArticle["newsProvider"][]
  >;
  const seen = new Set<string>();
  for (const article of articles) {
    const side = biasSide(article.newsProvider.biasRating);
    if (!side || seen.has(article.newsProvider.key)) continue;
    seen.add(article.newsProvider.key);
    bySide[side].push(article.newsProvider);
  }
  const rows = [
    { key: "left", label: "Leva" },
    { key: "center", label: "Center" },
    { key: "right", label: "Desna" },
  ] as const;

  return (
    <dl className="mt-3 grid grid-cols-[3.75rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5 text-sm lg:hidden">
      {rows.map(({ key, label }) => {
        const outlets = bySide[key];
        const extra = outlets.length - OUTLETS_PER_SIDE;
        return (
          <div key={key} className="contents">
            <dt className="text-primary/70 font-medium">{label}</dt>
            <dd className="flex min-h-7 min-w-0 items-center gap-1">
              {outlets.length === 0 ? (
                <span className="text-primary/70">—</span>
              ) : (
                <>
                  {outlets.slice(0, OUTLETS_PER_SIDE).map((provider) => (
                    <ProviderImage
                      key={provider.key}
                      provider={provider}
                      loading="lazy"
                      title={provider.name}
                      className="border-primary/10 size-7 shrink-0 rounded-full border bg-white object-contain"
                    />
                  ))}
                  {extra > 0 && (
                    <span className="text-primary/70 pl-1 text-xs font-semibold tabular-nums">
                      +{extra}
                    </span>
                  )}
                </>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

const SIDE_GAP_LABEL = {
  left: "Levi mediji o tem ne poročajo.",
  center: "Sredinski mediji o tem ne poročajo.",
  right: "Desni mediji o tem ne poročajo.",
} as const;

/**
 * The story's coverage split, right under the headline: the one thing a
 * reader comes to Vidik for, so it shouldn't wait below the photo and the
 * summary. Links down to the per-outlet list.
 */
function CoverageSummary({ articles }: { articles: StoryArticle[] }) {
  const dist = getBiasDistribution(articles);
  if (dist.totalCount === 0) return null;
  const segments = [
    {
      key: "left",
      label: "Leva",
      percent: dist.leftPercent,
      count: dist.leftCount,
    },
    {
      key: "center",
      label: "Center",
      percent: dist.centerPercent,
      count: dist.centerCount,
    },
    {
      key: "right",
      label: "Desna",
      percent: dist.rightPercent,
      count: dist.rightCount,
    },
  ] as const;
  // A missing side only means something once several rated outlets (not
  // just several articles from one outlet) have reported. Judged on raw
  // counts, not rounded percentages.
  const ratedOutlets = new Set(
    articles
      .filter((a) => a.newsProvider.biasRating !== null)
      .map((a) => a.newsProvider.key),
  ).size;
  const missing =
    ratedOutlets >= 3 ? segments.find((s) => s.count === 0) : undefined;

  return (
    <section aria-labelledby="coverage-split" className="mt-4">
      {/* Percentages count articles, not outlets: say so next to the counts. */}
      <h2
        id="coverage-split"
        className="text-primary/65 mb-1 text-xs font-semibold tracking-wider uppercase"
      >
        Delež člankov po usmeritvi medija
      </h2>
      <div className="mb-2 flex items-baseline justify-between gap-3 text-sm tabular-nums">
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {segments.map((segment) => (
            <span key={segment.key} className="font-semibold">
              <span className="text-primary/65 font-medium">
                {segment.label}
              </span>{" "}
              {segment.percent} %
            </span>
          ))}
        </div>
        <span className="-my-2 shrink-0">
          <BiasInfoTooltip />
        </span>
      </div>
      <div
        aria-hidden
        className="bg-primary/10 flex h-2.5 gap-0.5 overflow-hidden rounded-full"
      >
        {segments.map(
          (segment) =>
            segment.percent > 0 && (
              <div
                key={segment.key}
                className={cn("h-full", biasSegmentClass(segment.key))}
                style={{ width: `${segment.percent}%` }}
              />
            ),
        )}
      </div>
      <OutletsBySide articles={articles} />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
        {missing ? (
          <span className="text-primary/75 font-medium">
            {SIDE_GAP_LABEL[missing.key]}
          </span>
        ) : (
          <span />
        )}
        {ratedOutlets >= 2 && (
          <a
            href="#coverage"
            className="text-link -my-2 inline-flex min-h-10 items-center font-semibold hover:underline"
          >
            Primerjaj vire ↓
          </a>
        )}
      </div>
    </section>
  );
}

function ShareButtons({ save }: { save: SaveableStory }) {
  const [hasCopied, setHasCopied] = useState(false);
  const savedStories = useSavedStories();
  const saved = savedStories.isSaved(save.id);
  const navigate = useNavigate();

  const handleSave = () => {
    const nowSaved = savedStories.toggle(save);
    window.posthog?.capture("story_save", {
      story_id: save.id,
      saved: nowSaved,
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

  // Desktop browsers without Web Share copy the link instead of throwing.
  const handleShare = () => {
    if (typeof navigator.share !== "function") return handleCopy();
    navigator
      .share({ title: document.title, url: window.location.href })
      .catch((e) => {
        if ((e as Error)?.name !== "AbortError")
          console.error("Failed to share: ", e);
      });
  };

  const buttonClassName =
    "text-primary grid size-10 place-items-center rounded-md border border-current/20 bg-current/10 transition-colors hover:bg-current/15 focus-visible:ring-2 focus-visible:ring-current/50 focus-visible:ring-offset-1 focus-visible:outline-none active:bg-current/20";

  return (
    <div className="ml-auto flex items-center gap-1.5 normal-case">
      <div className="relative flex flex-col items-center">
        <Tooltip>
          <TooltipTrigger
            className={buttonClassName}
            onClick={handleCopy}
            aria-label="Kopiraj povezavo"
          >
            <Copy className="size-4" aria-hidden />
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
          className={buttonClassName}
          aria-label="Deli"
        >
          <Share className="size-4" aria-hidden />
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
            className="size-4"
            fill={saved ? "currentColor" : "none"}
            aria-hidden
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
  // No autoplay: a rotating caption swapped out the link a reader was about
  // to tap (or had focused). Readers swipe, or use the arrows and dots.
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: true });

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
  };

  const step = (direction: -1 | 1) => {
    if (direction < 0) emblaApi?.scrollPrev();
    else emblaApi?.scrollNext();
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
            // The dot stays small; the ::after gives it a finger-sized target.
            "relative h-1.5 rounded-full bg-white transition-all after:absolute after:-inset-x-1.5 after:-inset-y-3 after:content-['']",
            index === currentIndex ? "w-4" : "w-1.5 opacity-50",
          )}
        />
      ))}
    </div>
  );
}
