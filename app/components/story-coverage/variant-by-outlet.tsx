import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, ChevronDown, DollarSign } from "lucide-react";
import { ProviderImage } from "~/components/provider-image";
import { PublisherArticleLink } from "~/components/publisher-article-link";
import {
  formatSlovenianShortDate,
  formatSlovenianSpan,
  formatSlovenianTime,
} from "~/lib/date";
import { cn } from "~/lib/utils";
import { biasKeyToLabel } from "~/utils/biasKeyToLabel";
import {
  formatArticleCount,
  formatOutletCount,
  groupArticlesByOutlet,
} from "./helpers";
import {
  BiasDot,
  CoverageCapNotice,
  QuietBiasFilter,
  type CoverageVariantProps,
  type SideFilter,
} from "./shared";

const INITIAL_OUTLETS = 6;

/**
 * Version B — Po medijih (Spacious Editorial Outlet List)
 *
 * Collapses repeated updates from the same publisher into one clean,
 * borderless editorial entry per outlet. No card boxes, no search bar, no
 * sort dropdown — just breathable headlines and an inline expander when an
 * outlet published multiple pieces.
 */
export function VariantByOutlet({
  articles,
  totalArticleCount,
  storyCategory,
  oldestDate,
  newestDate,
  revealRequest,
  onExpand,
}: CoverageVariantProps) {
  const [side, setSide] = useState<SideFilter>("all");
  const [showAllOutlets, setShowAllOutlets] = useState(false);
  const [expandedOutlets, setExpandedOutlets] = useState<Set<string>>(
    () => new Set(),
  );

  const allGroups = useMemo(() => groupArticlesByOutlet(articles), [articles]);

  const sideCounts = useMemo(() => {
    const counts = new Map<SideFilter, number>([["all", allGroups.length]]);
    for (const group of allGroups) {
      if (group.side) {
        counts.set(group.side, (counts.get(group.side) ?? 0) + 1);
      }
    }
    return counts;
  }, [allGroups]);

  useEffect(() => {
    if (revealRequest.seq === 0) return;
    setSide("all");
    setShowAllOutlets(true);
    if (revealRequest.articleId == null) {
      setExpandedOutlets(new Set(allGroups.map((g) => g.key)));
      return;
    }
    const target = articles.find((a) => a.id === revealRequest.articleId);
    if (!target) return;
    setExpandedOutlets((prev) => {
      const next = new Set(prev);
      next.add(target.newsProviderKey);
      return next;
    });
  }, [revealRequest, articles, allGroups]);

  const filteredGroups = useMemo(
    () =>
      side === "all" ? allGroups : allGroups.filter((g) => g.side === side),
    [allGroups, side],
  );

  const limit =
    showAllOutlets || side !== "all" ? filteredGroups.length : INITIAL_OUTLETS;
  const visibleGroups = filteredGroups.slice(0, limit);
  const hiddenOutlets = filteredGroups.length - visibleGroups.length;

  const toggleOutlet = (key: string) => {
    setExpandedOutlets((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <section aria-labelledby="coverage" className="min-w-0">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2
            id="coverage"
            className="text-primary text-xl font-bold tracking-tight md:text-2xl"
          >
            Mediji, ki poročajo
          </h2>
          <p className="text-primary/60 mt-1.5 text-sm">
            {formatOutletCount(allGroups.length)} ·{" "}
            {formatArticleCount(articles.length)} ·{" "}
            {formatSlovenianSpan(oldestDate, newestDate)}
          </p>
        </div>

        <QuietBiasFilter
          value={side}
          onChange={setSide}
          counts={sideCounts}
        />
      </header>

      <ol className="divide-primary/10 border-primary/10 divide-y border-y">
        {visibleGroups.map((group) => {
          const lead = group.articles[0];
          const older = group.articles.slice(1);
          const isOpen = expandedOutlets.has(group.key);
          const published = new Date(lead.publishedAt);

          return (
            <li key={group.key} className="py-5 first:pt-5 last:pb-5">
              <div className="text-primary/55 mb-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                <ProviderImage
                  provider={group.provider}
                  className="border-primary/10 size-6 rounded-full border object-contain"
                />
                <span className="text-primary text-sm font-bold">
                  {group.provider.name}
                </span>
                {group.provider.biasRating && (
                  <span className="inline-flex items-center gap-1.5">
                    <BiasDot biasRating={group.provider.biasRating} />
                    <span className="capitalize">
                      {biasKeyToLabel(group.provider.biasRating)}
                    </span>
                  </span>
                )}
                <time
                  dateTime={lead.publishedAt}
                  className="ml-auto tabular-nums"
                >
                  {formatSlovenianShortDate(published)},{" "}
                  {formatSlovenianTime(published)}
                </time>
                {lead.isPaywalled && (
                  <DollarSign className="size-3.5" aria-label="Plačljiv članek" />
                )}
              </div>

              <PublisherArticleLink
                id={`article-${lead.id}`}
                href={lead.url}
                articleId={lead.id}
                outletKey={lead.newsProviderKey}
                source="story"
                storyCategory={storyCategory}
                className="group target:ring-electricblue/60 block scroll-mt-24 rounded-md target:ring-2 xl:scroll-mt-36"
              >
                <h3 className="text-primary group-hover:text-link text-base leading-snug font-semibold text-pretty transition-colors first-letter:uppercase md:text-lg">
                  {lead.title}
                  <ArrowUpRight className="ml-1 inline size-4 opacity-0 transition-opacity group-hover:opacity-60" />
                </h3>
                {lead.summary && (
                  <p className="text-primary/65 mt-1.5 line-clamp-2 max-w-[65ch] text-sm leading-relaxed text-pretty">
                    {lead.summary}
                  </p>
                )}
              </PublisherArticleLink>

              {older.length > 0 && (
                <div className="mt-3">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleOutlet(group.key)}
                    className="text-link inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                  >
                    <span>
                      {isOpen
                        ? "Skrij starejše objave"
                        : `Še ${formatArticleCount(older.length)} medija ${group.provider.name}`}
                    </span>
                    <ChevronDown
                      className={cn(
                        "size-3.5 transition-transform",
                        isOpen && "rotate-180",
                      )}
                    />
                  </button>

                  {isOpen && (
                    <ol className="border-primary/10 mt-3.5 space-y-3 border-l pl-4">
                      {older.map((item) => {
                        const itemDate = new Date(item.publishedAt);
                        return (
                          <li key={item.id}>
                            <PublisherArticleLink
                              id={`article-${item.id}`}
                              href={item.url}
                              articleId={item.id}
                              outletKey={item.newsProviderKey}
                              source="story"
                              storyCategory={storyCategory}
                              className="group target:ring-electricblue/60 block scroll-mt-24 rounded-md target:ring-2 xl:scroll-mt-36"
                            >
                              <time
                                dateTime={item.publishedAt}
                                className="text-primary/45 block text-xs tabular-nums"
                              >
                                {formatSlovenianShortDate(itemDate)},{" "}
                                {formatSlovenianTime(itemDate)}
                              </time>
                              <span className="text-primary group-hover:text-link mt-0.5 block text-sm leading-snug font-semibold text-pretty transition-colors first-letter:uppercase">
                                {item.title}
                                <ArrowUpRight className="ml-1 inline size-3.5 opacity-0 transition-opacity group-hover:opacity-60" />
                              </span>
                            </PublisherArticleLink>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {hiddenOutlets > 0 ? (
        <button
          type="button"
          onClick={() => {
            setShowAllOutlets(true);
            onExpand?.();
          }}
          className="border-primary/15 text-primary hover:bg-primary/[0.04] mt-6 w-full rounded-xl border py-3 text-sm font-semibold transition-colors"
        >
          Prikaži preostalih {formatOutletCount(hiddenOutlets)}
        </button>
      ) : showAllOutlets &&
        side === "all" &&
        filteredGroups.length > INITIAL_OUTLETS ? (
        <button
          type="button"
          onClick={() => setShowAllOutlets(false)}
          className="text-primary/60 hover:text-primary mt-5 block w-full py-2 text-center text-xs font-semibold transition-colors"
        >
          Prikaži manj medijev
        </button>
      ) : null}

      <CoverageCapNotice shown={articles.length} total={totalArticleCount} />
    </section>
  );
}
