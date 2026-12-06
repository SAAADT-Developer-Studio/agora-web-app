import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, DollarSign, MessageCircle, Search, X } from "lucide-react";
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
import {
  formatArticleCount,
  matchesArticleQuery,
  orderByOutletDiversity,
} from "./helpers";
import {
  BiasDot,
  CoverageCapNotice,
  type CoverageVariantProps,
} from "./shared";

const INITIAL_PER_COLUMN = 3;

const COLUMNS: {
  key: BiasSide;
  label: string;
  dotRating: string;
  accentClass: string;
}[] = [
  {
    key: "left",
    label: "Leva",
    dotRating: "left",
    accentClass: "bg-[#FA2D36]",
  },
  {
    key: "center",
    label: "Center",
    dotRating: "center",
    accentClass: "bg-primary/30",
  },
  {
    key: "right",
    label: "Desna",
    dotRating: "right",
    accentClass: "bg-[#2D7EFF]",
  },
];

export function VariantSpectrum({
  articles,
  totalArticleCount,
  storyCategory,
  bullets,
  mentionCounts,
  oldestDate,
  newestDate,
  revealRequest,
  onExpand,
}: CoverageVariantProps) {
  const [viewMode, setViewMode] = useState<"matrix" | "archive">("matrix");
  const [mobileSide, setMobileSide] = useState<BiasSide>("left");
  const [expandedCols, setExpandedCols] = useState<Record<BiasSide, boolean>>({
    left: false,
    center: false,
    right: false,
  });
  const [activeBulletIndex, setActiveBulletIndex] = useState<number | null>(
    null,
  );
  const [searchQuery, setSearchQuery] = useState("");

  const { bySide, unrated } = useMemo(() => {
    const grouped: Record<BiasSide, StoryArticle[]> = {
      left: [],
      center: [],
      right: [],
    };
    const other: StoryArticle[] = [];
    for (const article of articles) {
      const side = biasSide(article.newsProvider.biasRating);
      if (side) grouped[side].push(article);
      else other.push(article);
    }
    return {
      bySide: {
        left: orderByOutletDiversity(grouped.left),
        center: orderByOutletDiversity(grouped.center),
        right: orderByOutletDiversity(grouped.right),
      },
      unrated: other,
    };
  }, [articles]);

  // Default mobile tab to a populated side if left is empty.
  useEffect(() => {
    if (bySide[mobileSide].length > 0) return;
    const populated = COLUMNS.find((c) => bySide[c.key].length > 0);
    if (populated) setMobileSide(populated.key);
  }, [bySide, mobileSide]);

  // Expand and switch side when the reader clicks a bullet/carousel link.
  useEffect(() => {
    if (revealRequest.seq === 0) return;
    setActiveBulletIndex(null);
    setSearchQuery("");
    if (revealRequest.articleId == null) {
      setExpandedCols({ left: true, center: true, right: true });
      return;
    }
    const target = articles.find((a) => a.id === revealRequest.articleId);
    if (!target) return;
    const side = biasSide(target.newsProvider.biasRating);
    if (side) {
      setViewMode("matrix");
      setMobileSide(side);
      setExpandedCols((prev) => ({ ...prev, [side]: true }));
    } else {
      setViewMode("archive");
    }
  }, [revealRequest, articles]);

  const citedIds = useMemo(() => {
    if (activeBulletIndex === null) return null;
    const bullet = bullets[activeBulletIndex];
    if (!bullet || bullet.articleIds.length === 0) return null;
    return new Set(bullet.articleIds);
  }, [activeBulletIndex, bullets]);

  const selectBullet = (index: number) => {
    const next = activeBulletIndex === index ? null : index;
    setActiveBulletIndex(next);
    if (next !== null) {
      const bullet = bullets[next];
      const cited = new Set(bullet?.articleIds ?? []);
      setExpandedCols((prev) => {
        const updated = { ...prev };
        for (const col of COLUMNS) {
          if (bySide[col.key].slice(INITIAL_PER_COLUMN).some((a) => cited.has(a.id))) {
            updated[col.key] = true;
          }
        }
        return updated;
      });
    }
  };

  const archiveFiltered = useMemo(
    () => articles.filter((a) => matchesArticleQuery(a, searchQuery)),
    [articles, searchQuery],
  );

  const usableBullets = useMemo(
    () =>
      bullets
        .map((bullet, index) => ({ bullet, index }))
        .filter(({ bullet }) => bullet.articleIds.length > 0),
    [bullets],
  );

  return (
    <section aria-labelledby="coverage" className="min-w-0">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 md:mb-5">
        <div>
          <h2
            id="coverage"
            className="text-primary text-xl font-bold tracking-tight md:text-2xl"
          >
            Kako poročajo po spektru
          </h2>
          <p className="text-primary/60 mt-1 text-sm">
            {formatSlovenianSpan(oldestDate, newestDate)} · najprej po en članek
            na medij
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Način prikaza"
          className="bg-primary/[0.06] inline-flex rounded-lg p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "matrix"}
            onClick={() => setViewMode("matrix")}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
              viewMode === "matrix"
                ? "bg-surface-light text-primary shadow-xs"
                : "text-primary/60 hover:text-primary",
            )}
          >
            3 stolpci
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "archive"}
            onClick={() => setViewMode("archive")}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
              viewMode === "archive"
                ? "bg-surface-light text-primary shadow-xs"
                : "text-primary/60 hover:text-primary",
            )}
          >
            Seznam ({articles.length})
          </button>
        </div>
      </div>

      {viewMode === "matrix" && usableBullets.length > 0 && (
        <div className="bg-surface-light border-primary/10 mb-4 rounded-xl border p-3 shadow-xs">
          <div className="text-primary/55 mb-2 flex items-center justify-between gap-2 text-[11px] font-bold tracking-wider uppercase">
            <span>Označi vire iz povzetka</span>
            {activeBulletIndex !== null && (
              <button
                type="button"
                onClick={() => setActiveBulletIndex(null)}
                className="text-link inline-flex items-center gap-1 font-semibold normal-case tracking-normal hover:underline"
              >
                <X className="size-3" />
                Počisti
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {usableBullets.map(({ bullet, index }) => {
              const active = activeBulletIndex === index;
              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => selectBullet(index)}
                  className={cn(
                    "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-left text-xs transition-colors",
                    active
                      ? "border-electricblue bg-electricblue/12 text-primary font-semibold"
                      : "border-primary/10 bg-primary/[0.03] text-primary/75 hover:border-electricblue/45 hover:text-primary",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tabular-nums",
                      active
                        ? "bg-electricblue text-white"
                        : "bg-surface-light border-primary/15 text-primary/70 border",
                    )}
                  >
                    {index + 1}
                  </span>
                  <span className="truncate">{bullet.text}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {viewMode === "matrix" ? (
        <>
          {/* Mobile side selector */}
          <div
            role="tablist"
            aria-label="Izberi politično stran"
            className="bg-primary/[0.06] mb-3 grid grid-cols-3 rounded-lg p-1 md:hidden"
          >
            {COLUMNS.map((col) => {
              const count = bySide[col.key].length;
              const active = mobileSide === col.key;
              return (
                <button
                  key={col.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMobileSide(col.key)}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors",
                    active
                      ? "bg-surface-light text-primary shadow-xs"
                      : "text-primary/60 hover:text-primary",
                  )}
                >
                  <BiasDot biasRating={col.dotRating} />
                  {col.label}
                  <span className="text-primary/45 tabular-nums">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="grid items-stretch gap-3 md:grid-cols-3">
            {COLUMNS.map((col) => {
              const items = bySide[col.key];
              const isExpanded = expandedCols[col.key];
              const visible = isExpanded
                ? items
                : items.slice(0, INITIAL_PER_COLUMN);
              const hiddenCount = items.length - visible.length;
              const outletCount = new Set(items.map((a) => a.newsProviderKey))
                .size;

              return (
                <div
                  key={col.key}
                  className={cn(
                    "bg-surface-light border-primary/10 flex min-w-0 flex-col overflow-hidden rounded-xl border shadow-xs",
                    mobileSide !== col.key && "hidden md:flex",
                  )}
                >
                  <div className={cn("h-1 w-full shrink-0", col.accentClass)} />
                  <div className="border-primary/10 flex items-baseline justify-between gap-2 border-b px-3 py-2.5">
                    <div className="text-primary flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase">
                      <BiasDot biasRating={col.dotRating} />
                      {col.label}
                    </div>
                    <span className="text-primary/50 text-[11px] tabular-nums">
                      {items.length} čl. · {outletCount} med.
                    </span>
                  </div>

                  {items.length === 0 ? (
                    <div className="text-primary/50 flex flex-1 flex-col items-center justify-center px-4 py-8 text-center text-xs leading-relaxed">
                      Ta stran o zgodbi za zdaj ne poroča.
                    </div>
                  ) : (
                    <ol className="divide-primary/10 flex flex-1 flex-col divide-y">
                      {visible.map((article, idx) => {
                        const published = new Date(article.publishedAt);
                        const mentions = mentionCounts.get(article.id) ?? 0;
                        const isCited = citedIds?.has(article.id) ?? false;
                        const isDimmed = citedIds !== null && !isCited;

                        return (
                          <li key={article.id}>
                            <PublisherArticleLink
                              id={`article-${article.id}`}
                              href={article.url}
                              articleId={article.id}
                              outletKey={article.newsProviderKey}
                              source="story"
                              storyCategory={storyCategory}
                              className={cn(
                                "group hover:bg-primary/[0.03] target:ring-electricblue/60 block scroll-mt-24 px-3 py-3 transition-all target:ring-2 target:ring-inset xl:scroll-mt-36",
                                isCited &&
                                  "bg-electricblue/[0.08] shadow-[inset_3px_0_0_var(--color-electricblue)]",
                                isDimmed && "opacity-35",
                              )}
                            >
                              <div className="text-primary/55 mb-1.5 flex items-center gap-1.5 text-[11px]">
                                <ProviderImage
                                  provider={article.newsProvider}
                                  className="border-primary/10 size-4 shrink-0 rounded-full border object-contain"
                                />
                                <span className="text-primary truncate font-bold">
                                  {article.newsProvider.name}
                                </span>
                                <time
                                  dateTime={article.publishedAt}
                                  className="ml-auto shrink-0 text-[10.5px] tabular-nums"
                                >
                                  {formatSlovenianShortDate(published)}{" "}
                                  {formatSlovenianTime(published)}
                                </time>
                              </div>

                              <h3 className="text-primary group-hover:text-link line-clamp-3 text-[13.5px] leading-snug font-semibold text-pretty transition-colors first-letter:uppercase">
                                {article.title}
                                <ArrowUpRight className="ml-0.5 inline size-3.5 opacity-0 transition-opacity group-hover:opacity-60" />
                              </h3>

                              {(idx === 0 || isCited) && article.summary && (
                                <p className="text-primary/60 mt-1 line-clamp-2 text-xs leading-relaxed text-pretty">
                                  {article.summary}
                                </p>
                              )}

                              {(article.isPaywalled ||
                                mentions > 0 ||
                                isCited) && (
                                <div className="text-primary/55 mt-1.5 flex flex-wrap items-center gap-2 text-[10.5px]">
                                  {isCited && (
                                    <span className="text-link font-semibold">
                                      Vir točke {(activeBulletIndex ?? 0) + 1}
                                    </span>
                                  )}
                                  {article.isPaywalled && (
                                    <span className="border-primary/15 inline-flex items-center gap-0.5 rounded border px-1 py-px text-[10px] font-medium">
                                      <DollarSign className="size-2.5" />
                                      Plačljiv
                                    </span>
                                  )}
                                  {mentions > 0 && (
                                    <span className="inline-flex items-center gap-0.5 tabular-nums">
                                      <MessageCircle className="size-3" />
                                      {mentions}
                                    </span>
                                  )}
                                </div>
                              )}
                            </PublisherArticleLink>
                          </li>
                        );
                      })}
                    </ol>
                  )}

                  {items.length > INITIAL_PER_COLUMN && (
                    <button
                      type="button"
                      onClick={() => {
                        const opening = !isExpanded;
                        setExpandedCols((prev) => ({
                          ...prev,
                          [col.key]: opening,
                        }));
                        if (opening) onExpand?.();
                      }}
                      className="border-primary/10 bg-primary/[0.03] hover:bg-primary/[0.06] text-link mt-auto border-t px-3 py-2 text-xs font-semibold transition-colors"
                    >
                      {isExpanded
                        ? "Pokaži manj"
                        : `+ Pokaži še ${formatArticleCount(hiddenCount)}`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {unrated.length > 0 && (
            <div className="bg-surface-light border-primary/10 mt-3 rounded-xl border p-3 shadow-xs">
              <div className="text-primary/55 mb-2 text-[11px] font-bold tracking-wider uppercase">
                Neocenjeni viri ({unrated.length})
              </div>
              <ul className="divide-primary/10 divide-y">
                {unrated.map((article) => {
                  const published = new Date(article.publishedAt);
                  return (
                    <li key={article.id}>
                      <PublisherArticleLink
                        id={`article-${article.id}`}
                        href={article.url}
                        articleId={article.id}
                        outletKey={article.newsProviderKey}
                        source="story"
                        storyCategory={storyCategory}
                        className="group hover:bg-primary/[0.03] flex items-center gap-2.5 py-2 text-xs transition-colors"
                      >
                        <ProviderImage
                          provider={article.newsProvider}
                          className="border-primary/10 size-4 shrink-0 rounded-full border object-contain"
                        />
                        <span className="text-primary shrink-0 font-semibold">
                          {article.newsProvider.name}
                        </span>
                        <span className="text-primary/85 group-hover:text-link block min-w-0 flex-1 truncate first-letter:uppercase">
                          {article.title}
                        </span>
                        <time
                          dateTime={article.publishedAt}
                          className="text-primary/45 shrink-0 tabular-nums"
                        >
                          {formatSlovenianShortDate(published)}{" "}
                          {formatSlovenianTime(published)}
                        </time>
                      </PublisherArticleLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      ) : (
        <div className="bg-surface-light border-primary/10 overflow-hidden rounded-xl border shadow-xs">
          <div className="border-primary/10 flex items-center gap-2 border-b px-3 py-2.5">
            <Search className="text-primary/45 size-4 shrink-0" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Išči po naslovu ali mediju …"
              className="text-primary placeholder:text-primary/45 min-w-0 flex-1 bg-transparent text-sm focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Počisti iskanje"
                className="text-primary/50 hover:text-primary"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
          {archiveFiltered.length === 0 ? (
            <p className="text-primary/55 px-4 py-6 text-center text-sm">
              Ni člankov, ki bi ustrezali iskanju.
            </p>
          ) : (
            <ol className="divide-primary/10 divide-y">
              {archiveFiltered.map((article) => {
                const published = new Date(article.publishedAt);
                return (
                  <li key={article.id}>
                    <PublisherArticleLink
                      id={`article-${article.id}`}
                      href={article.url}
                      articleId={article.id}
                      outletKey={article.newsProviderKey}
                      source="story"
                      storyCategory={storyCategory}
                      className="group hover:bg-primary/[0.03] grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1 px-3 py-2.5 text-xs transition-colors sm:grid-cols-[88px_10px_124px_minmax(0,1fr)]"
                    >
                      <time
                        dateTime={article.publishedAt}
                        className="text-primary/50 tabular-nums"
                      >
                        {formatSlovenianShortDate(published)}{" "}
                        {formatSlovenianTime(published)}
                      </time>
                      <BiasDot biasRating={article.newsProvider.biasRating} />
                      <span className="text-primary hidden items-center gap-1.5 truncate font-semibold sm:flex">
                        <ProviderImage
                          provider={article.newsProvider}
                          className="border-primary/10 size-4 shrink-0 rounded-full border object-contain"
                        />
                        <span className="truncate">
                          {article.newsProvider.name}
                        </span>
                      </span>
                      <span className="text-primary group-hover:text-link col-span-3 block truncate text-sm font-medium first-letter:uppercase sm:col-span-1 sm:text-xs">
                        {article.title}
                      </span>
                    </PublisherArticleLink>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}

      <CoverageCapNotice shown={articles.length} total={totalArticleCount} />
    </section>
  );
}
