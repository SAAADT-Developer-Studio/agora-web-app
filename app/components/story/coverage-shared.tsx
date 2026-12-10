import { ArrowUpRight, ChevronDown, DollarSign, MessageCircle } from "lucide-react";
import { useLayoutEffect, useState, type ReactNode } from "react";
import { ProviderImage } from "~/components/provider-image";
import { PublisherArticleLink } from "~/components/publisher-article-link";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "~/components/ui/tooltip";
import type { StoryArticle } from "~/components/story-page";
import { formatSlovenianShortDate, formatSlovenianTime, isSameLjubljanaDay } from "~/lib/date";
import { cn } from "~/lib/utils";
import { biasKeyToColor } from "~/utils/biasKeyToColor";
import { biasKeyToLabel } from "~/utils/biasKeyToLabel";
import { biasSide, type BiasSide } from "~/utils/biasSide";
import { resolvePlural } from "~/utils/resolvePlural";

/** What every coverage layout gets from the page. */
export type CoverageProps = {
  articles: StoryArticle[];
  storyCategory: string | null;
  mentionCounts: Map<number, number>;
  /** Bumped when a `#article-` link is followed: every collapsed group opens. */
  revealToken: number;
  /** Reports a reader opening a collapsed group. */
  onExpand: (group: string) => void;
};

/**
 * Open state of a collapsed group that also opens whenever the page asks to
 * reveal everything. Layout effect: the group must be open before the
 * browser scrolls to an anchor inside it.
 */
export function useDisclosure(revealToken: number) {
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    if (revealToken > 0) setOpen(true);
  }, [revealToken]);
  return [open, setOpen] as const;
}

export function articleImage(article: StoryArticle) {
  return article.imageUrls?.find((url) => !url.toLowerCase().endsWith(".mp4"));
}

export function articlesNoun(count: number) {
  return resolvePlural({
    count,
    singular: "članek",
    dual: "članka",
    plural: "člankov",
  });
}

export function outletsNoun(count: number) {
  return resolvePlural({
    count,
    singular: "medij",
    dual: "medija",
    plural: "medijev",
  });
}

/** "21. nov." or "21. nov., 14:05" when the time matters. */
export function shortWhen(iso: string, withTime = false) {
  const date = new Date(iso);
  const day = formatSlovenianShortDate(date);
  return withTime ? `${day}, ${formatSlovenianTime(date)}` : day;
}

export function spanLabel(startIso: string, endIso: string) {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (isSameLjubljanaDay(start, end)) return formatSlovenianShortDate(end);
  return `${formatSlovenianShortDate(start)} – ${formatSlovenianShortDate(end)}`;
}

export function sideCounts(articles: StoryArticle[]) {
  const counts: Record<BiasSide, number> = { left: 0, center: 0, right: 0 };
  for (const article of articles) {
    const side = biasSide(article.newsProvider.biasRating);
    if (side) counts[side] += 1;
  }
  return counts;
}

/** Three-colour bar with the left / center / right article counts. */
export function SideSplit({
  articles,
  className,
}: {
  articles: StoryArticle[];
  className?: string;
}) {
  const counts = sideCounts(articles);
  const total = counts.left + counts.center + counts.right;
  if (total === 0) return null;
  const label = `Leva ${counts.left}, center ${counts.center}, desna ${counts.right}`;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        "bg-primary/10 ring-primary/15 inline-flex h-1.5 w-14 shrink-0 overflow-hidden rounded-full ring-1",
        className,
      )}
    >
      {(["left", "center", "right"] as const).map((side) =>
        counts[side] > 0 ? (
          <span
            key={side}
            className={cn(biasKeyToColor(side), "h-full border-0")}
            style={{ width: `${(counts[side] / total) * 100}%` }}
          />
        ) : null,
      )}
    </span>
  );
}

/** Small round mark in the outlet's bias colour. */
export function BiasDot({
  rating,
  className,
}: {
  rating: string | null;
  className?: string;
}) {
  if (!rating) return null;
  return (
    <span
      aria-hidden
      className={cn(
        "ring-primary/15 inline-block size-2 shrink-0 rounded-full ring-1",
        biasKeyToColor(rating),
        className,
      )}
    />
  );
}

/**
 * One article as a single scannable line: outlet, time, headline. The
 * workhorse of every long list; `anchor` puts the `#article-` target on it.
 */
