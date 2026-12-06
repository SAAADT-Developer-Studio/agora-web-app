import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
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
} from "~/lib/date";
import { cn } from "~/lib/utils";
import { biasKeyToColor } from "~/utils/biasKeyToColor";
import { biasKeyToLabel } from "~/utils/biasKeyToLabel";
import { type BiasSide } from "~/utils/biasSide";
import {
  formatArticleCount,
  formatOlderCount,
  formatOutletCount,
  groupArticlesByOutlet,
  matchesArticleQuery,
  type OutletSortMode,
} from "./helpers";
import {
  BiasDot,
  CoverageCapNotice,
  type CoverageVariantProps,
} from "./shared";

type SideFilter = "all" | BiasSide;

const INITIAL_OUTLETS = 8;

const SIDE_FILTERS: { key: SideFilter; label: string; dot: string | null }[] = [
  { key: "all", label: "Vsi", dot: null },
  { key: "left", label: "Leva", dot: "left" },
  { key: "center", label: "Center", dot: "center" },
  { key: "right", label: "Desna", dot: "right" },
];

export function VariantByOutlet({
  articles,
  totalArticleCount,
  storyCategory,
  mentionCounts,
  oldestDate,
  newestDate,
  revealRequest,
  onExpand,
}: CoverageVariantProps) {
  const [side, setSide] = useState<SideFilter>("all");
  const [sortMode, setSortMode] = useState<OutletSortMode>("recent");
  const [searchQuery, setSearchQuery] = useState("");
  const [showAllOutlets, setShowAllOutlets] = useState(false);
  const [expandedOutlets, setExpandedOutlets] = useState<Set<string>>(
    () => new Set(),
  );

  const allGroups = useMemo(
    () => groupArticlesByOutlet(articles, sortMode),
    [articles, sortMode],
  );

  const sideCounts = useMemo(() => {
    const counts = new Map<SideFilter, number>([["all", allGroups.length]]);
    for (const group of allGroups) {
      if (group.side) {
        counts.set(group.side, (counts.get(group.side) ?? 0) + 1);
      }
    }
    return counts;
  }, [allGroups]);

  // Expand the target outlet whenever the reader follows a bullet/carousel anchor.
  useEffect(() => {
    if (revealRequest.seq === 0) return;
    setSide("all");
    setSearchQuery("");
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

  const filteredGroups = useMemo(() => {
    return allGroups
      .filter((g) => side === "all" || g.side === side)
      .filter((g) => {
        if (!searchQuery.trim()) return true;
        return g.articles.some((a) => matchesArticleQuery(a, searchQuery));
      });
  }, [allGroups, side, searchQuery]);

  const limit =
    showAllOutlets || side !== "all" || searchQuery.trim().length > 0
      ? filteredGroups.length
      : INITIAL_OUTLETS;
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
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 md:mb-5">
        <div>
          <h2
            id="coverage"
            className="text-primary text-xl font-bold tracking-tight md:text-2xl"
          >
            Poročanje po medijih
          </h2>
          <p className="text-primary/60 mt-1 text-sm">
            {formatSlovenianSpan(oldestDate, newestDate)} ·{" "}
            {formatArticleCount(articles.length)} združenih v{" "}
            {formatOutletCount(allGroups.length)}
          </p>
        </div>
      </div>

      {/* Filter + search + sort bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <div
          role="tablist"
          aria-label="Filtriraj medije po pristranskosti"
          className="bg-primary/[0.06] grid w-full grid-cols-4 rounded-lg p-1 sm:flex sm:w-auto"
        >
          {SIDE_FILTERS.map(({ key, label, dot }) => {
            const count = sideCounts.get(key) ?? 0;
            const active = side === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={count === 0}
                onClick={() => setSide(key)}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 sm:px-2.5",
                  active
                    ? "bg-surface-light text-primary shadow-xs"
                    : "text-primary/60 hover:text-primary",
                )}
              >
                {dot && <BiasDot biasRating={dot} />}
                {label}
                <span className="text-primary/40 tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex w-full flex-1 items-center justify-end gap-2 sm:w-auto sm:min-w-[220px]">
          <div className="bg-surface-light border-primary/10 flex min-w-0 flex-1 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 sm:max-w-[200px]">
            <Search className="text-primary/45 size-3.5 shrink-0" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Išči medij ali naslov …"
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

          <select
            aria-label="Razvrsti medije"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as OutletSortMode)}
            className="bg-surface-light border-primary/10 text-primary rounded-lg border px-2.5 py-1.5 text-xs font-semibold focus:outline-none"
          >
            <option value="recent">Najnovejši</option>
            <option value="count">Največ člankov</option>
            <option value="spectrum">Po spektru (L → D)</option>
          </select>
        </div>
      </div>

      {visibleGroups.length === 0 ? (
        <div className="bg-surface-light border-primary/10 text-primary/55 rounded-xl border p-6 text-center text-sm">
          Ni medijev, ki bi ustrezali izbranemu filtru.
        </div>
      ) : (
        <ol className="space-y-2.5">
          {visibleGroups.map((group) => {
            const lead = group.articles[0];
            const older = group.articles.slice(1);
            const isOpen =
              expandedOutlets.has(group.key) ||
              (searchQuery.trim().length > 0 &&
                older.some((a) => matchesArticleQuery(a, searchQuery)));
            const leadPublished = new Date(lead.publishedAt);
            const leadMentions = mentionCounts.get(lead.id) ?? 0;

            return (
              <li
                key={group.key}
                className="bg-surface-light border-primary/10 hover:border-primary/20 overflow-hidden rounded-xl border shadow-xs transition-colors"
              >
                <div className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-start sm:gap-3.5 md:p-4">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <ProviderImage
                      provider={group.provider}
                      className="border-primary/10 mt-0.5 size-8 shrink-0 rounded-full border object-contain sm:size-9"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        <span className="text-primary font-bold">
                          {group.provider.name}
                        </span>
                        {group.provider.biasRating && (
                          <span
                            className={cn(
                              "rounded-sm px-1.5 py-px text-[10px] font-semibold uppercase",
                              biasKeyToColor(group.provider.biasRating),
                            )}
                          >
                            {biasKeyToLabel(group.provider.biasRating)}
                          </span>
                        )}
                        <time
                          dateTime={lead.publishedAt}
                          className="text-primary/50 tabular-nums"
                        >
                          {formatSlovenianShortDate(leadPublished)}{" "}
                          {formatSlovenianTime(leadPublished)}
                        </time>
                        {lead.isPaywalled && (
                          <span
                            title="Članek je plačljiv"
                            className="text-primary/50 inline-flex items-center"
                          >
                            <DollarSign className="size-3.5" />
                          </span>
                        )}
                        {leadMentions > 0 && (
                          <span className="text-primary/60 inline-flex items-center gap-1 tabular-nums">
                            <MessageCircle className="size-3.5" />
                            {leadMentions}
                          </span>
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
                        <h3 className="text-primary group-hover:text-link line-clamp-2 text-[15px] leading-snug font-semibold text-pretty transition-colors first-letter:uppercase md:text-base">
                          {lead.title}
                          <ArrowUpRight className="ml-1 inline size-3.5 opacity-0 transition-opacity group-hover:opacity-60" />
                        </h3>
                        {lead.summary && (
                          <p className="text-primary/65 mt-1 line-clamp-2 text-xs leading-relaxed text-pretty sm:line-clamp-1 sm:text-sm">
                            {lead.summary}
                          </p>
                        )}
                      </PublisherArticleLink>
                    </div>
                  </div>

                  {older.length > 0 ? (
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggleOutlet(group.key)}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 self-start rounded-full border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors sm:mt-0.5",
                        isOpen
                          ? "border-electricblue bg-electricblue/10 text-link"
                          : "border-primary/15 bg-primary/[0.04] text-primary/80 hover:border-electricblue/50 hover:text-link",
                      )}
                    >
                      {isOpen
                        ? `Skrij ${older.length}`
                        : formatOlderCount(older.length)}
                      {isOpen ? (
                        <ChevronUp className="size-3.5" />
                      ) : (
                        <ChevronDown className="size-3.5" />
                      )}
                    </button>
                  ) : (
                    <span className="text-primary/45 hidden shrink-0 pt-1 text-[11px] font-medium whitespace-nowrap sm:inline">
                      1 članek
                    </span>
                  )}
                </div>

                {older.length > 0 && isOpen && (
                  <div className="border-primary/10 bg-primary/[0.025] border-t px-4 py-3 sm:pl-16">
                    <ol className="border-primary/15 space-y-2.5 border-l pl-4">
                      {older.map((item) => {
                        const published = new Date(item.publishedAt);
                        const itemMentions = mentionCounts.get(item.id) ?? 0;
                        return (
                          <li key={item.id} className="relative">
                            <span
                              aria-hidden
                              className="bg-primary/35 ring-surface-light absolute top-1.5 -left-[20px] size-2 rounded-full ring-2"
                            />
                            <PublisherArticleLink
                              id={`article-${item.id}`}
                              href={item.url}
                              articleId={item.id}
                              outletKey={item.newsProviderKey}
                              source="story"
                              storyCategory={storyCategory}
                              className="group target:ring-electricblue/60 block scroll-mt-24 rounded-md target:ring-2 xl:scroll-mt-36"
                            >
                              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                <time
                                  dateTime={item.publishedAt}
                                  className="text-primary/50 shrink-0 text-[11px] tabular-nums"
                                >
                                  {formatSlovenianShortDate(published)}{" "}
                                  {formatSlovenianTime(published)}
                                </time>
                                <span className="text-primary group-hover:text-link block min-w-0 flex-1 text-sm leading-snug font-semibold transition-colors first-letter:uppercase">
                                  {item.title}
                                  <ArrowUpRight className="ml-0.5 inline size-3.5 opacity-0 transition-opacity group-hover:opacity-60" />
                                </span>
                                {item.isPaywalled && (
                                  <DollarSign className="text-primary/45 size-3 shrink-0" />
                                )}
                                {itemMentions > 0 && (
                                  <span className="text-primary/55 inline-flex items-center gap-0.5 text-[11px] tabular-nums">
                                    <MessageCircle className="size-3" />
                                    {itemMentions}
                                  </span>
                                )}
                              </div>
                              {item.summary && (
                                <p className="text-primary/60 mt-0.5 line-clamp-2 text-xs leading-relaxed">
                                  {item.summary}
                                </p>
                              )}
                            </PublisherArticleLink>
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {hiddenOutlets > 0 ? (
        <button
          type="button"
          onClick={() => {
            setShowAllOutlets(true);
            onExpand?.();
          }}
          className="border-primary/15 bg-surface-light text-link hover:border-electricblue/50 hover:bg-primary/[0.03] mt-3.5 w-full rounded-xl border border-dashed py-2.5 text-sm font-semibold transition-colors"
        >
          Pokaži še {formatOutletCount(hiddenOutlets)} (
          {formatArticleCount(articles.length)} skupaj)
        </button>
      ) : showAllOutlets &&
        side === "all" &&
        !searchQuery.trim() &&
        filteredGroups.length > INITIAL_OUTLETS ? (
        <button
          type="button"
          onClick={() => setShowAllOutlets(false)}
          className="border-primary/15 text-primary/70 hover:text-primary mt-3.5 w-full rounded-xl border py-2 text-xs font-semibold transition-colors"
        >
          Pokaži manj medijev
        </button>
      ) : null}

      <CoverageCapNotice shown={articles.length} total={totalArticleCount} />
    </section>
  );
}
