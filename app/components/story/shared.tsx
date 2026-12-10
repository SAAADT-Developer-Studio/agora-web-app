import Autoplay from "embla-carousel-autoplay";
import useEmblaCarousel from "embla-carousel-react";
import { useEffect, useState } from "react";
import { href, Link, useNavigate } from "react-router";
import { toast } from "sonner";
import {
  ArrowUpRight,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  DollarSign,
  Facebook,
  Layers,
  MessageCircle,
  Share,
  Sparkles,
} from "lucide-react";
import fallbackArticleImage from "~/assets/fallback.png";
import redditIcon from "~/assets/reddit.svg";
import { BiasInfoTooltip } from "~/components/bias-info-tooltip";
import { Icon } from "~/components/icon";
import { ProviderImage } from "~/components/provider-image";
import { PublisherArticleLink } from "~/components/publisher-article-link";
import { RelativeTime, useClientNow } from "~/components/render-clock";
import {
  StoryMeta,
  trackRelatedStoryClick,
  UtrinkiLink,
} from "~/components/story-next-stories";
import { XIcon } from "~/components/social-links";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "~/components/ui/tooltip";
import { useSavedStories, type SaveableStory } from "~/hooks/use-saved-stories";
import type { SyndicatedGroup } from "~/lib/mock/storyEnrichment";
import {
  formatSlovenianShortDate,
  formatSlovenianTime,
} from "~/lib/date";
import type { RelatedStory } from "~/lib/seo/story";
import type { BiasDistribution as BiasDistributionStats } from "~/lib/services/ranking";
import { cn } from "~/lib/utils";
import { biasKeyToColor } from "~/utils/biasKeyToColor";
import { biasKeyToLabel } from "~/utils/biasKeyToLabel";
import type { BiasSide } from "~/utils/biasSide";
import { getCarouselArticleIds } from "~/utils/getCarouselArticleIds";
import type { StoryMention } from "~/utils/socialPost";
import type { StoryBullet } from "~/utils/storySummary";
import { timeDiffInSlovenian } from "~/utils/timeDiffInSlovenian";
import type {
  StoryArticle,
  StoryPageData,
  StoryProviderSummary,
} from "~/components/story-page";

export type LayoutVariant = "a" | "b" | "c";

export const LAYOUT_OPTIONS: {
  key: LayoutVariant;
  code: string;
  label: string;
}[] = [
  { key: "a", code: "A", label: "Po vidikih" },
  { key: "b", code: "B", label: "Po medijih" },
  { key: "c", code: "C", label: "Po razvoju" },
];

export function parseLayoutParam(search: string): LayoutVariant {
  const value = new URLSearchParams(search).get("postavitev")?.toLowerCase();
  if (value === "b" || value === "c") return value;
  return "a";
}

/** Accurate Slovenian inflection: 1, 2, 3–4, 5+ (mod 100). */
export function slPlural(
  count: number,
  one: string,
  two: string,
  few: string,
  many: string,
): string {
  const mod = Math.abs(count) % 100;
  if (mod === 1) return one;
  if (mod === 2) return two;
  if (mod === 3 || mod === 4) return few;
  return many;
}

export const SIDE_META: Record<
  BiasSide,
  { label: string; dotClass: string; barClass: string; textClass: string }
> = {
  left: {
    label: "Leva",
    dotClass: "bg-[#FA2D36]",
    barClass: "bg-[#FA2D36]",
    textClass: "text-[#C81D25] dark:text-[#FF7A80]",
  },
  center: {
    label: "Center",
    dotClass: "bg-primary/40 border border-primary/20",
    barClass: "bg-primary/25 dark:bg-primary/40",
    textClass: "text-primary/75",
  },
  right: {
    label: "Desna",
    dotClass: "bg-[#2D7EFF]",
    barClass: "bg-[#2D7EFF]",
    textClass: "text-[#165ECC] dark:text-[#78B3FF]",
  },
};