export function ArticleRow({
  article,
  storyCategory,
  anchor = true,
  showDate = false,
  mentionCount = 0,
  trailing,
  compactOutlet = false,
  className,
}: {
  article: StoryArticle;
  storyCategory: string | null;
  anchor?: boolean;
  showDate?: boolean;
  mentionCount?: number;
  /** Rows already grouped under their outlet drop its logo and name. */
  compactOutlet?: boolean;
  trailing?: ReactNode;
  className?: string;
}) {
  return (
    <PublisherArticleLink
      id={anchor ? `article-${article.id}` : undefined}
      href={article.url}
      articleId={article.id}
      outletKey={article.newsProviderKey}
      source="story"
      storyCategory={storyCategory}
      className={cn(
        "group -mx-2 flex scroll-mt-24 gap-3 rounded-lg px-2 py-2.5 transition-colors xl:scroll-mt-36",
        "hover:bg-primary/[0.04] target:bg-electricblue/10 target:ring-electricblue/50 target:ring-2",
        className,
      )}
    >
      {!compactOutlet && (
        <ProviderImage
          provider={article.newsProvider}
          className="border-primary/10 mt-0.5 size-6 shrink-0 rounded-full border object-contain"
        />
      )}
      <span className="min-w-0 flex-1">
        <span className="text-primary/70 flex flex-wrap items-center gap-x-1.5 text-xs">
          {!compactOutlet && (
            <>
              <span className="text-primary font-semibold">
                {article.newsProvider.name}
              </span>
              <BiasDot rating={article.newsProvider.biasRating} />
            </>
          )}
          <time dateTime={article.publishedAt} className="tabular-nums">
            {showDate
              ? shortWhen(article.publishedAt, true)
              : formatSlovenianTime(new Date(article.publishedAt))}
          </time>
          {article.isPaywalled && (
            <DollarSign aria-label="Plačljiv članek" className="size-3" />
          )}
          {mentionCount > 0 && (
            <span className="flex items-center gap-0.5">
              <MessageCircle aria-label="Objave na omrežjih" className="size-3" />
              {mentionCount}
            </span>
          )}
          {trailing}
        </span>
        <span className="text-primary group-hover:text-link mt-0.5 block text-[0.95rem] leading-snug font-medium text-pretty transition-colors first-letter:uppercase">
          {article.title}
        </span>
      </span>
    </PublisherArticleLink>
  );
}

/** The full article card: outlet, rating, headline, lede and photo. */
export function StoryArticleCard({
  article,
  mentionCount = 0,
  storyCategory,
  anchor = true,
  label,
  compact = false,
}: {
  article: StoryArticle;
  mentionCount?: number;
  storyCategory: string | null;
  anchor?: boolean;
  /** Why this card is shown (a pick reason); sits in the meta line. */
  label?: ReactNode;
  compact?: boolean;
}) {
  const publishedAt = new Date(article.publishedAt);
  const image = articleImage(article);

  return (
    <PublisherArticleLink
      id={anchor ? `article-${article.id}` : undefined}
      href={article.url}
      articleId={article.id}
      outletKey={article.newsProviderKey}
      source="story"
      storyCategory={storyCategory}
      className={cn(
        "group bg-surface-light border-primary/10 flex h-full scroll-mt-24 gap-3 rounded-xl border p-3.5 shadow-xs transition-all duration-200 sm:gap-4 xl:scroll-mt-36",
        !compact && "md:p-5",
        "hover:border-primary/25 hover:shadow-vidik",
        "target:ring-electricblue/60 target:ring-2",
      )}
    >
      <div className="min-w-0 flex-1">
        {label && (
          <p className="text-primary mb-2 text-xs font-semibold">{label}</p>
        )}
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
            className="text-primary/70 tabular-nums"
          >
            {formatSlovenianShortDate(publishedAt)},{" "}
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
            <span className="text-primary/70 flex items-center gap-1">
              <MessageCircle className="size-3.5" />
              {mentionCount}
            </span>
          )}
        </div>

        <h4
          className={cn(
            "text-primary group-hover:text-link line-clamp-3 leading-snug font-semibold text-pretty transition-colors first-letter:uppercase",
            compact ? "text-base" : "text-base md:text-lg",
          )}
        >
          {article.title}
          <ArrowUpRight className="ml-1 inline size-4 opacity-0 transition-opacity group-hover:opacity-60" />
        </h4>

        {article.summary && (
          <p
            className={cn(
              "text-primary/70 mt-1.5 text-sm leading-relaxed text-pretty",
              compact ? "line-clamp-2" : "line-clamp-3",
            )}
          >
            {article.summary}
          </p>
        )}
      </div>

      {image && (
        <img
          src={image}
          alt=""
          loading="lazy"
          className={cn(
            "bg-primary/5 aspect-square w-16 shrink-0 self-start rounded-md object-cover",
            !compact && "sm:aspect-[4/3] sm:w-28 sm:rounded-lg md:w-36",
          )}
        />
      )}
    </PublisherArticleLink>
  );
}

/**
 * The button that opens a collapsed group. Collapsed content stays in the
 * server HTML (crawlers, anchors); only CSS hides it.
 */
export function ExpandButton({
  open,
  onClick,
  children,
  className,
  controls,
}: {
  open: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
  controls?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-controls={controls}
      className={cn(
        "text-link inline-flex items-center gap-1 rounded-md py-1 text-sm font-semibold hover:underline focus-visible:ring-electricblue/60 focus-visible:ring-2 focus-visible:outline-none",
        className,
      )}
    >
      {children}
      <ChevronDown
        aria-hidden
        className={cn("size-4 transition-transform", open && "rotate-180")}
      />
    </button>
  );
}
