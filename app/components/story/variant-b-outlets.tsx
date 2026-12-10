import { useMemo, useState } from "react";
import { href, Link } from "react-router";
import {
  ArrowUpRight,
  ChevronDown,
  DollarSign,
  MessageCircle,
} from "lucide-react";
import { BiasInfoTooltip } from "~/components/bias-info-tooltip";
import { ProviderImage } from "~/components/provider-image";
import { PublisherArticleLink } from "~/components/publisher-article-link";
import {
  HeroImageCarousel,
  RelatedStoriesSection,
  SIDE_META,
  slPlural,
  SocialMentionsSection,
  StoryHeadlineHeader,
  SummaryLead,
} from "~/components/story/shared";
import type {
  StoryArticle,
  StoryPageData,
  StoryProviderSummary,
} from "~/components/story-page";
import {
  formatSlovenianShortDate,
  formatSlovenianSpan,
  formatSlovenianTime,
} from "~/lib/date";
import type { StoryEnrichment } from "~/lib/mock/storyEnrichment";
import type { BiasDistribution as BiasDistributionStats } from "~/lib/services/ranking";
import { cn } from "~/lib/utils";
import { biasKeyToColor } from "~/utils/biasKeyToColor";
import { biasKeyToLabel } from "~/utils/biasKeyToLabel";
import { biasSide, type BiasSide } from "~/utils/biasSide";

type SideFilter = "all" | BiasSide;
type SortMode = "latest" | "count" | "earliest";

type OutletRowData = {
  provider: StoryProviderSummary;
  side: BiasSide | null;
  articles: StoryArticle[]; // newest first
  latest: StoryArticle;
  earliest: StoryArticle;
  hasFirstToReport: boolean;
  totalMentions: number;
};

