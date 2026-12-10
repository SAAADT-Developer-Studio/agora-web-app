import { useState } from "react";
import { ArrowUpRight, ChevronDown, Sparkles } from "lucide-react";
import { BiasDistribution } from "~/components/bias-distribution";
import { ProviderImage } from "~/components/provider-image";
import { PublisherArticleLink } from "~/components/publisher-article-link";
import { NextStories } from "~/components/story-next-stories";
import {
  EditorialArticleRow,
  HeroImageCarousel,
  indexSyndicatedGroups,
  MiniBiasBar,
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
import { formatSlovenianSpan } from "~/lib/date";
import type {
  SideFramingSummary,
  StoryEnrichment,
  StorySubtopic,
} from "~/lib/mock/storyEnrichment";
import type { BiasDistribution as BiasDistributionStats } from "~/lib/services/ranking";
import { cn } from "~/lib/utils";
import { biasSide, type BiasSide } from "~/utils/biasSide";

const NEXT_STORIES_COUNT = 3;

export function VariantAAngles({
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
  const { duplicatesByPrimary, duplicateToPrimary } = indexSyndicatedGroups(
    enrichment.syndicatedGroups,
    articlesById,
  );

  // Track which sub-topic sections have their long tail expanded.
  const [expandedTopics, setExpandedTopics] = useState<Set<string>>(
    () => new Set(),
  );
  // Active side tab on narrow screens for the framing triptych.
  const [mobileFramingSide, setMobileFramingSide] = useState<BiasSide>(() => {
    const firstNonEmpty = enrichment.sideFraming.find((s) => s.articleCount > 0);
    return firstNonEmpty?.side ?? "left";
  });

  const toggleTopic = (id: string) => {
    setExpandedTopics((prev) => {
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

  const nextStories = data.related.slice(0, NEXT_STORIES_COUNT);
  const moreStories = data.related.slice(NEXT_STORIES_COUNT);

  const activeSides = enrichment.sideFraming.filter((s) => s.articleCount > 0);
  const showFramingComparison =
    articles.length >= 4 &&
    (activeSides.length >= 2 || (isBlindspot && activeSides.length >= 1));

  // If subtopics exist (5+ articles), render curated sub-topic sections;
  // otherwise degrade gracefully to a clean, flat editorial list.
  const useSubtopics = enrichment.subtopics.length >= 2;

  // Map every article to its canonical primary id when checking anchor reveal.
  const revealedPrimaryId =
    revealedArticleId !== null
      ? (duplicateToPrimary.get(revealedArticleId) ?? revealedArticleId)
      : null;

  return (
    <>
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Primary editorial column: Headline -> Meta -> Hero -> Na kratko -> Framing -> Subtopics */}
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

          {showFramingComparison && (
            <FramingComparisonSection
              sideFraming={enrichment.sideFraming}
              articlesById={articlesById}
              storyCategory={primaryCategory?.key ?? null}
              mobileSide={mobileFramingSide}
              onMobileSideChange={setMobileFramingSide}
            />
          )}

          {/* Coverage organized by semantic sub-topics (long stories) or clean list (short stories). */}
          <section aria-labelledby="coverage-angles" className="min-w-0">
            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="coverage-angles"
                className="text-primary text-xl font-bold tracking-tight md:text-2xl"
              >
                {useSubtopics ? "Poročanje po sklopih" : "Poročanje medijev"}
              </h2>
              <p className="text-primary/70 text-xs tabular-nums sm:text-sm">
                {useSubtopics
                  ? `${enrichment.subtopics.length} ${slPlural(enrichment.subtopics.length, "sklop", "sklopa", "sklopi", "sklopov")} · ${articles.length} ${slPlural(articles.length, "članek", "članka", "članki", "člankov")}`
                  : `${articles.length} ${slPlural(articles.length, "članek", "članka", "članki", "člankov")}`}
              </p>
            </div>

            {useSubtopics ? (
              <div className="space-y-8">
                {enrichment.subtopics.map((subtopic) => (
                  <SubtopicBlock
                    key={subtopic.id}
                    subtopic={subtopic}
                    articlesById={articlesById}
                    mentionCounts={mentionCounts}
                    storyCategory={primaryCategory?.key ?? null}
                    firstToReportArticleId={enrichment.firstToReportArticleId}
                    duplicatesByPrimary={duplicatesByPrimary}
                    duplicateToPrimary={duplicateToPrimary}
                    expanded={
                      expandedTopics.has(subtopic.id) ||
                      (revealedPrimaryId !== null &&
                        subtopic.articleIds.includes(revealedPrimaryId))
                    }
                    onToggle={() => toggleTopic(subtopic.id)}
                    revealedArticleId={revealedArticleId}
                  />
                ))}
              </div>
            ) : (
              <div className="border-primary/10 divide-primary/10 divide-y border-t border-b">
                {articles.map((article) => {
                  if (duplicateToPrimary.has(article.id)) return null;
                  const synd = duplicatesByPrimary.get(article.id);
                  return (
                    <EditorialArticleRow
                      key={article.id}
                      article={article}
                      mentionCount={mentionCounts.get(article.id) ?? 0}
                      storyCategory={primaryCategory?.key ?? null}
                      isFirstToReport={
                        enrichment.firstToReportArticleId === article.id
                      }
                      syndicatedDuplicates={synd?.duplicates}
                      wireLabel={synd?.wireLabel}
                      articlesById={articlesById}
                      highlighted={revealedArticleId === article.id}
                      revealedArticleId={revealedArticleId}
                    />
                  );
                })}
              </div>
            )}

            {totalArticleCount > articles.length && (
              <p className="text-primary/70 mt-4 text-xs">
                Prikazanih je zadnjih {articles.length} od {totalArticleCount}{" "}
                člankov v tej zgodbi.
              </p>
            )}
          </section>

          {/* Mobile-only social mentions below coverage so they never interrupt reading. */}
          {mentions.length > 0 && (
            <div className="lg:hidden">
              <SocialMentionsSection
                mentions={mentions}
                articlesById={articlesById}
              />
            </div>
          )}
        </div>

        {/* Desktop utility rail: Sticky outlet spectrum + compact mentions + NextStories */}
        <aside className="hidden min-w-0 flex-col gap-6 lg:flex">
          <div className="sticky top-28 flex flex-col gap-6">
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

      {/* Mobile gets all related stories cleanly at the bottom (never interrupting the story). */}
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

/**
 * Left / Center / Right framing comparison triptych.
 * Desktop: 3 crisp side-by-side columns with top bias bar hairline.
 * Mobile: segmented side tabs showing one crisp framing view at a time.
 */
function FramingComparisonSection({
  sideFraming,
  articlesById,
  storyCategory,
  mobileSide,
  onMobileSideChange,
}: {
  sideFraming: SideFramingSummary[];
  articlesById: Map<number, StoryArticle>;
  storyCategory: string | null;
  mobileSide: BiasSide;
  onMobileSideChange: (side: BiasSide) => void;
}) {
  return (
    <section aria-labelledby="framing-comparison" className="min-w-0">
      <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="framing-comparison"
          className="text-primary text-lg font-bold tracking-tight sm:text-xl"
        >
          Kako zgodbo poudarjajo različne strani
        </h2>
        <span className="text-primary/70 inline-flex items-center gap-1 text-xs">
          <Sparkles className="size-3.5 shrink-0" aria-hidden />
          Primerjava naslovov
        </span>
      </div>

      {/* Mobile side switcher */}
      <div
        role="tablist"
        aria-label="Izberi politično usmeritev"
        className="bg-primary/[0.06] mb-3 grid grid-cols-3 rounded-lg p-1 sm:hidden"
      >
        {sideFraming.map((entry) => {
          const meta = SIDE_META[entry.side];
          const active = mobileSide === entry.side;
          return (
            <button
              key={entry.side}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onMobileSideChange(entry.side)}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors",
                active
                  ? "bg-surface-light text-primary shadow-xs"
                  : "text-primary/65 hover:text-primary",
              )}
            >
              <span
                aria-hidden
                className={cn("size-2 shrink-0 rounded-full", meta.dotClass)}
              />
              <span>{meta.label}</span>
              <span className="text-primary/70 tabular-nums">
                {entry.articleCount}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {sideFraming.map((entry) => {
          const meta = SIDE_META[entry.side];
          const lead =
            entry.leadArticleId !== null
              ? articlesById.get(entry.leadArticleId)
              : undefined;
          const isSilent = entry.articleCount === 0;

          return (
            <div
              key={entry.side}
              className={cn(
                "bg-surface-light border-primary/12 flex flex-col overflow-hidden rounded-xl border",
                mobileSide !== entry.side && "hidden sm:flex",
              )}
            >
              <div className={cn("h-1 w-full", meta.barClass)} />
              <div className="flex flex-1 flex-col p-3.5">
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <span
                    className={cn(
                      "text-xs font-bold tracking-wide uppercase",
                      meta.textClass,
                    )}
                  >
                    {meta.label}
                  </span>
                  <span className="text-primary/70 text-xs tabular-nums">
                    {isSilent
                      ? "Brez objav"
                      : `${entry.providerCount} ${slPlural(entry.providerCount, "medij", "medija", "mediji", "medijev")}`}
                  </span>
                </div>

                <p className="text-primary/75 text-xs leading-relaxed text-pretty">
                  {entry.framingNote}
                </p>

                {entry.focusTerms.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1">
                    <span className="text-primary/70 mr-0.5 text-[11px] font-medium">
                      Poudarki:
                    </span>
                    {entry.focusTerms.map((term) => (
                      <span
                        key={term}
                        className="bg-primary/[0.07] text-primary/85 rounded-full px-2 py-0.5 text-[11px] font-medium"
                      >
                        {term}
                      </span>
                    ))}
                  </div>
                )}

                {lead && (
                  <PublisherArticleLink
                    href={lead.url}
                    articleId={lead.id}
                    outletKey={lead.newsProviderKey}
                    source="story"
                    storyCategory={storyCategory}
                    className="border-primary/10 group mt-auto pt-3"
                  >
                    <div className="border-primary/10 border-t pt-2.5">
                      <div className="mb-1 flex items-center gap-1.5 text-[11px]">
                        <ProviderImage
                          provider={lead.newsProvider}
                          className="size-4 rounded-full object-contain"
                        />
                        <span className="text-primary/80 truncate font-semibold">
                          {lead.newsProvider.name}
                        </span>
                      </div>
                      <span className="text-primary group-hover:text-link line-clamp-2 block text-[13px] leading-snug font-semibold text-pretty transition-colors first-letter:uppercase">
                        {lead.title}
                        <ArrowUpRight
                          className="ml-0.5 inline size-3 opacity-0 transition-opacity group-hover:opacity-65"
                          aria-hidden
                        />
                      </span>
                    </div>
                  </PublisherArticleLink>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function SubtopicBlock({
  subtopic,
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
  subtopic: StorySubtopic;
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
  // Resolve unique (non-duplicate) articles inside this sub-topic.
  // Any syndicated duplicate whose primary is NOT in this sub-topic stays visible
  // so no article is ever orphaned or missing its #article-id anchor.
  const subtopicIdSet = new Set(subtopic.articleIds);
  const allSubtopicArticles = subtopic.articleIds.flatMap((id) => {
    const a = articlesById.get(id);
    return a ? [a] : [];
  });

  const primaryArticles = allSubtopicArticles.filter((article) => {
    const primaryId = duplicateToPrimary.get(article.id);
    return primaryId === undefined || !subtopicIdSet.has(primaryId);
  });

  const leadSet = new Set(subtopic.leadArticleIds);
  const leadArticles = primaryArticles.filter((a) => leadSet.has(a.id));
  const tailArticles = primaryArticles.filter((a) => !leadSet.has(a.id));

  // If lead selection didn't hit primaryArticles (edge case), promote first 2.
  const visibleLeads =
    leadArticles.length > 0 ? leadArticles : primaryArticles.slice(0, 2);
  const visibleTail =
    leadArticles.length > 0 ? tailArticles : primaryArticles.slice(2);

  // Determine syndicated duplicates scoped to this sub-topic.
  const localDuplicatesFor = (primaryId: number): { wireLabel: string; duplicates: StoryArticle[] } | undefined => {
    const entry = duplicatesByPrimary.get(primaryId);
    if (!entry) return undefined;
    const inTopic = entry.duplicates.filter((d) => subtopicIdSet.has(d.id));
    if (inTopic.length === 0) return undefined;
    return { wireLabel: entry.wireLabel, duplicates: inTopic };
  };

  return (
    <div className="border-primary/12 border-t pt-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-primary text-base leading-snug font-bold tracking-tight text-balance first-letter:uppercase sm:text-[1.08rem]">
            {subtopic.label}
          </h3>
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          <MiniBiasBar biasCounts={subtopic.biasCounts} />
          <span className="text-primary/70 text-xs font-medium tabular-nums">
            {subtopic.articleIds.length}{" "}
            {slPlural(
              subtopic.articleIds.length,
              "članek",
              "članka",
              "članki",
              "člankov",
            )}
          </span>
        </div>
      </div>

      {/* Lead picks ("Priporočeno branje") */}
      <div className="divide-primary/8 divide-y">
        {visibleLeads.map((article) => {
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

      {/* Collapsed long-tail articles (kept in DOM via hidden so SSR & #article-:id anchors stay intact) */}
      {visibleTail.length > 0 && (
        <div className="mt-2">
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
            <span>
              {expanded
                ? "Skrij ostale članke v tem sklopu"
                : `Pokaži še ${visibleTail.length} ${slPlural(visibleTail.length, "članek", "članka", "članke", "člankov")} v tem sklopu`}
            </span>
            {!expanded && (
              <span className="flex items-center -space-x-1">
                {visibleTail.slice(0, 4).map((a) => (
                  <span
                    key={a.id}
                    aria-hidden
                    className={cn(
                      "ring-surface size-2 rounded-full ring-1",
                      biasSide(a.newsProvider.biasRating) === "left"
                        ? "bg-[#FA2D36]"
                        : biasSide(a.newsProvider.biasRating) === "right"
                          ? "bg-[#2D7EFF]"
                          : "bg-primary/35",
                    )}
                  />
                ))}
              </span>
            )}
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
    </div>
  );
}
