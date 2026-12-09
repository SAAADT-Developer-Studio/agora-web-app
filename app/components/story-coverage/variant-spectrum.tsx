import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, DollarSign } from "lucide-react";
import { ProviderImage } from "~/components/provider-image";
import { PublisherArticleLink } from "~/components/publisher-article-link";
import type { StoryArticle } from "~/components/story-page";
import {
  formatSlovenianShortDate,
  formatSlovenianSpan,
  formatSlovenianTime,
} from "~/lib/date";
import { cn } from "~/lib/utils";
import { biasSide, type BiasSide } from "~/utils/biasSide";
import { formatArticleCount, orderByOutletDiversity } from "./helpers";
import {
  BiasDot,
  CoverageCapNotice,
  QuietBiasFilter,
  type CoverageVariantProps,
  type SideFilter,
} from "./shared";

const SIDES: { key: BiasSide; label: string; dotRating: string }[] = [
  { key: "left", label: "Leva", dotRating: "left" },
  { key: "center", label: "Center", dotRating: "center" },
  { key: "right", label: "Desna", dotRating: "right" },
];

const MORE_STEP = 10;

/**
 * Version A — Po straneh (Editorial Perspective Lead)
 *
 * Instead of squeezing 3 narrow columns or dumping 60 cards, leads with one
 * spacious, readable representative article from each side of the spectrum
 * (Leva, Center, Desna). Readers can expand any single side or browse the
 * full list below without visual clutter.
 */
