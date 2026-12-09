import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, DollarSign } from "lucide-react";
import { ProviderImage } from "~/components/provider-image";
import { PublisherArticleLink } from "~/components/publisher-article-link";
import {
  formatSlovenianShortDate,
  formatSlovenianTime,
  formatSlovenianWeekdayDate,
} from "~/lib/date";
import { cn } from "~/lib/utils";
import { biasSide } from "~/utils/biasSide";
import { groupByDay } from "~/utils/groupByDay";
import { formatArticleCount, orderByOutletDiversity } from "./helpers";
import {
  BiasDot,
  CoverageCapNotice,
  QuietBiasFilter,
  type CoverageVariantProps,
  type SideFilter,
} from "./shared";

const INITIAL_PER_DAY = 5;

/**
 * Version C — Po dnevih (Calm Day Tabs + Spacious Editorial Stream)
 *
 * Shows one day of the story at a time via clean underline tabs, prioritizing
 * one article per outlet first and capping the initial day view to 5 roomy
 * editorial rows so even a 60-article story reads like a calm newspaper page.
 */
export function VariantArcWire({
  articles,
  totalArticleCount,
  storyCategory,
  revealRequest,
  onExpand,
}: CoverageVariantProps) {
  const [side, setSide] = useState<SideFilter>("all");

  const filteredArticles = useMemo(
    () =>
      side === "all"
        ? articles
        : articles.filter((a) => biasSide(a.newsProvider.biasRating) === side),
    [articles, side],
  );

  const dayGroups = useMemo(
    () => groupByDay(filteredArticles),
    [filteredArticles],
  );

  const [selectedDayKey, setSelectedDayKey] = useState<string>(
    () => dayGroups[0]?.dayKey ?? "",
  );
  const [expandedDays, setExpandedDays] = useState<Set<string>>(
    () => new Set(),
  );

  const sideCounts = useMemo(() => {
    const counts = new Map<SideFilter, number>([["all", articles.length]]);
    for (const article of articles) {
      const s = biasSide(article.newsProvider.biasRating);
      if (s) counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    return counts;
  }, [articles]);

  // Keep selectedDayKey valid when filter or story changes.
  useEffect(() => {
    if (dayGroups.length === 0) return;
    if (!dayGroups.some((g) => g.dayKey === selectedDayKey)) {
      setSelectedDayKey(dayGroups[0].dayKey);
    }
  }, [dayGroups, selectedDayKey]);

  // Switch to the target day and expand it when jumping to #article-<id>.
  useEffect(() => {
    if (revealRequest.seq === 0) return;
    setSide("all");
    const allDays = groupByDay(articles);
    if (revealRequest.articleId == null) {
      setExpandedDays(new Set(allDays.map((g) => g.dayKey)));
      return;
    }
    const targetDay = allDays.find((g) =>
      g.items.some((a) => a.id === revealRequest.articleId),
    );
    if (targetDay) {
      setSelectedDayKey(targetDay.dayKey);
      setExpandedDays((prev) => {
        const next = new Set(prev);
        next.add(targetDay.dayKey);
        return next;
      });
    }
  }, [revealRequest, articles]);

  const activeDay =
    dayGroups.find((g) => g.dayKey === selectedDayKey) ?? dayGroups[0];

  const orderedItems = useMemo(
    () => (activeDay ? orderByOutletDiversity(activeDay.items) : []),
    [activeDay],
  );

  const isDayExpanded = activeDay ? expandedDays.has(activeDay.dayKey) : false;
  const visibleItems = isDayExpanded
    ? orderedItems
    : orderedItems.slice(0, INITIAL_PER_DAY);
  const hiddenCount = orderedItems.length - visibleItems.length;

  return (
    <section aria-labelledby="coverage" className="min-w-0">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2
            id="coverage"
            className="text-primary text-xl font-bold tracking-tight md:text-2xl"
          >
            Potek poročanja
          </h2>
          <p className="text-primary/60 mt-1.5 text-sm">
            {dayGroups.length === 1
              ? formatSlovenianWeekdayDate(dayGroups[0].date)
              : `${dayGroups.length} dni poročanja · izberi dan`}
          </p>
        </div>

        <QuietBiasFilter
          value={side}
          onChange={setSide}
          counts={sideCounts}
        />
      </header>

      {/* Clean underline day tabs */}
      {dayGroups.length > 1 && (
        <div
          role="tablist"
          aria-label="Izberi dan poročanja"
          className="border-primary/10 -mx-1 mb-2 flex gap-5 overflow-x-auto border-b px-1"
        >
          {dayGroups.map((group) => {
            const active = group.dayKey === activeDay?.dayKey;
            return (
              <button
                key={group.dayKey}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedDayKey(group.dayKey)}
                className={cn(
                  "-mb-px flex shrink-0 items-baseline gap-2 border-b-2 pb-3 text-sm font-semibold whitespace-nowrap transition-colors",
                  active
                    ? "border-primary text-primary"
                    : "text-primary/50 hover:text-primary border-transparent",
                )}
              >
                <span className="first-letter:uppercase">
                  {formatSlovenianShortDate(group.date)}
                </span>
                <span className="text-xs font-normal opacity-60 tabular-nums">
                  {group.items.length}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {activeDay ? (
        <div>
          <ol className="divide-primary/10 divide-y">
            {visibleItems.map((article, index) => {
              const published = new Date(article.publishedAt);
              const image =
                index === 0
                  ? article.imageUrls?.find(
                      (url) => !url.toLowerCase().endsWith(".mp4"),
                    )
                  : undefined;

              return (
                <li key={article.id} className="py-5 first:pt-5">
                  <PublisherArticleLink
                    id={`article-${article.id}`}
                    href={article.url}
                    articleId={article.id}
                    outletKey={article.newsProviderKey}
                    source="story"
                    storyCategory={storyCategory}
                    className="group target:ring-electricblue/60 flex scroll-mt-24 gap-5 rounded-lg target:ring-2 xl:scroll-mt-36"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-primary/55 mb-2 flex flex-wrap items-center gap-2 text-xs">
                        <time
                          dateTime={article.publishedAt}
                          className="font-medium tabular-nums"
                        >
                          {formatSlovenianTime(published)}
                        </time>
                        <BiasDot biasRating={article.newsProvider.biasRating} />
                        <ProviderImage
                          provider={article.newsProvider}
                          className="border-primary/10 size-5 rounded-full border object-contain"
                        />
                        <span className="text-primary font-bold">
                          {article.newsProvider.name}
                        </span>
                        {article.isPaywalled && (
                          <DollarSign
                            className="size-3.5"
                            aria-label="Plačljiv članek"
                          />
                        )}
                      </div>

                      <h3 className="text-primary group-hover:text-link text-base leading-snug font-semibold text-pretty transition-colors first-letter:uppercase md:text-lg">
                        {article.title}
                        <ArrowUpRight className="ml-1 inline size-4 opacity-0 transition-opacity group-hover:opacity-60" />
                      </h3>

                      {article.summary && (
                        <p className="text-primary/65 mt-1.5 line-clamp-2 max-w-[65ch] text-sm leading-relaxed text-pretty">
                          {article.summary}
                        </p>
                      )}
                    </div>

                    {image && (
                      <img
                        src={image}
                        alt=""
                        loading="lazy"
                        className="bg-primary/5 hidden aspect-[4/3] w-28 shrink-0 self-start rounded-lg object-cover sm:block md:w-32"
                      />
                    )}
                  </PublisherArticleLink>
                </li>
              );
            })}
          </ol>

          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setExpandedDays((prev) => {
                  const next = new Set(prev);
                  next.add(activeDay.dayKey);
                  return next;
                });
                onExpand?.();
              }}
              className="border-primary/15 text-primary hover:bg-primary/[0.04] mt-3 w-full rounded-xl border py-3 text-sm font-semibold transition-colors"
            >
              Prikaži še {formatArticleCount(hiddenCount)} za{" "}
              {formatSlovenianShortDate(activeDay.date)}
            </button>
          )}
        </div>
      ) : (
        <p className="text-primary/55 py-8 text-center text-sm">
          Za izbrano stran ni člankov.
        </p>
      )}

      <CoverageCapNotice shown={articles.length} total={totalArticleCount} />
    </section>
  );
}
