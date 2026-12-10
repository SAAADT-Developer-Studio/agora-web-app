import { useMemo, useState } from "react";
import { ArrowDownUp, ChevronDown } from "lucide-react";
import { BiasDistribution } from "~/components/bias-distribution";
import { ProviderImage } from "~/components/provider-image";
import { NextStories } from "~/components/story-next-stories";
import {
  EditorialArticleRow,
  HeroImageCarousel,
  indexSyndicatedGroups,
  MiniBiasBar,
  RelatedStoriesSection,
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
import { formatSlovenianSpan } from "~/lib/date";
import type {
  StoryDevelopment,
  StoryEnrichment,
} from "~/lib/mock/storyEnrichment";
import type { BiasDistribution as BiasDistributionStats } from "~/lib/services/ranking";
import { cn } from "~/lib/utils";

const NEXT_STORIES_COUNT = 3;

export function VariantCDevelopments({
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
  const [order, setOrder] = useState<"newest" | "oldest">("newest");
  const [expandedWaves, setExpandedWaves] = useState<Set<string>>(
    () => new Set(),
  );

  const { duplicatesByPrimary, duplicateToPrimary } = indexSyndicatedGroups(
    enrichment.syndicatedGroups,
    articlesById,
  );

  const orderedDevelopments = useMemo(() => {
    if (order === "oldest") return [...enrichment.developments].reverse();
    return enrichment.developments;
  }, [enrichment.developments, order]);

  const toggleWave = (id: string) => {
    setExpandedWaves((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
        onTrackExpand();
      }
      return next;
    });
  };

  const revealedPrimaryId =
    revealedArticleId !== null
      ? (duplicateToPrimary.get(revealedArticleId) ?? revealedArticleId)
      : null;

  const hasMultipleWaves = orderedDevelopments.length >= 2;
  const nextStories = data.related.slice(0, NEXT_STORIES_COUNT);
  const moreStories = data.related.slice(NEXT_STORIES_COUNT);

  return (
    <>
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-7 md:space-y-9">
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
              showInlineBiasBar="mobile-only"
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

          {/* Chronological Development Chapters */}
          <section aria-labelledby="development-timeline" className="min-w-0">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2
                  id="development-timeline"
                  className="text-primary text-xl font-bold tracking-tight md:text-2xl"
                >
                  Razvoj dogodka
                </h2>
                <p className="text-primary/70 mt-1 text-sm">
                  {formatSlovenianSpan(oldestDate, newestDate)} ·{" "}
                  {orderedDevelopments.length}{" "}
                  {slPlural(
                    orderedDevelopments.length,
                    "časovno obdobje",
                    "časovni obdobji",
                    "časovna obdobja",
                    "časovnih obdobij",
                  )}
                </p>
              </div>

              {hasMultipleWaves && (
                <button
                  type="button"
                  onClick={() =>
                    setOrder((prev) => (prev === "newest" ? "oldest" : "newest"))
                  }
                  className="border-primary/15 bg-surface-light text-primary hover:bg-primary/[0.05] inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors"
                >
                  <ArrowDownUp className="size-3.5" aria-hidden />
                  {order === "newest"
                    ? "Najnovejše najprej"
                    : "Od začetka zgodbe"}
                </button>
              )}
            </div>

            {/* Mobile horizontal chapter jump bar */}
            {hasMultipleWaves && (
              <nav
                aria-label="Skok na obdobje"
                className="-mx-1 mb-5 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] lg:hidden [&::-webkit-scrollbar]:hidden"
              >
                {orderedDevelopments.map((wave) => (
                  <a
                    key={wave.id}
                    href={`#wave-${wave.id}`}
                    className="border-primary/12 bg-surface-light text-primary/80 hover:text-primary shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors"
                  >
                    {wave.periodLabel}
                    <span className="text-primary/70 ml-1.5 tabular-nums">
                      {wave.articleIds.length}
                    </span>
                  </a>
                ))}
              </nav>
            )}

            {/* Vertical development spine */}
            <ol className="border-primary/15 relative space-y-8 border-l pl-5 sm:ml-2 sm:pl-7">
              {orderedDevelopments.map((wave, index) => {
                const isLatestStage = wave.stageLabel === "Najnovejše";
                const waveExpanded =
                  expandedWaves.has(wave.id) ||
                  (revealedPrimaryId !== null &&
                    wave.articleIds.includes(revealedPrimaryId));
                return (
                  <DevelopmentChapter
                    key={wave.id}
                    wave={wave}
                    isFirstInList={index === 0}
                    isLatestStage={isLatestStage}
                    articlesById={articlesById}
                    mentionCounts={mentionCounts}
                    storyCategory={primaryCategory?.key ?? null}
                    firstToReportArticleId={enrichment.firstToReportArticleId}
                    duplicatesByPrimary={duplicatesByPrimary}
                    duplicateToPrimary={duplicateToPrimary}
                    expanded={waveExpanded}
                    onToggle={() => toggleWave(wave.id)}
                    revealedArticleId={revealedArticleId}
                  />
                );
              })}
            </ol>

            {totalArticleCount > articles.length && (
              <p className="text-primary/70 mt-5 text-xs">
                Prikazanih je zadnjih {articles.length} od {totalArticleCount}{" "}
                člankov v tej zgodbi.
              </p>
            )}
          </section>

          {mentions.length > 0 && (
            <div className="lg:hidden">
              <SocialMentionsSection
                mentions={mentions}
                articlesById={articlesById}
              />
            </div>
          )}
        </div>

        {/* Desktop sticky rail: Phase Jump Outline + BiasDistribution + NextStories */}
        <aside className="hidden min-w-0 flex-col gap-6 lg:flex">
          <div className="sticky top-28 flex flex-col gap-6">
            {hasMultipleWaves && (
              <nav
                aria-labelledby="chapter-nav-heading"
                className="bg-surface-light border-primary/12 rounded-xl border p-4"
              >
                <h2
                  id="chapter-nav-heading"
                  className="text-primary mb-3 text-sm font-bold tracking-wide uppercase"
                >
                  Časovnica zgodbe
                </h2>
                <ol className="space-y-2">
                  {orderedDevelopments.map((wave) => (
                    <li key={wave.id}>
                      <a
                        href={`#wave-${wave.id}`}
                        className="group hover:bg-primary/[0.04] flex items-baseline justify-between gap-2 rounded-md px-2 py-1.5 text-xs transition-colors"
                      >
                        <span className="min-w-0">
                          <span className="text-primary group-hover:text-link block font-semibold transition-colors">
                            {wave.periodLabel}
                          </span>
                          <span className="text-primary/70 block truncate text-[11px]">
                            {wave.stageLabel}
                          </span>
                        </span>
                        <span className="text-primary/70 shrink-0 font-semibold tabular-nums">
                          {wave.articleIds.length}
                        </span>
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
            )}

            <BiasDistribution
              biasDistribution={biasStats}
              providers={providers}
              verdict={verdict}
              minRows={3}
            />

            {mentions.length > 0 && (
              <SocialMentionsSection
                mentions={mentions}
                articlesById={articlesById}
                compact
              />
            )}

            <NextStories
              stories={nextStories}
              storyId={story.id}
              category={primaryCategory}
            />
          </div>
        </aside>
      </div>

      <div className="lg:hidden">
        <RelatedStoriesSection
          stories={data.related}
          storyId={story.id}
          category={primaryCategory}
        />
      </div>
      {moreStories.length > 0 && (
        <div className="hidden lg:block">
          <RelatedStoriesSection
            stories={moreStories}
            storyId={story.id}
            category={primaryCategory}
            positionOffset={NEXT_STORIES_COUNT}
          />
        </div>
      )}
    </>
  );
}

function DevelopmentChapter({
  wave,
  isFirstInList,
  isLatestStage,
  articlesById,
  mentionCounts,
  storyCategory,
  firstToReportArticleId,
  duplicatesByPrimary,
  duplicateToPrimary,
  expanded,
  onToggle,
  revealedArticleId,
}: {
  wave: StoryDevelopment;
  isFirstInList: boolean;
  isLatestStage: boolean;
  articlesById: Map<number, StoryArticle>;
  mentionCounts: Map<number, number>;
  storyCategory: string | null;
  firstToReportArticleId: number | null;
  duplicatesByPrimary: Map<
    number,
    { wireLabel: string; duplicates: StoryArticle[] }
  >;
  duplicateToPrimary: Map<number, number>;
  expanded: boolean;
  onToggle: () => void;
  revealedArticleId: number | null;
}) {
  const waveIdSet = new Set(wave.articleIds);
  const allWaveArticles = wave.articleIds.flatMap((id) => {
    const a = articlesById.get(id);
    return a ? [a] : [];
  });

  const primaryArticles = allWaveArticles.filter((article) => {
    const primaryId = duplicateToPrimary.get(article.id);
    return primaryId === undefined || !waveIdSet.has(primaryId);
  });

  const keySet = new Set(wave.keyArticleIds);
  const keyArticles = primaryArticles.filter((a) => keySet.has(a.id));
  const tailArticles = primaryArticles.filter((a) => !keySet.has(a.id));

  const visibleKey =
    keyArticles.length > 0 ? keyArticles : primaryArticles.slice(0, 2);
  const visibleTail =
    keyArticles.length > 0 ? tailArticles : primaryArticles.slice(2);

  const localDuplicatesFor = (primaryId: number) => {
    const entry = duplicatesByPrimary.get(primaryId);
    if (!entry) return undefined;
    const inWave = entry.duplicates.filter((d) => waveIdSet.has(d.id));
    if (inWave.length === 0) return undefined;
    return { wireLabel: entry.wireLabel, duplicates: inWave };
  };

  // Unique tail providers for the compact avatar stack on the expand toggle.
  const tailProviders = Array.from(
    new Map(
      visibleTail.map((a) => [a.newsProviderKey, a.newsProvider]),
    ).values(),
  );

  return (
    <li id={`wave-${wave.id}`} className="relative scroll-mt-28">
      {/* Timeline node dot */}
      <span
        aria-hidden
        className={cn(
          "ring-surface absolute top-1 -left-[25px] size-3 rounded-full ring-4 sm:-left-[33px]",
          isLatestStage || isFirstInList
            ? "bg-electricblue"
            : "bg-primary/35",
        )}
      />

      {/* Chapter heading row (period + stage pill + bias split; no eyebrow above heading) */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-primary text-base font-bold tracking-tight sm:text-lg">
            {wave.periodLabel}
          </h3>
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
              isLatestStage
                ? "bg-electricblue/12 text-[#005ea8] dark:bg-electricblue/20 dark:text-[#93c9ff]"
                : "bg-primary/[0.07] text-primary/80",
            )}
          >
            {wave.stageLabel}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <MiniBiasBar biasCounts={wave.biasCounts} />
          <span className="text-primary/70 text-xs font-medium tabular-nums">
            {wave.articleIds.length}{" "}
            {slPlural(
              wave.articleIds.length,
              "članek",
              "članka",
              "članki",
              "člankov",
            )}
          </span>
        </div>
      </div>

      {/* What changed in this wave */}
      <p className="text-primary/75 mb-3 max-w-[66ch] text-sm leading-relaxed text-pretty">
        {wave.changeNote}
      </p>

      {/* Key articles for this development wave */}
      <div className="border-primary/10 divide-primary/8 divide-y border-t">
        {visibleKey.map((article) => {
          const synd = localDuplicatesFor(article.id);
          return (
            <EditorialArticleRow
              key={article.id}
              article={article}
              mentionCount={mentionCounts.get(article.id) ?? 0}
              storyCategory={storyCategory}
              isFirstToReport={firstToReportArticleId === article.id}
              syndicatedDuplicates={synd?.duplicates}
              wireLabel={synd?.wireLabel}
              articlesById={articlesById}
              highlighted={revealedArticleId === article.id}
              revealedArticleId={revealedArticleId}
            />
          );
        })}
      </div>

      {/* Collapsed secondary/echo articles in this wave */}
      {visibleTail.length > 0 && (
        <div className="mt-1.5">
          <div
            className={cn(
              "border-primary/8 divide-primary/8 divide-y border-t",
              !expanded && "hidden",
            )}
          >
            {visibleTail.map((article) => {
              const synd = localDuplicatesFor(article.id);
              return (
                <EditorialArticleRow
                  key={article.id}
                  article={article}
                  mentionCount={mentionCounts.get(article.id) ?? 0}
                  storyCategory={storyCategory}
                  isFirstToReport={firstToReportArticleId === article.id}
                  syndicatedDuplicates={synd?.duplicates}
                  wireLabel={synd?.wireLabel}
                  articlesById={articlesById}
                  highlighted={revealedArticleId === article.id}
                  compact
                  revealedArticleId={revealedArticleId}
                />
              );
            })}
          </div>

          <button
            type="button"
            aria-expanded={expanded}
            onClick={onToggle}
            className="text-primary/75 hover:text-primary border-primary/12 hover:bg-primary/[0.04] mt-2 inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors"
          >
            {!expanded && tailProviders.length > 0 && (
              <span className="flex items-center -space-x-1.5">
                {tailProviders.slice(0, 4).map((p) => (
                  <ProviderImage
                    key={p.key}
                    provider={p}
                    className="border-surface bg-surface-light size-4 rounded-full border object-contain"
                  />
                ))}
              </span>
            )}
            <span>
              {expanded
                ? "Skrij ostale objave tega obdobja"
                : `Še ${visibleTail.length} ${slPlural(visibleTail.length, "objava", "objavi", "objave", "objav")} iz tega obdobja`}
            </span>
            <ChevronDown
              className={cn(
                "size-3.5 transition-transform duration-150",
                expanded && "rotate-180",
              )}
              aria-hidden
            />
          </button>
        </div>
      )}
    </li>
  );
}
