import { useMemo, type ReactNode } from "react";
import { Blindspots } from "~/components/blindspots";
import CategorySection from "~/components/category-section";
import HeroArticles from "~/components/hero-articles";
import { UtrinkiRail, railStories } from "~/components/utrinki-rail";
import { VotingCard } from "~/components/voting-card";
import { ElectionBanner } from "~/components/volitve/home-banner";
import { ReferendumBanner } from "~/components/volitve/referendum-banner";
import type { ElectionCoverage } from "~/lib/services/electionCoverage";
import { config, defineCategoryMap } from "~/config";
import type { ArticlesByCategory, ArticleType } from "~/lib/services/ranking";
import type { RandomProvider } from "~/lib/services/randomProviders";
import {
  EMPTY_BLINDSPOTS,
  type Blindspots as BlindspotsData,
} from "~/utils/blindspots";

export type HomeFeedArticles = ArticlesByCategory & {
  home: ArticleType[];
  /** Absent in KV entries cached before blindspots existed. */
  blindspots?: BlindspotsData;
};

/** Story-ranked home layout for `/`. */
export function HomeFeed({
  articles,
  randomProviders,
  election,
}: {
  articles: HomeFeedArticles;
  randomProviders: Promise<RandomProvider[]>;
  /** Temporary: 2026 local elections strip. */
  election: Promise<ElectionCoverage | null>;
}) {
  // Explicit null for categories without a side card — adding a CategoryKey
  // forces a decision here via defineCategoryMap.
  const sideSections = defineCategoryMap<ReactNode | null>({
    politika: <VotingCard randomProviders={randomProviders} />,
    gospodarstvo: null,
    kriminal: null,
    lokalno: null,
    sport: null,
    "tehnologija-znanost": null,
    kultura: null,
    zdravje: null,
    okolje: null,
  });

  const rail = useMemo(() => railStories(articles.home, articles), [articles]);

  return (
    <div className="grid grid-cols-1 gap-3 pb-8 sm:grid-cols-2 md:gap-5 lg:grid-cols-3">
      <h1 className="sr-only">Slovenske novice iz vseh vidikov</h1>
      <UtrinkiRail stories={rail} />
      {/* Newest first; the card hides itself once both strips expire. */}
      <div className="bg-surface-light border-primary/10 divide-primary/10 col-span-full divide-y overflow-hidden rounded-xl border shadow-xs empty:hidden">
        <ReferendumBanner />
        <ElectionBanner coverage={election} />
      </div>
      <HeroArticles articles={articles.home} />

      <Blindspots blindspots={articles.blindspots ?? EMPTY_BLINDSPOTS} />

      {config.categories.map((category) => (
        <CategorySection
          key={category.key}
          articles={articles[category.key]}
          categoryKey={category.key}
          sideSection={sideSections[category.key] ?? undefined}
        />
      ))}
    </div>
  );
}
