import { useMemo, type ReactNode } from "react";
import { Link } from "react-router";
import { ArrowRight } from "lucide-react";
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

  return (
    <div className="grid grid-cols-1 gap-3 pb-8 sm:grid-cols-2 md:gap-5 lg:grid-cols-3">
      <div className="border-primary/10 col-span-full flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b pb-2.5">
        <div className="min-w-0">
          <h1 className="text-primary text-base leading-tight font-bold tracking-tight sm:text-lg">
            Slovenske novice iz vseh vidikov
          </h1>
          <p className="text-primary/60 text-xs sm:text-sm">
            Iste zgodbe skozi oči levih, sredinskih in desnih medijev.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            to="/spregledano"
            prefetch="intent"
            className="border-primary/15 text-primary/80 hover:border-primary/30 hover:text-primary inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors"
          >
            Spregledano
            <ArrowRight className="size-3" aria-hidden />
          </Link>
        </div>
      </div>
      <UtrinkiRail stories={rail} />
      <ElectionBanner coverage={election} />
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
