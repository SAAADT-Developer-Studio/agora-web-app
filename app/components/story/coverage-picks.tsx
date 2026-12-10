import { useLayoutEffect, useState } from "react";
import { ProviderImage } from "~/components/provider-image";
import type { StoryArticle } from "~/components/story-page";
import type {
  StoryEchoGroup,
  StoryPick,
  StoryPickReason,
} from "~/lib/mock/storyEnrichment";
import { formatSlovenianWeekdayDate } from "~/lib/date";
import { cn } from "~/lib/utils";
import { biasKeyToColor } from "~/utils/biasKeyToColor";
import { biasSide, type BiasSide } from "~/utils/biasSide";
import { groupByDay } from "~/utils/groupByDay";
import {
  ArticleRow,
  ExpandButton,
  StoryArticleCard,
  useDisclosure,
  type CoverageProps,
} from "./coverage-shared";

const PICK_LABELS: Record<StoryPickReason, { text: string; side?: BiasSide }> = {
  latest: { text: "Najnovejše" },
  first: { text: "Prvi poročal" },
  detail: { text: "Najbolj poglobljeno" },
  left: { text: "Pogled z leve", side: "left" },
  center: { text: "Pogled iz sredine", side: "center" },
  right: { text: "Pogled z desne", side: "right" },
};

/** Rows of the stream shown before "Prikaži vse". */
const STREAM_PREVIEW = 8;

type SideFilter = "all" | BiasSide;
const FILTERS: { key: SideFilter; label: string }[] = [
  { key: "all", label: "Vsi" },
  { key: "left", label: "Leva" },
  { key: "center", label: "Center" },
  { key: "right", label: "Desna" },
];

/** One line of the stream: an article, or the first of several near-copies. */
type StreamRow = { lead: StoryArticle; copies: StoryArticle[] };

/**
 * Variant C, "Izbor": a handful of articles worth opening, each with the
 * reason it was picked, then the whole coverage as one stream where
 * near-identical headlines (wire copy) collapse into a single line.
 */