export function uniqueProviders(articles: StoryArticle[]): StoryProviderSummary[] {
  const byKey = new Map<string, StoryProviderSummary>();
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

export function trackStoryShare(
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

export async function copyStoryUrl(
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

export async function nativeOrCopyShare(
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

export function StoryBreadcrumbBar({
  crumbCategories,
  storyTitle,
  canonicalUrl,
  categoryKey,
  save,
}: {
  crumbCategories: { key: string; name: string; path: string }[];
  storyTitle: string;
  canonicalUrl: string;
  categoryKey: string | null;
  save: SaveableStory;
}) {
  return (
    <div className="text-primary/65 mb-4 flex items-center gap-3 text-xs font-semibold tracking-wider uppercase md:mb-6">
      <nav aria-label="Drobtine" className="min-w-0">
        <ol className="flex max-h-5 flex-wrap gap-2.5 overflow-clip">
          <li>
            <Link to="/" className="text-primary hover:text-link transition-colors">
              Vidik
            </Link>
          </li>
          {crumbCategories.map((category) => (
            <li className="flex gap-2.5" key={category.key}>
              <span aria-hidden className="text-primary/35">
                /
              </span>
              <Link
                to={category.path}
                className="hover:text-link transition-colors"
              >
                {category.name}
              </Link>
            </li>
          ))}
        </ol>
      </nav>
      <ShareButtons
        storyTitle={storyTitle}
        canonicalUrl={canonicalUrl}
        categoryKey={categoryKey}
        save={save}
      />
    </div>
  );
}

export function ShareButtons({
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
    "text-primary grid size-8 place-items-center rounded-md border border-primary/15 bg-surface-light transition-colors hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-electricblue focus-visible:outline-none active:bg-primary/15";

  return (
    <div className="ml-auto flex shrink-0 items-center gap-1.5 normal-case">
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
            "pointer-events-none absolute top-full mt-1 text-[11px] font-semibold tracking-normal whitespace-nowrap transition-opacity duration-200",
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
          className={cn(buttonClassName, saved && "text-link border-link/30")}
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

export function StoryHeadlineHeader({
  title,
  providers,
  articleCount,
  modifiedAt,
  isDeveloping,
  biasStats,
  verdict,
  isBlindspot,
  showInlineBiasBar,
  extraMeta,
}: {
  title: string;
  providers: StoryProviderSummary[];
  articleCount: number;
  modifiedAt: string;
  isDeveloping: boolean;
  biasStats: BiasDistributionStats;
  verdict: string | null;
  isBlindspot: boolean;
  /** Render the slim bias spectrum bar directly beneath meta (e.g. on mobile or single-column top). */
  showInlineBiasBar: "always" | "mobile-only" | "never";
  extraMeta?: string | null;
}) {
  const shown = providers.slice(0, 5);
  const hidden = providers.length - shown.length;

  return (
    <header className="mb-4 md:mb-5">
      <h1 className="text-primary text-[1.6rem] leading-[1.15] font-bold tracking-[-0.025em] text-balance first-letter:uppercase sm:text-[1.95rem] lg:text-[2.35rem] lg:leading-[1.1]">
        {title}
      </h1>

      <div className="text-primary/70 mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <div className="flex items-center">
          {shown.map((provider) => (
            <Link
              key={provider.key}
              to={href("/medij/:providerKey", { providerKey: provider.key })}
              prefetch="intent"
              title={provider.name}
              className="-ml-1.5 first:ml-0"
            >
              <ProviderImage
                provider={provider}
                className="border-surface bg-surface-light size-6 rounded-full border-2 object-contain"
              />
            </Link>
          ))}
          {hidden > 0 && (
            <span className="border-surface bg-primary text-primary-text -ml-1.5 flex h-6 min-w-6 items-center justify-center rounded-full border-2 px-1 text-[11px] font-bold tabular-nums">
              +{hidden}
            </span>
          )}
        </div>

        <span className="tabular-nums">
          <strong className="text-primary font-semibold">{articleCount}</strong>{" "}
          {slPlural(articleCount, "članek", "članka", "članki", "člankov")} iz{" "}
          <strong className="text-primary font-semibold">
            {providers.length}
          </strong>{" "}
          {slPlural(providers.length, "vira", "virov", "virov", "virov")}
        </span>

        {extraMeta && (
          <span className="text-primary/70 hidden sm:inline">
            · {extraMeta}
          </span>
        )}

        <span className="flex items-center gap-1.5">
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

        {isBlindspot && (
          <span className="bg-primary/8 text-primary rounded-full px-2.5 py-0.5 text-xs font-semibold">
            {biasStats.leftPercent >= 65
              ? "Spregledano na desni"
              : "Spregledano na levi"}
          </span>
        )}
      </div>

      {showInlineBiasBar !== "never" && biasStats.totalCount > 0 && (
        <div
          className={cn(
            "border-primary/10 mt-3.5 border-t pt-3",
            showInlineBiasBar === "mobile-only" && "lg:hidden",
          )}
        >
          <InlineSpectrumBar biasStats={biasStats} verdict={verdict} />
        </div>
      )}
    </header>
  );
}

/** Slim, zero-card bias distribution bar + concise verdict (replaces bulky mobile BiasStrip). */
export function InlineSpectrumBar({
  biasStats,
  verdict,
}: {
  biasStats: BiasDistributionStats;
  verdict: string | null;
}) {
  const { leftPercent, centerPercent, rightPercent, totalCount } = biasStats;
  if (totalCount === 0) return null;

  const segments = [
    {
      key: "left" as const,
      label: "Leva",
      percent: leftPercent,
      barClass: "bg-[#FA2D36]",
      dotClass: "bg-[#FA2D36]",
    },
    {
      key: "center" as const,
      label: "Center",
      percent: centerPercent,
      barClass: "bg-primary/25 dark:bg-primary/45",
      dotClass: "bg-primary/35 dark:bg-primary/55",
    },
    {
      key: "right" as const,
      label: "Desna",
      percent: rightPercent,
      barClass: "bg-[#2D7EFF]",
      dotClass: "bg-[#2D7EFF]",
    },
  ];

  return (
    <div aria-label="Distribucija pristranskosti">
      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 font-semibold tabular-nums">
          {segments.map((seg) => (
            <span key={seg.key} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className={cn("size-2 rounded-full", seg.dotClass)}
              />
              <span className="text-primary/70 font-medium">{seg.label}</span>
              <span className="text-primary">{seg.percent}%</span>
            </span>
          ))}
        </div>
        <BiasInfoTooltip iconClassName="size-3.5 text-primary/70" />
      </div>

      <div className="bg-primary/8 flex h-2 overflow-hidden rounded-full">
        {segments.map(
          (seg) =>
            seg.percent > 0 && (
              <div
                key={seg.key}
                className={cn(seg.barClass, "h-full transition-[width] duration-300")}
                style={{ width: `${seg.percent}%` }}
              />
            ),
        )}
      </div>

      {verdict && (
        <p className="text-primary/70 mt-1.5 text-xs leading-relaxed text-pretty">
          {verdict}
        </p>
      )}
    </div>
  );
}

/** Mini proportional bias bar for a sub-topic or development wave. */
export function MiniBiasBar({
  biasCounts,
  className,
}: {
  biasCounts: Record<BiasSide, number>;
  className?: string;
}) {
  const total = biasCounts.left + biasCounts.center + biasCounts.right;
  if (total === 0) return null;
  const left = (biasCounts.left / total) * 100;
  const center = (biasCounts.center / total) * 100;
  const right = (biasCounts.right / total) * 100;

  return (
    <div
      className={cn(
        "bg-primary/10 flex h-1.5 w-20 shrink-0 overflow-hidden rounded-full",
        className,
      )}
      title={`Leva ${Math.round(left)}% · Center ${Math.round(center)}% · Desna ${Math.round(right)}%`}
      aria-label={`Razmerje virov: leva ${Math.round(left)} %, center ${Math.round(center)} %, desna ${Math.round(right)} %`}
    >
      {left > 0 && <span className="bg-[#FA2D36]" style={{ width: `${left}%` }} />}
      {center > 0 && (
        <span
          className="bg-primary/30 dark:bg-primary/50"
          style={{ width: `${center}%` }}
        />
      )}
      {right > 0 && (
        <span className="bg-[#2D7EFF]" style={{ width: `${right}%` }} />
      )}
    </div>
  );
}

/**
 * Primary-column editorial summary lead placed directly below the headline/hero
 * in all 3 variants. Replaces the cramped right-sidebar KeyPoints box.
 */
export function SummaryLead({
  bullets,
  fallbackArticle,
  articlesById,
  onSourceClick,
  storyId,
  storyTitle,
  canonicalUrl,
  categoryKey,
  className,
}: {
  bullets: StoryBullet[];
  fallbackArticle: StoryArticle | null;
  articlesById: Map<number, StoryArticle>;
  onSourceClick: (articleId: number) => void;
  storyId: number;
  storyTitle: string;
  canonicalUrl: string;
  categoryKey: string | null;
  className?: string;
}) {
  if (bullets.length === 0 && !fallbackArticle) return null;

  return (
    <section
      aria-labelledby="key-points"
      className={cn(
        "bg-surface-light border-primary/12 rounded-xl border p-4 sm:p-6",
        className,
      )}
    >
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="key-points"
          className="text-primary text-lg font-bold tracking-tight sm:text-xl"
        >
          Na kratko
        </h2>
        {bullets.length > 0 && (
          <span className="text-primary/70 inline-flex items-center gap-1.5 text-xs">
            <Sparkles className="size-3.5 shrink-0" aria-hidden />
            Samodejni povzetek poročanja
          </span>
        )}
      </div>

      {bullets.length > 0 ? (
        <ul className="max-w-[68ch] space-y-3.5">
          {bullets.map((bullet, index) => {
            const cited = bullet.articleIds.flatMap((id) => {
              const article = articlesById.get(id);
              return article ? [article] : [];
            });
            return (
              <li key={index} className="flex gap-3">
                <span
                  aria-hidden
                  className="bg-electricblue mt-[0.58rem] size-1.5 shrink-0 rounded-full"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-primary text-[0.98rem] leading-[1.52] text-pretty sm:text-[1.03rem]">
                    {bullet.text}
                  </p>
                  {cited.length > 0 && (
                    <BulletSources articles={cited} onClick={onSourceClick} />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : fallbackArticle ? (
        <div className="max-w-[68ch]">
          <p className="text-primary text-[0.98rem] leading-[1.55] text-pretty sm:text-[1.03rem]">
            {fallbackArticle.summary}
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <a
              href={`#article-${fallbackArticle.id}`}
              onClick={() => onSourceClick(fallbackArticle.id)}
              className="border-primary/12 bg-primary/[0.04] hover:border-electricblue/50 hover:bg-electricblue/10 text-primary/75 inline-flex items-center gap-1 rounded-full border py-0.5 pr-2.5 pl-1 text-xs font-semibold transition-colors"
            >
              <ProviderImage
                provider={fallbackArticle.newsProvider}
                className="size-4 rounded-full object-contain"
              />
              {fallbackArticle.newsProvider.name}
            </a>
          </div>
        </div>
      ) : null}

      <CompactShareFooter
        storyId={storyId}
        storyTitle={storyTitle}
        canonicalUrl={canonicalUrl}
        categoryKey={categoryKey}
        hasBullets={bullets.length > 0}
      />
    </section>
  );
}

function BulletSources({
  articles,
  onClick,
}: {
  articles: StoryArticle[];
  onClick: (articleId: number) => void;
}) {
  const shown = articles.slice(0, 4);
  const hidden = articles.length - shown.length;

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
      {shown.map((article) => (
        <Tooltip key={article.id}>
          <TooltipTrigger asChild>
            <a
              href={`#article-${article.id}`}
              onClick={() => onClick(article.id)}
              className="border-primary/12 bg-primary/[0.04] hover:border-electricblue/50 hover:bg-electricblue/10 text-primary/75 inline-flex items-center gap-1 rounded-full border py-0.5 pr-2 pl-0.5 text-[11px] font-semibold transition-colors"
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
        <span className="text-primary/70 text-[11px] font-semibold tabular-nums">
          +{hidden}
        </span>
      )}
    </div>
  );
}

function CompactShareFooter({
  storyId,
  storyTitle,
  canonicalUrl,
  categoryKey,
  hasBullets,
}: {
  storyId: number;
  storyTitle: string;
  canonicalUrl: string;
  categoryKey: string | null;
  hasBullets: boolean;
}) {
  const encodedUrl = encodeURIComponent(canonicalUrl);
  const encodedTitle = encodeURIComponent(storyTitle);
  const pillClass =
    "text-primary/70 hover:text-primary border-primary/12 bg-surface hover:bg-primary/[0.06] inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors";

  return (
    <div className="border-primary/10 mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
      <p className="text-primary/70 text-xs">
        {hasBullets
          ? "Povzetek se posodablja sproti, ko prispejo novi članki."
          : "Povzetek vodilnega članka v zgodbi."}
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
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
    </div>
  );
}

/**
 * Editorial article row — cleaner and more scannable than the old stacked cards,
 * supporting an optional wire-copy duplicate disclosure drawer inline.
 */
export function EditorialArticleRow({
  article,
  mentionCount,
  storyCategory,
  isFirstToReport = false,
  syndicatedDuplicates = [],
  wireLabel,
  articlesById,
  highlighted = false,
  includeAnchorId = true,
  compact = false,
  revealedArticleId = null,
}: {
  article: StoryArticle;
  mentionCount: number;
  storyCategory: string | null;
  isFirstToReport?: boolean;
  syndicatedDuplicates?: StoryArticle[];
  wireLabel?: string;
  articlesById?: Map<number, StoryArticle>;
  highlighted?: boolean;
  includeAnchorId?: boolean;
  compact?: boolean;
  revealedArticleId?: number | null;
}) {
  const duplicateIsRevealed =
    revealedArticleId !== null &&
    syndicatedDuplicates.some((d) => d.id === revealedArticleId);
  const [dupesOpen, setDupesOpen] = useState(false);
  const showDupes = dupesOpen || duplicateIsRevealed;

  const publishedAt = new Date(article.publishedAt);
  const image = !compact
    ? article.imageUrls?.find((url) => !url.toLowerCase().endsWith(".mp4"))
    : undefined;

  return (
    <div
      className={cn(
        "rounded-lg transition-colors",
        highlighted && "ring-electricblue/70 bg-electricblue/[0.04] ring-2",
      )}
    >
      <PublisherArticleLink
        id={includeAnchorId ? `article-${article.id}` : undefined}
        href={article.url}
        articleId={article.id}
        outletKey={article.newsProviderKey}
        source="story"
        storyCategory={storyCategory}
        className={cn(
          "group flex scroll-mt-28 gap-3.5 rounded-lg py-3 transition-colors sm:gap-4",
          compact ? "px-2 hover:bg-primary/[0.03]" : "px-2.5 sm:px-3 hover:bg-primary/[0.03]",
          "target:ring-electricblue/70 target:bg-electricblue/[0.04] target:ring-2",
        )}
      >
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <ProviderImage
              provider={article.newsProvider}
              className="border-primary/10 size-4.5 rounded-full border object-contain"
            />
            <span className="text-primary font-bold">
              {article.newsProvider.name}
            </span>
            <span
              className={cn(
                "rounded-sm px-1.5 py-px text-[11px] font-bold uppercase",
                biasKeyToColor(article.newsProvider.biasRating ?? ""),
              )}
            >
              {biasKeyToLabel(article.newsProvider.biasRating ?? "")}
            </span>
            <time
              dateTime={article.publishedAt}
              className="text-primary/70 tabular-nums"
            >
              {formatSlovenianShortDate(publishedAt)},{" "}
              {formatSlovenianTime(publishedAt)}
            </time>
            {isFirstToReport && (
              <span className="bg-electricblue/12 rounded-full px-2 py-px text-[11px] font-semibold text-[#005ea8] dark:bg-electricblue/20 dark:text-[#93c9ff]">
                Prvi poročal
              </span>
            )}
            {article.isPaywalled && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="text-primary/70" aria-label="Plačljiv članek">
                    <DollarSign className="size-3.5" />
                  </span>
                </TooltipTrigger>
                <TooltipContent>Članek je plačljiv</TooltipContent>
              </Tooltip>
            )}
            {mentionCount > 0 && (
              <span className="text-primary/70 inline-flex items-center gap-1 tabular-nums">
                <MessageCircle className="size-3.5" aria-hidden />
                {mentionCount}
              </span>
            )}
          </div>

          <h4
            className={cn(
              "text-primary group-hover:text-link line-clamp-2 leading-snug font-semibold text-pretty transition-colors first-letter:uppercase",
              compact ? "text-[0.95rem]" : "text-base sm:text-[1.03rem]",
            )}
          >
            {article.title}
            <ArrowUpRight
              className="ml-1 inline size-3.5 opacity-0 transition-opacity group-hover:opacity-65"
              aria-hidden
            />
          </h4>

          {!compact && article.summary && (
            <p className="text-primary/70 mt-1 line-clamp-2 max-w-[66ch] text-sm leading-relaxed text-pretty">
              {article.summary}
            </p>
          )}
        </div>

        {image && (
          <img
            src={image}
            alt=""
            loading="lazy"
            className="bg-primary/5 aspect-square w-16 shrink-0 self-start rounded-md object-cover sm:aspect-[4/3] sm:w-24 sm:rounded-lg"
          />
        )}
      </PublisherArticleLink>

      {syndicatedDuplicates.length > 0 && (
        <div className="px-2.5 pb-2.5 sm:px-3">
          <button
            type="button"
            aria-expanded={showDupes}
            onClick={() => setDupesOpen((v) => !v)}
            className="text-primary/70 hover:text-primary border-primary/12 bg-primary/[0.03] hover:bg-primary/[0.06] inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors"
          >
            <Layers className="size-3.5 shrink-0" aria-hidden />
            <span>
              {wireLabel === "STA" ? "Podobno poročanje (STA)" : "Podobno poročanje"}:{" "}
              <strong className="text-primary font-semibold tabular-nums">
                +{syndicatedDuplicates.length}
              </strong>{" "}
              {slPlural(
                syndicatedDuplicates.length,
                "medij",
                "medija",
                "mediji",
                "medijev",
              )}
            </span>
            <ChevronDown
              className={cn(
                "size-3.5 transition-transform duration-150",
                showDupes && "rotate-180",
              )}
              aria-hidden
            />
          </button>

          <ul
            className={cn(
              "border-primary/10 mt-2 ml-2 space-y-1 border-l pl-3",
              !showDupes && "hidden",
            )}
          >
            {syndicatedDuplicates.map((dupe) => {
              const resolved = articlesById?.get(dupe.id) ?? dupe;
              const dupeDate = new Date(resolved.publishedAt);
              return (
                <li key={resolved.id}>
                  <PublisherArticleLink
                    id={`article-${resolved.id}`}
                    href={resolved.url}
                    articleId={resolved.id}
                    outletKey={resolved.newsProviderKey}
                    source="story"
                    storyCategory={storyCategory}
                    className={cn(
                      "group flex scroll-mt-28 items-baseline gap-2 rounded-md px-2 py-1.5 text-xs transition-colors hover:bg-primary/[0.04]",
                      "target:ring-electricblue/70 target:bg-electricblue/[0.05] target:ring-2",
                      revealedArticleId === resolved.id &&
                        "ring-electricblue/70 bg-electricblue/[0.05] ring-2",
                    )}
                  >
                    <ProviderImage
                      provider={resolved.newsProvider}
                      className="size-3.5 shrink-0 self-center rounded-full object-contain"
                    />
                    <span className="text-primary shrink-0 font-semibold">
                      {resolved.newsProvider.name}
                    </span>
                    <span className="text-primary/75 group-hover:text-link min-w-0 flex-1 truncate first-letter:uppercase">
                      {resolved.title}
                    </span>
                    <time
                      dateTime={resolved.publishedAt}
                      className="text-primary/70 shrink-0 tabular-nums"
                    >
                      {formatSlovenianTime(dupeDate)}
                    </time>
                  </PublisherArticleLink>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Build fast lookup maps for syndicated wire-copy groups. */
export function indexSyndicatedGroups(
  groups: readonly SyndicatedGroup[],
  articlesById: Map<number, StoryArticle>,
) {
  const duplicatesByPrimary = new Map<
    number,
    { wireLabel: string; duplicates: StoryArticle[] }
  >();
  const duplicateToPrimary = new Map<number, number>();

  for (const group of groups) {
    const dupes = group.duplicateArticleIds.flatMap((id) => {
      const a = articlesById.get(id);
      return a ? [a] : [];
    });
    if (dupes.length === 0) continue;
    duplicatesByPrimary.set(group.primaryArticleId, {
      wireLabel: group.wireLabel,
      duplicates: dupes,
    });
    for (const d of dupes) {
      duplicateToPrimary.set(d.id, group.primaryArticleId);
    }
  }

  return { duplicatesByPrimary, duplicateToPrimary };
}

const MAX_CAROUSEL_ITEMS = 8;

export function HeroImageCarousel({
  articles,
  onCaptionClick,
  title,
}: {
  articles: StoryArticle[];
  onCaptionClick: (articleId: number) => void;
  title: string;
}) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: true }, [
    Autoplay({ delay: 4500, stopOnInteraction: false, stopOnMouseEnter: true }),
  ]);

  useEffect(() => {
    if (!emblaApi) return undefined;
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
        <CarouselDots
          count={carouselItems.length}
          currentIndex={currentIndex}
          onSelect={selectSlide}
          className="absolute top-3 right-3 rounded-full bg-black/40 px-2 py-1.5 backdrop-blur-sm sm:hidden"
        />
      )}
      <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-3 pt-16 md:p-4 md:pt-20">
        <a
          key={current.id}
          href={`#article-${current.id}`}
          onClick={() => onCaptionClick(current.id)}
          className="pointer-events-auto flex min-w-0 items-center gap-2 text-sm font-semibold text-white drop-shadow-xs transition-opacity hover:opacity-90"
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
            className="pointer-events-auto mb-2 hidden sm:flex"
          />
        )}
      </figcaption>
    </figure>
  );
}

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
        "absolute top-1/2 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white shadow-[0_2px_8px_rgb(0_0_0/0.25)] ring-1 ring-white/15 backdrop-blur-sm pointer-fine:flex",
        "opacity-0 transition-[opacity,translate,background-color] duration-200 ease-out",
        "group-hover/carousel:translate-x-0 group-hover/carousel:opacity-100 hover:bg-black/70 focus-visible:translate-x-0 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none active:scale-95",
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
            index === currentIndex ? "w-4" : "w-1.5 opacity-55",
          )}
        />
      ))}
    </div>
  );
}

const MENTIONS_PREVIEW = 4;

export function SocialMentionsSection({
  mentions,
  articlesById,
  compact = false,
}: {
  mentions: StoryMention[];
  articlesById: Map<number, StoryArticle>;
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const now = new Date(useClientNow());
  if (mentions.length === 0) return null;

  const limit = compact ? 3 : MENTIONS_PREVIEW;

  return (
    <section aria-labelledby="social-mentions" className="min-w-0">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2
          id="social-mentions"
          className={cn(
            "text-primary font-bold tracking-tight",
            compact ? "text-base" : "text-lg md:text-xl",
          )}
        >
          Odzivi na družbenih omrežjih
        </h2>
        <span className="text-primary/70 text-xs tabular-nums">
          {mentions.length}{" "}
          {slPlural(mentions.length, "objava", "objavi", "objave", "objav")}
        </span>
      </div>

      <ul
        className={cn(
          compact
            ? "space-y-2.5"
            : "-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0",
        )}
      >
        {mentions.map((mention, index) => {
          const article = articlesById.get(mention.articleIds[0]);
          return (
            <li
              key={mention.id}
              className={cn(
                !compact && "w-[82%] shrink-0 snap-start sm:w-auto",
                !expanded &&
                  index >= limit &&
                  (compact ? "hidden" : "sm:hidden"),
              )}
            >
              <a
                href={mention.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group bg-surface-light border-primary/10 hover:border-primary/25 flex h-full gap-3 rounded-xl border p-3 transition-colors"
              >
                {mention.platform === "reddit" ? (
                  <Icon href={redditIcon} className="size-6 shrink-0" />
                ) : (
                  <MessageCircle className="size-6 shrink-0" />
                )}
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="text-primary group-hover:text-link line-clamp-2 text-sm leading-snug font-semibold transition-colors">
                    {mention.title ?? article?.title ?? mention.url}
                  </p>
                  <p className="text-primary/70 mt-1 truncate text-xs">
                    {[
                      mention.community && `r/${mention.community}`,
                      mention.postedAt &&
                        timeDiffInSlovenian(new Date(mention.postedAt), now),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
              </a>
            </li>
          );
        })}
      </ul>

      {mentions.length > limit && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className={cn(
            "text-link mt-2.5 text-xs font-semibold hover:underline",
            !compact && "hidden sm:block",
          )}
        >
          {expanded ? "Pokaži manj" : `Pokaži vse (${mentions.length})`}
        </button>
      )}
    </section>
  );
}

export function RelatedStoriesSection({
  stories,
  storyId,
  category,
  positionOffset = 0,
}: {
  stories: RelatedStory[];
  storyId: number;
  category: StoryPageData["primaryCategory"];
  positionOffset?: number;
}) {
  if (stories.length === 0) return null;
  const utrinkiStart = stories.find((s) => s.storyId !== null)?.storyId;

  return (
    <section aria-labelledby="related-stories" className="mt-14">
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
          stories.length !== 2 && "lg:grid-cols-3",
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
                  position: positionOffset + index,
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

/** Floating fixed bottom-centre segmented switcher for A / B / C layout variants. */
export function LayoutSwitcher({
  value,
  onChange,
}: {
  value: LayoutVariant;
  onChange: (next: LayoutVariant) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Postavitev zgodbe"
      className={cn(
        "fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-40 -translate-x-1/2",
        "bg-surface-light/95 dark:bg-header/95 border-primary/15 flex max-w-[calc(100vw-1rem)] items-center gap-0.5 rounded-full border p-1 shadow-[0_8px_28px_rgb(0_0_0/0.16)] backdrop-blur-md dark:shadow-[0_10px_32px_rgb(0_0_0/0.45)]",
      )}
    >
      {LAYOUT_OPTIONS.map((option) => {
        const active = value === option.key;
        return (
          <button
            key={option.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.key)}
            className={cn(
              "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-electricblue focus-visible:outline-none sm:px-3.5 sm:text-[13px]",
              active
                ? "bg-primary text-primary-text"
                : "text-primary/70 hover:text-primary hover:bg-primary/[0.06]",
            )}
          >
            <span
              className={cn(
                "text-[11px] font-bold tabular-nums",
                active ? "opacity-80" : "opacity-55",
              )}
            >
              {option.code}
            </span>
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
