import { href, Link } from "react-router";
import { ProviderImage } from "~/components/provider-image";
import type { StoryArticle } from "~/components/story-page";
import type { StorySideFraming } from "~/lib/mock/storyEnrichment";
import { cn } from "~/lib/utils";
import { biasKeyToColor } from "~/utils/biasKeyToColor";
import { biasKeyToLabel } from "~/utils/biasKeyToLabel";
import { biasSide, type BiasSide } from "~/utils/biasSide";
import {
  ArticleRow,
  articlesNoun,
  ExpandButton,
  outletsNoun,
  useDisclosure,
  type CoverageProps,
} from "./coverage-shared";

const SIDES: { key: BiasSide; label: string; heading: string }[] = [
  { key: "left", label: "Leva", heading: "Levi mediji" },
  { key: "center", label: "Center", heading: "Sredinski mediji" },
  { key: "right", label: "Desna", heading: "Desni mediji" },
];

type Outlet = {
  key: string;
  provider: StoryArticle["newsProvider"];
  /** Newest first. */
  articles: StoryArticle[];
};

/**
 * Variant B, "Mediji": who covered it and how each side framed it. A
 * three-way comparison up top, then one row per outlet (its newest piece,
 * the rest folded) grouped by the outlet's side.
 */
export function OutletsCoverage({
  articles,
  framing,
  firstReportArticleId,
  storyCategory,
  mentionCounts,
  revealToken,
  onExpand,
  onAnchorClick,
}: CoverageProps & {
  framing: StorySideFraming[];
  firstReportArticleId: number | null;
  onAnchorClick: () => void;
}) {
  const byId = new Map(articles.map((a) => [a.id, a]));
  const outlets = new Map<string, Outlet>();
  for (const article of articles) {
    const outlet = outlets.get(article.newsProviderKey);
    if (outlet) outlet.articles.push(article);
    else
      outlets.set(article.newsProviderKey, {
        key: article.newsProviderKey,
        provider: article.newsProvider,
        articles: [article],
      });
  }
  const groups = [
    ...SIDES.map((side) => ({ ...side, outlets: [] as Outlet[] })),
    { key: null, label: "Brez ocene", heading: "Mediji brez ocene", outlets: [] as Outlet[] },
  ];
  for (const outlet of outlets.values()) {
    const side = biasSide(outlet.provider.biasRating);
    groups.find((g) => g.key === side)!.outlets.push(outlet);
  }
  for (const group of groups) {
    group.outlets.sort(
      (a, b) =>
        b.articles.length - a.articles.length ||
        Date.parse(b.articles[0].publishedAt) - Date.parse(a.articles[0].publishedAt),
    );
  }

  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="framing">
        <h3
          id="framing"
          className="text-primary mb-3 text-base font-bold tracking-tight"
        >
          Kako je poročala vsaka stran
        </h3>
        <ul className="border-primary/10 divide-primary/10 grid overflow-hidden rounded-xl border max-sm:divide-y sm:grid-cols-3 sm:divide-x">
          {SIDES.map((side) => {
            const frame = framing.find((f) => f.side === side.key);
            const representative = frame
              ? byId.get(frame.representativeArticleId)
              : undefined;
            return (
              <li key={side.key} className="bg-surface-light flex flex-col p-4">
                <p className="flex items-center gap-2 text-sm font-bold">
                  <span
                    aria-hidden
                    className={cn("ring-primary/15 size-2.5 rounded-full ring-1", biasKeyToColor(side.key))}
                  />
                  <span className="text-primary">{side.label}</span>
                  {frame && (
                    <span className="text-primary/70 ml-auto text-xs font-medium tabular-nums">
                      {frame.articleCount} {articlesNoun(frame.articleCount)},{" "}
                      {frame.providerCount} {outletsNoun(frame.providerCount)}
                    </span>
                  )}
                </p>
                {frame && representative ? (
                  <>
                    <a
                      href={`#article-${representative.id}`}
                      onClick={onAnchorClick}
                      className="text-primary hover:text-link mt-2.5 block text-[0.95rem] leading-snug font-semibold text-pretty"
                    >
                      <span className="block first-letter:uppercase">
                        {representative.title}
                      </span>
                      <span className="text-primary/70 mt-1 block text-xs font-medium">
                        {representative.newsProvider.name}
                      </span>
                    </a>
                    {frame.distinctiveTerms.length > 0 && (
                      <p className="text-primary/65 mt-auto pt-3 text-xs leading-relaxed">
                        Pogosteje kot drugi:{" "}
                        <span className="text-primary font-semibold">
                          {frame.distinctiveTerms.join(", ")}
                        </span>
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-primary/70 mt-2.5 text-sm leading-snug">
                    Mediji s te strani o zgodbi niso poročali.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {groups.map((group) =>
        group.outlets.length === 0 ? null : (
          <section key={group.label} aria-labelledby={`stran-${group.key ?? "brez"}`}>
            <h3
              id={`stran-${group.key ?? "brez"}`}
              className="text-primary border-primary/10 mb-1 flex items-baseline gap-2 border-b pb-2 text-base font-bold tracking-tight"
            >
              {group.key && (
                <span
                  aria-hidden
                  className={cn("ring-primary/15 size-2.5 self-center rounded-full ring-1", biasKeyToColor(group.key))}
                />
              )}
              {group.heading}
              <span className="text-primary/65 text-sm font-medium tabular-nums">
                {group.outlets.length}
              </span>
            </h3>
            <ul className="divide-primary/8 divide-y">
              {group.outlets.map((outlet) => (
                <li key={outlet.key}>
                  <OutletRow
                    outlet={outlet}
                    isFirst={outlet.articles.some((a) => a.id === firstReportArticleId)}
                    storyCategory={storyCategory}
                    mentionCounts={mentionCounts}
                    revealToken={revealToken}
                    onExpand={onExpand}
                  />
                </li>
              ))}
            </ul>
          </section>
        ),
      )}
    </div>
  );
}

function OutletRow({
  outlet,
  isFirst,
  storyCategory,
  mentionCounts,
  revealToken,
  onExpand,
}: {
  outlet: Outlet;
  isFirst: boolean;
  storyCategory: string | null;
  mentionCounts: Map<number, number>;
  revealToken: number;
  onExpand: (group: string) => void;
}) {
  const [expanded, setOpen] = useDisclosure(revealToken);
  const [latest, ...older] = outlet.articles;
  const listId = `medij-${outlet.key}-clanki`;
  const rating = outlet.provider.biasRating;

  return (
    <div className="py-3.5">
      <div className="flex items-center gap-2.5">
        <Link
          to={href("/medij/:providerKey", { providerKey: outlet.key })}
          prefetch="intent"
          className="group/outlet flex min-w-0 items-center gap-2.5"
        >
          <ProviderImage
            provider={outlet.provider}
            className="border-primary/10 size-8 shrink-0 rounded-full border object-contain"
          />
          <span className="text-primary group-hover/outlet:text-link truncate font-bold">
            {outlet.provider.name}
          </span>
        </Link>
        {rating && (
          <span className="text-primary/70 flex shrink-0 items-center gap-1 text-[11px] font-medium">
            <span
              aria-hidden
              className={cn("ring-primary/15 size-2 rounded-full ring-1", biasKeyToColor(rating))}
            />
            <span className="max-sm:sr-only">{biasKeyToLabel(rating)}</span>
          </span>
        )}
        {isFirst && (
          <span className="border-vidikgreen/50 text-primary shrink-0 rounded-sm border px-1.5 py-px text-[11px] font-semibold">
            Prvi poročal
          </span>
        )}
        <span className="text-primary/70 ml-auto shrink-0 text-xs font-medium tabular-nums">
          {outlet.articles.length} {articlesNoun(outlet.articles.length)}
        </span>
      </div>
      <div className="-mt-1 pl-[2.6rem]">
        <ArticleRow
          article={latest}
          storyCategory={storyCategory}
          showDate
          mentionCount={mentionCounts.get(latest.id) ?? 0}
          compactOutlet
        />
        {older.length > 0 && (
          <>
            <ul id={listId} className={cn(!expanded && "hidden")}>
              {older.map((article) => (
                <li key={article.id}>
                  <ArticleRow
                    article={article}
                    storyCategory={storyCategory}
                    showDate
                    mentionCount={mentionCounts.get(article.id) ?? 0}
                    compactOutlet
                  />
                </li>
              ))}
            </ul>
            <ExpandButton
              open={expanded}
              controls={listId}
              className="text-xs"
              onClick={() => {
                if (!expanded) onExpand(`medij-${outlet.key}`);
                setOpen(!expanded);
              }}
            >
              {expanded
                ? "Skrij"
                : `Še ${older.length} ${articlesNoun(older.length)} tega medija`}
            </ExpandButton>
          </>
        )}
      </div>
    </div>
  );
}