export function VariantSpectrum({
  articles,
  totalArticleCount,
  storyCategory,
  oldestDate,
  newestDate,
  revealRequest,
  onExpand,
}: CoverageVariantProps) {
  const [expandedSide, setExpandedSide] = useState<BiasSide | null>(null);
  const [showFullList, setShowFullList] = useState(false);
  const [listSide, setListSide] = useState<SideFilter>("all");
  const [visibleCount, setVisibleCount] = useState(MORE_STEP);

  const bySide = useMemo(() => {
    const grouped: Record<BiasSide, StoryArticle[]> = {
      left: [],
      center: [],
      right: [],
    };
    for (const article of articles) {
      const side = biasSide(article.newsProvider.biasRating);
      if (side) grouped[side].push(article);
    }
    return {
      left: orderByOutletDiversity(grouped.left),
      center: orderByOutletDiversity(grouped.center),
      right: orderByOutletDiversity(grouped.right),
    };
  }, [articles]);

  const counts = useMemo(() => {
    const map = new Map<SideFilter, number>([["all", articles.length]]);
    map.set("left", bySide.left.length);
    map.set("center", bySide.center.length);
    map.set("right", bySide.right.length);
    return map;
  }, [articles.length, bySide]);

  useEffect(() => {
    if (revealRequest.seq === 0) return;
    setShowFullList(true);
    setListSide("all");
    setVisibleCount(articles.length);
  }, [revealRequest, articles.length]);

  const filteredList = useMemo(
    () =>
      listSide === "all"
        ? articles
        : articles.filter(
            (a) => biasSide(a.newsProvider.biasRating) === listSide,
          ),
    [articles, listSide],
  );

  const visibleList = filteredList.slice(0, visibleCount);
  const remainingInList = filteredList.length - visibleList.length;

  return (
    <section aria-labelledby="coverage" className="min-w-0">
      <header className="mb-7">
        <h2
          id="coverage"
          className="text-primary text-xl font-bold tracking-tight md:text-2xl"
        >
          Kako so poročali mediji
        </h2>
        <p className="text-primary/60 mt-1.5 text-sm">
          Po en izbran članek z vsake strani spektra ·{" "}
          {formatSlovenianSpan(oldestDate, newestDate)}
        </p>
      </header>

      {/* Three calm, full-width editorial leads — one per political side */}
      <div className="divide-primary/10 border-primary/10 divide-y border-y">
        {SIDES.map(({ key, label, dotRating }) => {
          const items = bySide[key];
          const lead = items[0];
          const extras = items.slice(1);
          const isOpen = expandedSide === key;

          return (
            <div key={key} className="py-6 first:pt-5 last:pb-5">
              <div className="mb-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <BiasDot biasRating={dotRating} className="size-2.5" />
                  <span className="text-primary text-sm font-bold">
                    {label}
                  </span>
                  <span className="text-primary/45 text-xs tabular-nums">
                    {formatArticleCount(items.length)}
                  </span>
                </div>

                {extras.length > 0 && (
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => {
                      const opening = !isOpen;
                      setExpandedSide(opening ? key : null);
                      if (opening) onExpand?.();
                    }}
                    className="text-link text-xs font-semibold hover:underline"
                  >
                    {isOpen
                      ? "Skrij ostale"
                      : `Še ${formatArticleCount(extras.length)}`}
                  </button>
                )}
              </div>

              {lead ? (
                <EditorialLeadRow
                  article={lead}
                  storyCategory={storyCategory}
                  includeId={!showFullList}
                />
              ) : (
                <p className="text-primary/50 text-sm">
                  Ta stran o zgodbi za zdaj ne poroča.
                </p>
              )}

              {isOpen && extras.length > 0 && (
                <ol className="border-primary/10 mt-5 space-y-4 border-l pl-4 sm:pl-5">
                  {extras.map((article) => {
                    const published = new Date(article.publishedAt);
                    return (
                      <li key={article.id}>
                        <PublisherArticleLink
                          id={!showFullList ? `article-${article.id}` : undefined}
                          href={article.url}
                          articleId={article.id}
                          outletKey={article.newsProviderKey}
                          source="story"
                          storyCategory={storyCategory}
                          className="group target:ring-electricblue/60 block scroll-mt-24 rounded-md target:ring-2 xl:scroll-mt-36"
                        >
                          <div className="text-primary/55 mb-1 flex items-center gap-2 text-xs">
                            <ProviderImage
                              provider={article.newsProvider}
                              className="border-primary/10 size-4 rounded-full border object-contain"
                            />
                            <span className="text-primary font-semibold">
                              {article.newsProvider.name}
                            </span>
                            <time
                              dateTime={article.publishedAt}
                              className="tabular-nums"
                            >
                              {formatSlovenianShortDate(published)},{" "}
                              {formatSlovenianTime(published)}
                            </time>
                            {article.isPaywalled && (
                              <DollarSign
                                className="size-3.5"
                                aria-label="Plačljiv članek"
                              />
                            )}
                          </div>
                          <span className="text-primary group-hover:text-link block text-[15px] leading-snug font-semibold text-pretty transition-colors first-letter:uppercase">
                            {article.title}
                            <ArrowUpRight className="ml-1 inline size-3.5 opacity-0 transition-opacity group-hover:opacity-60" />
                          </span>
                        </PublisherArticleLink>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          );
        })}
      </div>

      {/* Progressive disclosure for the full chronological list */}
      <div className="mt-8">
        {!showFullList ? (
          <button
            type="button"
            onClick={() => {
              setShowFullList(true);
              onExpand?.();
            }}
            className="border-primary/15 text-primary hover:bg-primary/[0.04] w-full rounded-xl border py-3 text-sm font-semibold transition-colors"
          >
            Prikaži vse članke ({articles.length})
          </button>
        ) : (
          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-primary text-base font-bold">
                Vsi članki ({filteredList.length})
              </h3>
              <QuietBiasFilter
                value={listSide}
                onChange={(next) => {
                  setListSide(next);
                  setVisibleCount(MORE_STEP);
                }}
                counts={counts}
              />
            </div>

            <ol className="divide-primary/10 divide-y">
              {visibleList.map((article) => {
                const published = new Date(article.publishedAt);
                return (
                  <li key={article.id} className="py-4 first:pt-2">
                    <PublisherArticleLink
                      id={`article-${article.id}`}
                      href={article.url}
                      articleId={article.id}
                      outletKey={article.newsProviderKey}
                      source="story"
                      storyCategory={storyCategory}
                      className="group target:ring-electricblue/60 block scroll-mt-24 rounded-md target:ring-2 xl:scroll-mt-36"
                    >
                      <div className="text-primary/55 mb-1.5 flex items-center gap-2 text-xs">
                        <ProviderImage
                          provider={article.newsProvider}
                          className="border-primary/10 size-4 rounded-full border object-contain"
                        />
                        <span className="text-primary font-semibold">
                          {article.newsProvider.name}
                        </span>
                        <BiasDot biasRating={article.newsProvider.biasRating} />
                        <time
                          dateTime={article.publishedAt}
                          className="tabular-nums"
                        >
                          {formatSlovenianShortDate(published)},{" "}
                          {formatSlovenianTime(published)}
                        </time>
                        {article.isPaywalled && (
                          <DollarSign
                            className="size-3.5"
                            aria-label="Plačljiv članek"
                          />
                        )}
                      </div>
                      <span className="text-primary group-hover:text-link block text-base leading-snug font-semibold text-pretty transition-colors first-letter:uppercase">
                        {article.title}
                        <ArrowUpRight className="ml-1 inline size-4 opacity-0 transition-opacity group-hover:opacity-60" />
                      </span>
                    </PublisherArticleLink>
                  </li>
                );
              })}
            </ol>

            {remainingInList > 0 && (
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + MORE_STEP)}
                className="border-primary/15 text-primary hover:bg-primary/[0.04] mt-4 w-full rounded-xl border py-2.5 text-sm font-semibold transition-colors"
              >
                Naloži še {Math.min(MORE_STEP, remainingInList)} člankov
              </button>
            )}
          </div>
        )}
      </div>

      <CoverageCapNotice shown={articles.length} total={totalArticleCount} />
    </section>
  );
}

function EditorialLeadRow({
  article,
  storyCategory,
  includeId,
}: {
  article: StoryArticle;
  storyCategory: string | null;
  includeId: boolean;
}) {
  const published = new Date(article.publishedAt);
  const image = article.imageUrls?.find(
    (url) => !url.toLowerCase().endsWith(".mp4"),
  );

  return (
    <PublisherArticleLink
      id={includeId ? `article-${article.id}` : undefined}
      href={article.url}
      articleId={article.id}
      outletKey={article.newsProviderKey}
      source="story"
      storyCategory={storyCategory}
      className="group target:ring-electricblue/60 flex scroll-mt-24 gap-5 rounded-lg target:ring-2 xl:scroll-mt-36"
    >
      <div className="min-w-0 flex-1">
        <div className="text-primary/55 mb-2 flex flex-wrap items-center gap-2 text-xs">
          <ProviderImage
            provider={article.newsProvider}
            className="border-primary/10 size-5 rounded-full border object-contain"
          />
          <span className="text-primary font-bold">
            {article.newsProvider.name}
          </span>
          <time dateTime={article.publishedAt} className="tabular-nums">
            {formatSlovenianShortDate(published)},{" "}
            {formatSlovenianTime(published)}
          </time>
          {article.isPaywalled && (
            <DollarSign className="size-3.5" aria-label="Plačljiv članek" />
          )}
        </div>

        <h3 className="text-primary group-hover:text-link text-base leading-snug font-semibold text-pretty transition-colors first-letter:uppercase md:text-lg">
          {article.title}
          <ArrowUpRight className="ml-1 inline size-4 opacity-0 transition-opacity group-hover:opacity-60" />
        </h3>

        {article.summary && (
          <p className="text-primary/65 mt-2 line-clamp-2 max-w-[65ch] text-sm leading-relaxed text-pretty">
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
  );
}