export function PicksCoverage({
  articles,
  picks,
  echoGroups,
  storyCategory,
  mentionCounts,
  revealToken,
  onExpand,
}: CoverageProps & { picks: StoryPick[]; echoGroups: StoryEchoGroup[] }) {
  const byId = new Map(articles.map((a) => [a.id, a]));
  const [side, setSide] = useState<SideFilter>("all");
  const [streamOpen, setStreamOpen] = useDisclosure(revealToken);
  useLayoutEffect(() => {
    if (revealToken > 0) setSide("all");
  }, [revealToken]);

  const pickCards = picks.flatMap((pick) => {
    const article = byId.get(pick.articleId);
    return article ? [{ pick, article }] : [];
  });

  // Fold each echo group into the line of its earliest copy.
  const copyOf = new Map<number, number>();
  for (const group of echoGroups) {
    for (const id of group.articleIds) {
      if (id !== group.leadArticleId) copyOf.set(id, group.leadArticleId);
    }
  }
  const visible =
    side === "all"
      ? articles
      : articles.filter((a) => biasSide(a.newsProvider.biasRating) === side);
  const rowsByLead = new Map<number, StreamRow>();
  const rows: StreamRow[] = [];
  for (const article of [...visible].reverse()) {
    const leadId = copyOf.get(article.id);
    const row = leadId != null ? rowsByLead.get(leadId) : undefined;
    if (row) {
      row.copies.push(article);
    } else {
      const fresh = { lead: article, copies: [] };
      rowsByLead.set(article.id, fresh);
      rows.push(fresh);
    }
  }
  rows.reverse();
  const folded = visible.length - rows.length;

  const counts = new Map<SideFilter, number>([["all", articles.length]]);
  for (const article of articles) {
    const key = biasSide(article.newsProvider.biasRating);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  let shownBefore = 0;
  const collapsed = !streamOpen && rows.length > STREAM_PREVIEW + 2;

  return (
    <div className="flex flex-col gap-10">
      {pickCards.length > 0 && (
        <section aria-labelledby="picks">
          <h3
            id="picks"
            className="text-primary mb-3 text-base font-bold tracking-tight"
          >
            Vredno odpreti
          </h3>
          {/* A swipe row on phones, so the picks don't push the stream a
              screen down; a grid from sm up. */}
          <ul className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0">
            {pickCards.map(({ pick, article }, index) => {
              const label = PICK_LABELS[pick.reason];
              return (
                <li
                  key={pick.articleId}
                  className={cn(
                    "w-[85%] shrink-0 snap-start sm:w-auto",
                    index === 0 && pickCards.length % 2 === 1 && "sm:col-span-2",
                  )}
                >
                  <StoryArticleCard
                    article={article}
                    storyCategory={storyCategory}
                    mentionCount={mentionCounts.get(article.id) ?? 0}
                    anchor={false}
                    compact={!(index === 0 && pickCards.length % 2 === 1)}
                    label={
                      <span className="flex items-center gap-1.5">
                        {label.side && (
                          <span
                            aria-hidden
                            className={cn("ring-primary/15 size-2 rounded-full ring-1", biasKeyToColor(label.side))}
                          />
                        )}
                        {label.text}
                      </span>
                    }
                  />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section aria-labelledby="stream">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div>
            <h3
              id="stream"
              className="text-primary text-base font-bold tracking-tight"
            >
              Vse poročanje
            </h3>
            {folded > 0 && (
              <p className="text-primary/70 mt-0.5 text-xs">
                {folded} skoraj enakih naslovov je združenih v eno vrstico.
              </p>
            )}
          </div>
          <div
            role="group"
            aria-label="Filtriraj po strani"
            className="bg-primary/[0.06] grid w-full grid-cols-4 rounded-lg p-1 sm:flex sm:w-auto"
          >
            {FILTERS.map(({ key, label }) => {
              const count = counts.get(key) ?? 0;
              const active = side === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  disabled={count === 0}
                  onClick={() => setSide(key)}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 md:px-3",
                    active
                      ? "bg-surface-light text-primary shadow-xs"
                      : "text-primary/70 hover:text-primary",
                  )}
                >
                  {key !== "all" && (
                    <span className={cn("size-2 rounded-full", biasKeyToColor(key))} />
                  )}
                  {label}
                  <span className="text-primary/65 tabular-nums">{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div id="stream-rows" className="space-y-5">
          {groupByDay(rows.map((r) => ({ ...r, publishedAt: r.lead.publishedAt }))).map(
            (day) => {
              const offset = shownBefore;
              shownBefore += day.items.length;
              return (
                <div
                  key={`${day.dayKey}-${day.items[0].lead.id}`}
                  className={cn(collapsed && offset >= STREAM_PREVIEW && "hidden")}
                >
                  <h4 className="text-primary/70 mb-1 text-xs font-semibold">
                    {formatSlovenianWeekdayDate(day.date)}
                  </h4>
                  <ul className="divide-primary/8 divide-y">
                    {day.items.map((row, index) => (
                      <li
                        key={row.lead.id}
                        className={cn(
                          collapsed && offset + index >= STREAM_PREVIEW && "hidden",
                        )}
                      >
                        <EchoRow
                          row={row}
                          storyCategory={storyCategory}
                          mentionCounts={mentionCounts}
                          revealToken={revealToken}
                          onExpand={onExpand}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              );
            },
          )}
        </div>

        {collapsed && (
          <button
            type="button"
            aria-expanded={false}
            aria-controls="stream-rows"
            onClick={() => {
              onExpand("stream");
              setStreamOpen(true);
            }}
            className="border-primary/15 text-primary hover:bg-primary/[0.04] mt-4 w-full rounded-lg border py-2.5 text-sm font-semibold transition-colors"
          >
            Prikaži vse ({rows.length})
          </button>
        )}
      </section>
    </div>
  );
}

function EchoRow({
  row,
  storyCategory,
  mentionCounts,
  revealToken,
  onExpand,
}: {
  row: StreamRow;
  storyCategory: string | null;
  mentionCounts: Map<number, number>;
  revealToken: number;
  onExpand: (group: string) => void;
}) {
  const [expanded, setOpen] = useDisclosure(revealToken);
  const listId = `kopije-${row.lead.id}`;
  return (
    <div>
      <ArticleRow
        article={row.lead}
        storyCategory={storyCategory}
        mentionCount={mentionCounts.get(row.lead.id) ?? 0}
      />
      {row.copies.length > 0 && (
        <div className="mb-2 ml-9">
          <ul id={listId} className={cn(!expanded && "hidden")}>
            {row.copies.map((article) => (
              <li key={article.id}>
                <ArticleRow
                  article={article}
                  storyCategory={storyCategory}
                  mentionCount={mentionCounts.get(article.id) ?? 0}
                />
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2">
            {!expanded && (
              <span aria-hidden className="flex">
                {row.copies.slice(0, 4).map((a) => (
                  <ProviderImage
                    key={a.id}
                    provider={a.newsProvider}
                    className="border-surface bg-surface-light -ml-1 size-5 rounded-full border-2 object-contain first:ml-0"
                  />
                ))}
              </span>
            )}
            <ExpandButton
              open={expanded}
              controls={listId}
              className="text-xs"
              onClick={() => {
                if (!expanded) onExpand(`kopije-${row.lead.id}`);
                setOpen(!expanded);
              }}
            >
              {expanded
                ? "Skrij"
                : `Podobno poročajo še ${copiesLabel(row.copies)}`}
            </ExpandButton>
          </div>
        </div>
      )}
    </div>
  );
}

function copiesLabel(copies: StoryArticle[]) {
  const names = [...new Set(copies.map((a) => a.newsProvider.name))];
  if (names.length <= 2) return names.join(" in ");
  return `${names.slice(0, 2).join(", ")} in še ${names.length - 2}`;
}
