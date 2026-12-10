import { ArrowUpRight, MessageCircle } from "lucide-react";
import { ProviderImage } from "~/components/provider-image";
import { PublisherArticleLink } from "~/components/publisher-article-link";
import type { StoryArticle } from "~/components/story-page";
import type { StoryDevelopment } from "~/lib/mock/storyEnrichment";
import { formatSlovenianShortDate } from "~/lib/date";
import { cn } from "~/lib/utils";
import {
  ArticleRow,
  articleImage,
  articlesNoun,
  BiasDot,
  ExpandButton,
  outletsNoun,
  SideSplit,
  shortWhen,
  spanLabel,
  useDisclosure,
  type CoverageProps,
} from "./coverage-shared";

/**
 * Variant A, "Razvoj": the story as a short chain of developments, newest
 * first. Each one shows the headline that best stands for it and its single
 * most representative article; the rest of that day's coverage folds away.
 */
export function DevelopmentsCoverage({
  articles,
  developments,
  summarizedAt,
  storyCategory,
  mentionCounts,
  revealToken,
  onExpand,
}: CoverageProps & {
  developments: StoryDevelopment[];
  summarizedAt: string | null;
}) {
  const byId = new Map(articles.map((a) => [a.id, a]));
  // Where the summary stops: the first development it already covers, when
  // newer ones exist above it.
  const firstCovered = developments.findIndex((d) => !d.isAfterSummary);
  const showSummaryMark = summarizedAt != null && firstCovered > 0;

  return (
    <ol className="relative">
      {developments.map((development, index) => {
        const members = development.articleIds.flatMap((id) => {
          const article = byId.get(id);
          return article ? [article] : [];
        });
        const lead = byId.get(development.leadArticleId) ?? members[0];
        if (!lead) return null;
        return (
          <li key={development.id} className="contents">
            {showSummaryMark && index === firstCovered && (
              <SummaryMark summarizedAt={summarizedAt} />
            )}
            <Development
              development={development}
              lead={lead}
              others={members.filter((a) => a.id !== lead.id)}
              isLatest={index === 0}
              isLast={index === developments.length - 1}
              storyCategory={storyCategory}
              mentionCounts={mentionCounts}
              revealToken={revealToken}
              onExpand={onExpand}
            />
          </li>
        );
      })}
    </ol>
  );
}

function SummaryMark({ summarizedAt }: { summarizedAt: string }) {
  return (
    <div className="text-primary/70 flex items-center gap-3 py-2 pl-7 text-xs sm:pl-9">
      <span className="bg-primary/15 h-px flex-1" />
      <span className="shrink-0">
        Povzetek na vrhu zajema poročanje do{" "}
        {formatSlovenianShortDate(new Date(summarizedAt))}
      </span>
      <span className="bg-primary/15 h-px flex-1" />
    </div>
  );
}

const PREVIEW_LOGOS = 6;

