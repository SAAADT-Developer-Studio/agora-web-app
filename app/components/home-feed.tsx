import { useMemo, type ReactNode } from "react";
import { Blindspots } from "~/components/blindspots";
import CategorySection from "~/components/category-section";
import HeroArticles from "~/components/hero-articles";
import { UtrinkiRail, railStories } from "~/components/utrinki-rail";
import { VotingCard } from "~/components/voting-card";
import { ElectionBanner } from "~/components/volitve/home-banner";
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

  // A story already shown in the top block or in blindspots isn't repeated
  // in the category sections below.
  const blindspots = articles.blindspots ?? EMPTY_BLINDSPOTS;
  const shown = useMemo(
    () =>
      new Set(
        [
          // The five lead cards shown at every width (the sixth is lg-only).
          ...articles.home.slice(0, 5),
          ...blindspots.left,
          ...blindspots.right,
        ].map((a) => a.id),
      ),
    [articles.home, blindspots],
  );

  return (
    <div className="grid grid-cols-1 gap-3 pb-8 sm:grid-cols-2 md:gap-5 lg:grid-cols-3">
      <UtrinkiRail stories={rail} />
      <HeroArticles articles={articles.home} />
      {/* After the top stories: the temporary campaign strip shouldn't push
          the lead stories' coverage below the first phone screen. */}
      <ElectionBanner coverage={election} />

      <Blindspots blindspots={blindspots} />

      {config.categories.map((category) => (
        <CategorySection
          key={category.key}
          articles={articles[category.key].filter((a) => !shown.has(a.id))}
          categoryKey={category.key}
          sideSection={sideSections[category.key] ?? undefined}
        />
      ))}
    </div>
  );
}