export function VariantBOutlets({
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
  onRevealArticle,
  onTrackExpand,
}: {
  data: StoryPageData;
  enrichment: StoryEnrichment;
  articlesById: Map<number, StoryArticle>;
  providers: StoryProviderSummary[];
  totalArticleCount: number;
  biasStats: BiasDistributionStats;
  verdict: string | null;
  isBlindspot: boolean;
  fallbackSummaryArticle: StoryArticle | null;
  mentionCounts: Map<number, number>;
  oldestDate: Date;
  newestDate: Date;
  canonicalUrl: string;
  revealedArticleId: number | null;
  onRevealArticle: (articleId: number) => void;
  onTrackExpand: () => void;
}) {
  const { story, articles, mentions, primaryCategory } = data;
  const [sideFilter, setSideFilter] = useState<SideFilter>("all");
  const [sortMode, setSortMode] = useState<SortMode>("latest");
  const [expandedOutlets, setExpandedOutlets] = useState<Set<string>>(
    () => new Set(),
  );

  const outletRows = useMemo<OutletRowData[]>(() => {
    const grouped = new Map<string, StoryArticle[]>();
    for (const article of articles) {
      const list = grouped.get(article.newsProviderKey);
      if (list) list.push(article);
      else grouped.set(article.newsProviderKey, [article]);
    }

    const providerMetaByKey = new Map(providers.map((p) => [p.key, p]));
    const rows: OutletRowData[] = [];
    for (const [key, list] of grouped) {
      const sorted = [...list].sort(
        (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
      );
      const provider: StoryProviderSummary = providerMetaByKey.get(key) ?? {
        ...sorted[0].newsProvider,
        articleCount: sorted.length,
      };
      const totalMentions = sorted.reduce(
        (sum, a) => sum + (mentionCounts.get(a.id) ?? 0),
        0,
      );
      rows.push({
        provider,
        side: biasSide(provider.biasRating),
        articles: sorted,
        latest: sorted[0],
        earliest: sorted[sorted.length - 1],
        hasFirstToReport: sorted.some(
          (a) => a.id === enrichment.firstToReportArticleId,
        ),
        totalMentions,
      });
    }
    return rows;
  }, [articles, providers, mentionCounts, enrichment.firstToReportArticleId]);

  // If an #article-:id anchor was clicked, ensure the filter never hides it.
  const revealedArticle =
    revealedArticleId !== null ? articlesById.get(revealedArticleId) : undefined;
  const effectiveSideFilter: SideFilter =
    revealedArticle &&
    sideFilter !== "all" &&
    biasSide(revealedArticle.newsProvider.biasRating) !== sideFilter
      ? "all"
      : sideFilter;

  const sideCounts = useMemo(() => {
    const counts: Record<SideFilter, number> = {
      all: outletRows.length,
      left: 0,
      center: 0,
      right: 0,
    };
    for (const row of outletRows) {
      if (row.side) counts[row.side] += 1;
    }
    return counts;
  }, [outletRows]);

  const sortedRows = useMemo(() => {
    const copy = [...outletRows];
    copy.sort((a, b) => {
      if (sortMode === "count") {
        return (
          b.provider.articleCount - a.provider.articleCount ||
          Date.parse(b.latest.publishedAt) - Date.parse(a.latest.publishedAt)
        );
      }
      if (sortMode === "earliest") {
        return (
          Date.parse(a.earliest.publishedAt) - Date.parse(b.earliest.publishedAt)
        );
      }
      return Date.parse(b.latest.publishedAt) - Date.parse(a.latest.publishedAt);
    });
    return copy;
  }, [outletRows, sortMode]);

  const toggleOutlet = (key: string) => {
    setExpandedOutlets((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
        onTrackExpand();
      }
      return next;
    });
  };

  const showControls = outletRows.length >= 4;

  return (
    <div className="space-y-8 md:space-y-10">
      {/* Focused single-column editorial reading dossier aligned with the ledger below */}
      <div className="space-y-6">
        <div>
          <StoryHeadlineHeader
            title={story.title}
            providers={providers}
            articleCount={totalArticleCount}
            modifiedAt={story.modifiedAt}
            isDeveloping={story.isDeveloping}
            biasStats={biasStats}
            verdict={verdict}
            isBlindspot={isBlindspot}
            showInlineBiasBar="never"
            extraMeta={formatSlovenianSpan(oldestDate, newestDate)}
          />

          <HeroImageCarousel
            articles={articles}
            onCaptionClick={onRevealArticle}
            title={story.title}
          />
        </div>

        <SummaryLead
          bullets={story.bullets}
          fallbackArticle={fallbackSummaryArticle}
          articlesById={articlesById}
          onSourceClick={onRevealArticle}
          storyId={story.id}
          storyTitle={story.title}
          canonicalUrl={canonicalUrl}
          categoryKey={primaryCategory?.key ?? null}
        />
      </div>

      {/* Unified interactive Coverage Spectrum + Outlet Ledger (zero duplicate bias widgets) */}
      <section aria-labelledby="outlet-ledger">
        <div className="border-primary/12 border-t pt-6">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2
                id="outlet-ledger"
                className="text-primary text-xl font-bold tracking-tight md:text-2xl"
              >
                Pregled po medijih
              </h2>
              <p className="text-primary/70 mt-1 text-sm">
                Vsak medij v eni vrstici — zadnji naslov in možnost vpogleda v
                vse njegove objave ({outletRows.length}{" "}
                {slPlural(
                  outletRows.length,
                  "medij",
                  "medija",
                  "mediji",
                  "medijev",
                )}
                , {totalArticleCount}{" "}
                {slPlural(
                  totalArticleCount,
                  "članek",
                  "članka",
                  "članki",
                  "člankov",
                )}
                ).
              </p>
            </div>

            {showControls && (
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-primary/70 mr-1 font-medium">Uredi:</span>
                {(
                  [
                    { key: "latest", label: "Najnovejši" },
                    { key: "count", label: "Največ objav" },
                    { key: "earliest", label: "Prvi poročali" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={sortMode === opt.key}
                    onClick={() => setSortMode(opt.key)}
                    className={cn(
                      "rounded-full px-2.5 py-1 font-semibold transition-colors",
                      sortMode === opt.key
                        ? "bg-primary text-primary-text"
                        : "bg-primary/[0.06] text-primary/75 hover:bg-primary/[0.11] hover:text-primary",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Interactive Spectrum Filter Bar (unifies bias distribution + filtering) */}
          {biasStats.totalCount > 0 && (
            <InteractiveSpectrumFilter
              biasStats={biasStats}
              verdict={verdict}
              sideCounts={sideCounts}
              activeFilter={effectiveSideFilter}
              onFilterChange={setSideFilter}
            />
          )}

          {/* One-row-per-outlet ledger */}
          <div className="border-primary/12 bg-surface-light divide-primary/10 mt-5 divide-y overflow-hidden rounded-xl border">
            {sortedRows.map((row) => {
              const hiddenByFilter =
                effectiveSideFilter !== "all" && row.side !== effectiveSideFilter;
              const isRevealedInHistory =
                revealedArticleId !== null &&
                row.articles.slice(1).some((a) => a.id === revealedArticleId);
              const isExpanded =
                expandedOutlets.has(row.provider.key) || isRevealedInHistory;
              const olderArticles = row.articles.slice(1);
              const latestDate = new Date(row.latest.publishedAt);
              const earliestDate = new Date(row.earliest.publishedAt);
              const isLatestHighlighted = revealedArticleId === row.latest.id;

              return (
                <div
                  key={row.provider.key}
                  className={cn(
                    "transition-colors",
                    hiddenByFilter && "hidden",
                  )}
                >
                  <div className="grid gap-3 p-3.5 sm:grid-cols-[200px_minmax(0,1fr)] sm:items-start sm:gap-5 sm:p-4 md:grid-cols-[225px_minmax(0,1fr)]">
                    {/* Left column: Outlet identity, bias badge, article count & time span */}
                    <div className="flex items-start justify-between gap-2 sm:flex-col sm:gap-1.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Link
                          to={href("/medij/:providerKey", {
                            providerKey: row.provider.key,
                          })}
                          prefetch="intent"
                          className="shrink-0"
                        >
                          <ProviderImage
                            provider={row.provider}
                            className="border-primary/12 bg-surface size-8 rounded-full border object-contain"
                          />
                        </Link>
                        <div className="min-w-0">
                          <Link
                            to={href("/medij/:providerKey", {
                              providerKey: row.provider.key,
                            })}
                            prefetch="intent"
                            className="text-primary hover:text-link block truncate text-sm font-bold transition-colors"
                          >
                            {row.provider.name}
                          </Link>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                "rounded-sm px-1.5 py-px text-[11px] font-bold uppercase",
                                biasKeyToColor(row.provider.biasRating ?? ""),
                              )}
                            >
                              {biasKeyToLabel(row.provider.biasRating ?? "")}
                            </span>
                            {row.hasFirstToReport && (
                              <span className="bg-electricblue/12 rounded-full px-1.5 py-px text-[11px] font-semibold text-[#005ea8] dark:bg-electricblue/20 dark:text-[#93c9ff]">
                                Prvi poročal
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-primary/70 flex shrink-0 flex-col items-end text-right text-xs tabular-nums sm:mt-1 sm:items-start sm:text-left">
                        <span className="text-primary font-semibold">
                          {row.provider.articleCount}{" "}
                          {slPlural(
                            row.provider.articleCount,
                            "članek",
                            "članka",
                            "članki",
                            "člankov",
                          )}
                        </span>
                        {row.provider.articleCount > row.articles.length && (
                          <span className="text-primary/70 text-[11px]">
                            {row.articles.length} v pregledu
                          </span>
                        )}
                        {olderArticles.length > 0 && (
                          <span className="text-primary/70 text-[11px]">
                            {formatSlovenianShortDate(earliestDate)} –{" "}
                            {formatSlovenianShortDate(latestDate)}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Right column: Latest headline + summary + inline history toggle */}
                    <div className="min-w-0">
                      <PublisherArticleLink
                        id={`article-${row.latest.id}`}
                        href={row.latest.url}
                        articleId={row.latest.id}
                        outletKey={row.latest.newsProviderKey}
                        source="story"
                        storyCategory={primaryCategory?.key ?? null}
                        className={cn(
                          "group block scroll-mt-28 rounded-lg p-1.5 -m-1.5 transition-colors hover:bg-primary/[0.03]",
                          "target:ring-electricblue/70 target:bg-electricblue/[0.04] target:ring-2",
                          isLatestHighlighted &&
                            "ring-electricblue/70 bg-electricblue/[0.04] ring-2",
                        )}
                      >
                        <div className="text-primary/70 mb-1 flex flex-wrap items-center gap-2 text-xs tabular-nums">
                          <time dateTime={row.latest.publishedAt}>
                            {formatSlovenianShortDate(latestDate)},{" "}
                            {formatSlovenianTime(latestDate)}
                          </time>
                          {row.latest.isPaywalled && (
                            <span
                              className="inline-flex items-center gap-0.5"
                              title="Članek je plačljiv"
                            >
                              <DollarSign className="size-3" aria-hidden />
                              Plačljivo
                            </span>
                          )}
                          {row.totalMentions > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <MessageCircle className="size-3" aria-hidden />
                              {row.totalMentions}
                            </span>
                          )}
                        </div>

                        <h3 className="text-primary group-hover:text-link text-[0.98rem] leading-snug font-semibold text-pretty transition-colors first-letter:uppercase sm:text-[1.04rem]">
                          {row.latest.title}
                          <ArrowUpRight
                            className="ml-1 inline size-3.5 opacity-0 transition-opacity group-hover:opacity-65"
                            aria-hidden
                          />
                        </h3>

                        {row.latest.summary && (
                          <p className="text-primary/70 mt-1 line-clamp-2 max-w-[66ch] text-sm leading-relaxed text-pretty">
                            {row.latest.summary}
                          </p>
                        )}
                      </PublisherArticleLink>

                      {olderArticles.length > 0 && (
                        <div className="mt-2.5">
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() => toggleOutlet(row.provider.key)}
                            className="text-link inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                          >
                            <span>
                              {isExpanded
                                ? "Skrij prejšnje članke"
                                : `Še ${olderArticles.length} ${slPlural(olderArticles.length, "prejšnji članek", "prejšnja članka", "prejšnji članki", "prejšnjih člankov")} tega medija`}
                            </span>
                            <ChevronDown
                              className={cn(
                                "size-3.5 transition-transform duration-150",
                                isExpanded && "rotate-180",
                              )}
                              aria-hidden
                            />
                          </button>

                          <ul
                            className={cn(
                              "border-primary/10 mt-2 space-y-1 border-l pl-3",
                              !isExpanded && "hidden",
                            )}
                          >
                            {olderArticles.map((older) => {
                              const d = new Date(older.publishedAt);
                              return (
                                <li key={older.id}>
                                  <PublisherArticleLink
                                    id={`article-${older.id}`}
                                    href={older.url}
                                    articleId={older.id}
                                    outletKey={older.newsProviderKey}
                                    source="story"
                                    storyCategory={primaryCategory?.key ?? null}
                                    className={cn(
                                      "group flex scroll-mt-28 items-baseline gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-primary/[0.04]",
                                      "target:ring-electricblue/70 target:bg-electricblue/[0.05] target:ring-2",
                                      revealedArticleId === older.id &&
                                        "ring-electricblue/70 bg-electricblue/[0.05] ring-2",
                                    )}
                                  >
                                    <time
                                      dateTime={older.publishedAt}
                                      className="text-primary/70 w-24 shrink-0 text-xs tabular-nums"
                                    >
                                      {formatSlovenianShortDate(d)},{" "}
                                      {formatSlovenianTime(d)}
                                    </time>
                                    <span className="text-primary/85 group-hover:text-link min-w-0 flex-1 leading-snug font-medium first-letter:uppercase">
                                      {older.title}
                                    </span>
                                  </PublisherArticleLink>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {totalArticleCount > articles.length && (
            <p className="text-primary/70 mt-3 text-xs">
              Prikazanih je zadnjih {articles.length} od {totalArticleCount}{" "}
              člankov v tej zgodbi.
            </p>
          )}
        </div>
      </section>

      {mentions.length > 0 && (
        <SocialMentionsSection
          mentions={mentions}
          articlesById={articlesById}
        />
      )}

      <RelatedStoriesSection
        stories={data.related}
        storyId={story.id}
        category={primaryCategory}
      />
    </div>
  );
}

function InteractiveSpectrumFilter({
  biasStats,
  verdict,
  sideCounts,
  activeFilter,
  onFilterChange,
}: {
  biasStats: BiasDistributionStats;
  verdict: string | null;
  sideCounts: Record<SideFilter, number>;
  activeFilter: SideFilter;
  onFilterChange: (side: SideFilter) => void;
}) {
  const { leftPercent, centerPercent, rightPercent } = biasStats;
  const tabs: { key: SideFilter; label: string; percent?: number; dotClass?: string }[] = [
    { key: "all", label: "Vsi mediji" },
    {
      key: "left",
      label: "Leva",
      percent: leftPercent,
      dotClass: SIDE_META.left.dotClass,
    },
    {
      key: "center",
      label: "Center",
      percent: centerPercent,
      dotClass: SIDE_META.center.dotClass,
    },
    {
      key: "right",
      label: "Desna",
      percent: rightPercent,
      dotClass: SIDE_META.right.dotClass,
    },
  ];

  return (
    <div className="bg-surface-light border-primary/12 rounded-xl border p-3.5 sm:p-4">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="text-primary text-xs font-bold tracking-wide uppercase">
          Razporeditev virov po pristranskosti
        </span>
        <BiasInfoTooltip iconClassName="size-3.5 text-primary/70" />
      </div>

      {/* Interactive segmented bar */}
      <div className="bg-primary/8 flex h-2.5 overflow-hidden rounded-full">
        {leftPercent > 0 && (
          <button
            type="button"
            aria-label={`Filtriraj leve medije (${leftPercent}%)`}
            onClick={() =>
              onFilterChange(activeFilter === "left" ? "all" : "left")
            }
            className={cn(
              "h-full bg-[#FA2D36] transition-opacity",
              activeFilter !== "all" && activeFilter !== "left" && "opacity-30",
            )}
            style={{ width: `${leftPercent}%` }}
          />
        )}
        {centerPercent > 0 && (
          <button
            type="button"
            aria-label={`Filtriraj sredinske medije (${centerPercent}%)`}
            onClick={() =>
              onFilterChange(activeFilter === "center" ? "all" : "center")
            }
            className={cn(
              "bg-primary/25 dark:bg-primary/45 h-full transition-opacity",
              activeFilter !== "all" && activeFilter !== "center" && "opacity-30",
            )}
            style={{ width: `${centerPercent}%` }}
          />
        )}
        {rightPercent > 0 && (
          <button
            type="button"
            aria-label={`Filtriraj desne medije (${rightPercent}%)`}
            onClick={() =>
              onFilterChange(activeFilter === "right" ? "all" : "right")
            }
            className={cn(
              "h-full bg-[#2D7EFF] transition-opacity",
              activeFilter !== "all" && activeFilter !== "right" && "opacity-30",
            )}
            style={{ width: `${rightPercent}%` }}
          />
        )}
      </div>

      {/* Filter pills */}
      <div
        role="tablist"
        aria-label="Filtriraj medije po pristranskosti"
        className="mt-3 flex flex-wrap items-center gap-1.5"
      >
        {tabs.map((tab) => {
          const count = sideCounts[tab.key];
          const active = activeFilter === tab.key;
          const disabled = tab.key !== "all" && count === 0;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              disabled={disabled}
              onClick={() => onFilterChange(tab.key)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                active
                  ? "border-primary bg-primary text-primary-text"
                  : "border-primary/12 bg-surface text-primary/75 hover:text-primary hover:bg-primary/[0.05]",
              )}
            >
              {tab.dotClass && (
                <span
                  aria-hidden
                  className={cn("size-2 rounded-full", tab.dotClass)}
                />
              )}
              <span>{tab.label}</span>
              <span
                className={cn(
                  "tabular-nums",
                  active ? "opacity-85" : "text-primary/70",
                )}
              >
                {tab.percent !== undefined ? `${tab.percent}% (${count})` : count}
              </span>
            </button>
          );
        })}
      </div>

      {verdict && (
        <p className="text-primary/70 mt-2.5 text-xs leading-relaxed text-pretty">
          {verdict}
        </p>
      )}
    </div>
  );
}