function Development({
  development,
  lead,
  others,
  isLatest,
  isLast,
  storyCategory,
  mentionCounts,
  revealToken,
  onExpand,
}: {
  development: StoryDevelopment;
  lead: StoryArticle;
  others: StoryArticle[];
  isLatest: boolean;
  isLast: boolean;
  storyCategory: string | null;
  mentionCounts: Map<number, number>;
  revealToken: number;
  onExpand: (group: string) => void;
}) {
  const [expanded, setOpen] = useDisclosure(revealToken);
  const all = [lead, ...others];
  const outlets = new Map(all.map((a) => [a.newsProviderKey, a.newsProvider]));
  const otherOutlets = [
    ...new Map(others.map((a) => [a.newsProviderKey, a.newsProvider])).values(),
  ];
  const multiDay = spanLabel(development.startAt, development.endAt).includes("–");
  const listId = `${development.id}-clanki`;
  const image = articleImage(lead);

  return (
    <section
      aria-labelledby={`${development.id}-naslov`}
      className="relative pb-9 pl-7 sm:pl-9"
    >
      {/* The rail: one line through the story, a node per development. */}
      {!isLast && (
        <span
          aria-hidden
          className="bg-primary/12 absolute top-3 bottom-0 left-[5px] w-px sm:left-[7px]"
        />
      )}
      <span
        aria-hidden
        className={cn(
          "absolute top-[5px] left-0 size-[11px] rounded-full border-2 sm:size-[15px] sm:top-[3px]",
          isLatest
            ? "border-electricblue bg-electricblue"
            : "border-primary/30 bg-surface",
        )}
      />

      <p className="text-primary/70 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium">
        <time
          dateTime={development.endAt}
          className={cn(
            "font-semibold tabular-nums",
            isLatest ? "text-link" : "text-primary/75",
          )}
        >
          {spanLabel(development.startAt, development.endAt)}
        </time>
        <span aria-hidden>·</span>
        <span className="tabular-nums">
          {all.length} {articlesNoun(all.length)}, {outlets.size}{" "}
          {outletsNoun(outlets.size)}
        </span>
        <SideSplit articles={all} />
      </p>
      {/* The development's headline is its lead article: one link, no
          card-in-card repeat of the same title. */}
      <PublisherArticleLink
        id={`article-${lead.id}`}
        href={lead.url}
        articleId={lead.id}
        outletKey={lead.newsProviderKey}
        source="story"
        storyCategory={storyCategory}
        className="group hover:bg-primary/[0.035] target:ring-electricblue/60 -mx-2 mt-1 flex scroll-mt-24 gap-4 rounded-lg px-2 py-1.5 transition-colors target:ring-2 xl:scroll-mt-36"
      >
        <span className="min-w-0 flex-1">
          <h3
            id={`${development.id}-naslov`}
            className="text-primary group-hover:text-link text-lg leading-snug font-bold tracking-tight text-pretty transition-colors first-letter:uppercase md:text-xl"
          >
            {development.label}
          </h3>
          {lead.summary && (
            <span className="text-primary/70 mt-1.5 line-clamp-2 max-w-[68ch] md:line-clamp-3 text-[0.95rem] leading-relaxed text-pretty">
              {lead.summary}
            </span>
          )}
          <span className="text-primary/70 mt-2 flex flex-wrap items-center gap-x-1.5 text-xs">
            <ProviderImage
              provider={lead.newsProvider}
              className="border-primary/10 size-4 rounded-full border object-contain"
            />
            <span className="text-primary font-semibold">
              {lead.newsProvider.name}
            </span>
            <BiasDot rating={lead.newsProvider.biasRating} />
            <time dateTime={lead.publishedAt} className="tabular-nums">
              {shortWhen(lead.publishedAt, true)}
            </time>
            {(mentionCounts.get(lead.id) ?? 0) > 0 && (
              <span className="flex items-center gap-0.5">
                <MessageCircle aria-label="Objave na omrežjih" className="size-3" />
                {mentionCounts.get(lead.id)}
              </span>
            )}
            <ArrowUpRight
              aria-hidden
              className="size-3.5 opacity-0 transition-opacity group-hover:opacity-70"
            />
          </span>
        </span>
        {image && (
          <img
            src={image}
            alt=""
            loading="lazy"
            className="bg-primary/5 aspect-[4/3] w-20 shrink-0 self-start rounded-lg object-cover sm:w-32"
          />
        )}
      </PublisherArticleLink>

      {others.length > 0 && (
        <div className="mt-3">
          <ul
            id={listId}
            className={cn(
              "divide-primary/8 mb-2 divide-y",
              !expanded && "hidden",
            )}
          >
            {others.map((article) => (
              <li key={article.id}>
                <ArticleRow
                  article={article}
                  storyCategory={storyCategory}
                  showDate={multiDay}
                  mentionCount={mentionCounts.get(article.id) ?? 0}
                />
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-3 pl-0.5">
            {!expanded && (
              <span aria-hidden className="flex shrink-0">
                {otherOutlets.slice(0, PREVIEW_LOGOS).map((provider) => (
                  <ProviderImage
                    key={provider.key}
                    provider={provider}
                    className="border-surface bg-surface-light -ml-1.5 size-6 rounded-full border-2 object-contain first:ml-0"
                  />
                ))}
              </span>
            )}
            <ExpandButton
              open={expanded}
              controls={listId}
              onClick={() => {
                if (!expanded) onExpand(development.id);
                setOpen(!expanded);
              }}
            >
              {expanded
                ? "Skrij"
                : `Še ${others.length} ${articlesNoun(others.length)}`}
            </ExpandButton>
          </div>
        </div>
      )}
    </section>
  );
}
