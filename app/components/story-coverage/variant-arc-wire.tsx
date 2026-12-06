import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  DollarSign,
  MessageCircle,
  Search,
  X,
} from "lucide-react";
import { ProviderImage } from "~/components/provider-image";
import { PublisherArticleLink } from "~/components/publisher-article-link";
import {
  formatSlovenianShortDate,
  formatSlovenianSpan,
  formatSlovenianTime,
  formatSlovenianWeekdayDate,
} from "~/lib/date";
import { cn } from "~/lib/utils";
import { biasSide, type BiasSide } from "~/utils/biasSide";
import { groupByDay } from "~/utils/groupByDay";
import {
  formatArticleCount,
  matchesArticleQuery,
  selectKeyPicks,
} from "./helpers";
import {
  BiasDot,
  CoverageCapNotice,
  type CoverageVariantProps,
} from "./shared";

type SideFilter = "all" | BiasSide;

const SIDE_FILTERS: { key: SideFilter; label: string; dot: string | null }[] = [
  { key: "all", label: "Vsi", dot: null },
  { key: "left", label: "Leva", dot: "left" },
  { key: "center", label: "Center", dot: "center" },
  { key: "right", label: "Desna", dot: "right" },
];

export function VariantArcWire({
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
  const [side, setSide] = useState<SideFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const allDayGroups = useMemo(() => groupByDay(articles), [articles]);
  const newestDayKey = allDayGroups[0]?.dayKey ?? "";

  const [openDays, setOpenDays] = useState<Set<string>>(
    () => new Set(newestDayKey ? [newestDayKey] : []),
  );
  const [openRows, setOpenRows] = useState<Set<number>>(
    () => new Set(articles[0] ? [articles[0].id] : []),
  );

  // Keep the newest day open if the story changes on client navigation.
  useEffect(() => {
    if (!newestDayKey) return;
    setOpenDays(new Set([newestDayKey]));
    setOpenRows(new Set(articles[0] ? [articles[0].id] : []));
  }, [newestDayKey, articles]);

  // Expand the target day & row when jumping to #article-<id>.
  useEffect(() => {
    if (revealRequest.seq === 0) return;
    setSide("all");
    setSearchQuery("");
    if (revealRequest.articleId == null) {
      setOpenDays(new Set(allDayGroups.map((g) => g.dayKey)));
      return;
    }
    const day = allDayGroups.find((g) =>
      g.items.some((a) => a.id === revealRequest.articleId),
    );
    if (day) {
      setOpenDays((prev) => {
        const next = new Set(prev);
        next.add(day.dayKey);
        return next;
      });
    }
    setOpenRows((prev) => {
      const next = new Set(prev);
      next.add(revealRequest.articleId!);
      return next;
    });
  }, [revealRequest, allDayGroups]);

  const picks = useMemo(
    () => selectKeyPicks(articles, mentionCounts, bullets),
    [articles, mentionCounts, bullets],
  );

  const filteredArticles = useMemo(
    () =>
      articles.filter(
        (a) =>
          (side === "all" || biasSide(a.newsProvider.biasRating) === side) &&
          matchesArticleQuery(a, searchQuery),
      ),
    [articles, side, searchQuery],
  );

  const visibleDayGroups = useMemo(
    () => groupByDay(filteredArticles),
    [filteredArticles],
  );

  const toggleDay = (dayKey: string) => {
    setOpenDays((prev) => {
      const next = new Set(prev);
      if (next.has(dayKey)) {
        next.delete(dayKey);
      } else {
        next.add(dayKey);
        onExpand?.();
      }
      return next;
    });
  };

  const toggleRow = (articleId: number) => {
    setOpenRows((prev) => {
      const next = new Set(prev);
      if (next.has(articleId)) next.delete(articleId);
      else next.add(articleId);
      return next;
    });
  };

  return (
    <section aria-labelledby="coverage" className="min-w-0 space-y-6">
      {/* Part 1: Key Picks */}
      {picks.length > 0 && (
        <div>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="coverage"
              className="text-primary text-xl font-bold tracking-tight md:text-2xl"
            >
              Ključni članki
            </h2>
            <p className="text-primary/55 text-xs">
              Samodejni izbor iz {formatArticleCount(articles.length)}
            </p>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {picks.map(({ role, article }) => {
              const published = new Date(article.publishedAt);
              return (
                <PublisherArticleLink
                  key={`${role}-${article.id}`}
                  href={article.url}
                  articleId={article.id}
                  outletKey={article.newsProviderKey}
                  source="story"
                  storyCategory={storyCategory}
                  className="group bg-surface-light border-primary/10 hover:border-electricblue/50 hover:shadow-vidik flex flex-col gap-2 rounded-xl border p-3.5 shadow-xs transition-all"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-link text-[10.5px] font-bold tracking-wider uppercase">
                      {role}
                    </span>
                    <time
                      dateTime={article.publishedAt}
                      className="text-primary/50 text-[11px] tabular-nums"
                    >
                      {formatSlovenianShortDate(published)}{" "}
                      {formatSlovenianTime(published)}
                    </time>
                  </div>

                  <h3 className="text-primary group-hover:text-link line-clamp-2 text-sm leading-snug font-semibold text-pretty transition-colors first-letter:uppercase">
                    {article.title}
                    <ArrowUpRight className="ml-0.5 inline size-3.5 opacity-0 transition-opacity group-hover:opacity-60" />
                  </h3>

                  <div className="text-primary/60 mt-auto flex items-center gap-1.5 pt-1 text-xs">
                    <ProviderImage
                      provider={article.newsProvider}
                      className="border-primary/10 size-4 shrink-0 rounded-full border object-contain"
                    />
                    <span className="text-primary font-bold">
                      {article.newsProvider.name}
                    </span>
                    <BiasDot biasRating={article.newsProvider.biasRating} />
                    {article.isPaywalled && (
                      <span className="text-primary/45 ml-auto inline-flex items-center gap-0.5 text-[11px]">
                        <DollarSign className="size-3" />
                        Plačljiv
                      </span>
                    )}
                  </div>
                </PublisherArticleLink>
              );
            })}
          </div>
        </div>
      )}

      {/* Part 2: Collapsible Day Chapters + Dense Wire */}
      <div>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-primary text-lg font-bold tracking-tight">
              Vse objave po dnevih
            </h3>
            <p className="text-primary/60 mt-0.5 text-xs">
              {formatSlovenianSpan(oldestDate, newestDate)} · klikni vrstico za
              povzetek
            </p>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div
              role="tablist"
              aria-label="Filtriraj po pristranskosti"
              className="bg-primary/[0.06] inline-flex rounded-lg p-1"
            >
              {SIDE_FILTERS.map(({ key, label, dot }) => {
                const active = side === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSide(key)}
                    className={cn(
                      "flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold transition-colors",
                      active
                        ? "bg-surface-light text-primary shadow-xs"
                        : "text-primary/60 hover:text-primary",
                    )}
                  >
                    {dot && <BiasDot biasRating={dot} />}
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="bg-surface-light border-primary/10 flex min-w-[150px] flex-1 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 sm:max-w-[180px] sm:flex-none">
              <Search className="text-primary/45 size-3.5 shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Išči v časovnici …"
                className="text-primary placeholder:text-primary/45 min-w-0 flex-1 bg-transparent text-xs focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Počisti iskanje"
                  className="text-primary/50 hover:text-primary"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {visibleDayGroups.length === 0 ? (
          <div className="bg-surface-light border-primary/10 text-primary/55 rounded-xl border p-6 text-center text-sm">
            Ni člankov, ki bi ustrezali izbranemu filtru.
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleDayGroups.map((group) => {
              const isOpen =
                openDays.has(group.dayKey) || searchQuery.trim().length > 0;
              const left = group.items.filter(
                (i) => biasSide(i.newsProvider.biasRating) === "left",
              ).length;
              const center = group.items.filter(
                (i) => biasSide(i.newsProvider.biasRating) === "center",
              ).length;
              const right = group.items.filter(
                (i) => biasSide(i.newsProvider.biasRating) === "right",
              ).length;
              const uniqueProviders = Array.from(
                new Map(
                  group.items.map((i) => [i.newsProviderKey, i.newsProvider]),
                ).values(),
              );
              const shownLogos = uniqueProviders.slice(0, 5);
              const extraLogos = uniqueProviders.length - shownLogos.length;

              return (
                <div
                  key={group.dayKey}
                  className="bg-surface-light border-primary/10 overflow-hidden rounded-xl border shadow-xs"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleDay(group.dayKey)}
                    className="hover:bg-primary/[0.03] flex w-full items-center gap-2.5 px-3.5 py-3 text-left transition-colors"
                  >
                    {isOpen ? (
                      <ChevronDown className="text-primary/55 size-4 shrink-0" />
                    ) : (
                      <ChevronRight className="text-primary/55 size-4 shrink-0" />
                    )}
                    <span className="text-primary text-sm font-bold first-letter:uppercase">
                      {formatSlovenianWeekdayDate(group.date)}
                    </span>
                    <span className="text-primary/50 text-xs tabular-nums">
                      {formatArticleCount(group.items.length)}
                    </span>

                    {left + center + right > 0 && (
                      <div
                        aria-hidden
                        className="hidden h-1.5 w-16 shrink-0 gap-px overflow-hidden rounded-full sm:flex"
                      >
                        {left > 0 && (
                          <div
                            className="bg-[#FA2D36]"
                            style={{ flex: left }}
                          />
                        )}
                        {center > 0 && (
                          <div
                            className="bg-primary/30"
                            style={{ flex: center }}
                          />
                        )}
                        {right > 0 && (
                          <div
                            className="bg-[#2D7EFF]"
                            style={{ flex: right }}
                          />
                        )}
                      </div>
                    )}

                    <div className="ml-auto flex items-center">
                      {shownLogos.map((provider) => (
                        <ProviderImage
                          key={provider.key}
                          provider={provider}
                          className="border-surface-light bg-surface-light -ml-1.5 size-5 rounded-full border object-contain first:ml-0"
                        />
                      ))}
                      {extraLogos > 0 && (
                        <span className="border-surface-light bg-primary/10 text-primary/70 -ml-1.5 flex size-5 items-center justify-center rounded-full border text-[9px] font-bold tabular-nums">
                          +{extraLogos}
                        </span>
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <ol className="border-primary/10 divide-primary/10 divide-y border-t">
                      {group.items.map((article) => {
                        const rowOpen = openRows.has(article.id);
                        const published = new Date(article.publishedAt);
                        const mentions = mentionCounts.get(article.id) ?? 0;

                        return (
                          <li
                            key={article.id}
                            id={`article-${article.id}`}
                            className="target:ring-electricblue/60 scroll-mt-24 target:ring-2 target:ring-inset xl:scroll-mt-36"
                          >
                            <button
                              type="button"
                              aria-expanded={rowOpen}
                              onClick={() => toggleRow(article.id)}
                              className="hover:bg-primary/[0.03] grid w-full grid-cols-[38px_10px_minmax(0,1fr)_auto] items-center gap-2 px-3.5 py-2.5 text-left transition-colors sm:grid-cols-[40px_10px_116px_minmax(0,1fr)_auto]"
                            >
                              <time
                                dateTime={article.publishedAt}
                                className="text-primary/50 text-xs tabular-nums"
                              >
                                {formatSlovenianTime(published)}
                              </time>
                              <BiasDot
                                biasRating={article.newsProvider.biasRating}
                              />
                              <span className="text-primary hidden items-center gap-1.5 truncate text-xs font-semibold sm:flex">
                                <ProviderImage
                                  provider={article.newsProvider}
                                  className="border-primary/10 size-4 shrink-0 rounded-full border object-contain"
                                />
                                <span className="truncate">
                                  {article.newsProvider.name}
                                </span>
                              </span>
                              <span
                                className={cn(
                                  "text-primary block min-w-0 text-[13px] leading-snug first-letter:uppercase",
                                  rowOpen
                                    ? "font-semibold text-pretty"
                                    : "truncate font-medium",
                                )}
                              >
                                {article.title}
                              </span>
                              <span className="text-primary/50 flex items-center justify-end gap-1.5 text-[11px] tabular-nums">
                                {mentions > 0 && (
                                  <span className="inline-flex items-center gap-0.5">
                                    <MessageCircle className="size-3" />
                                    {mentions}
                                  </span>
                                )}
                                {article.isPaywalled && (
                                  <DollarSign className="size-3" />
                                )}
                                <ChevronDown
                                  className={cn(
                                    "size-3.5 transition-transform",
                                    rowOpen && "rotate-180",
                                  )}
                                />
                              </span>
                            </button>

                            {rowOpen && (
                              <div className="border-primary/10 bg-primary/[0.025] border-t px-3.5 py-2.5 sm:pl-[66px]">
                                <div className="text-primary/65 mb-1.5 flex items-center gap-1.5 text-xs font-semibold sm:hidden">
                                  <ProviderImage
                                    provider={article.newsProvider}
                                    className="border-primary/10 size-4 rounded-full border object-contain"
                                  />
                                  {article.newsProvider.name}
                                </div>
                                {article.summary && (
                                  <p className="text-primary/70 mb-2 text-xs leading-relaxed text-pretty">
                                    {article.summary}
                                  </p>
                                )}
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                                  <PublisherArticleLink
                                    href={article.url}
                                    articleId={article.id}
                                    outletKey={article.newsProviderKey}
                                    source="story"
                                    storyCategory={storyCategory}
                                    className="text-link inline-flex items-center gap-1 font-semibold hover:underline"
                                  >
                                    Odpri članek na {article.newsProvider.name}
                                    <ArrowUpRight className="size-3.5" />
                                  </PublisherArticleLink>
                                  {article.author && (
                                    <span className="text-primary/45 truncate">
                                      {article.author}
                                    </span>
                                  )}
                                </div>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <CoverageCapNotice shown={articles.length} total={totalArticleCount} />
    </section>
  );
}
