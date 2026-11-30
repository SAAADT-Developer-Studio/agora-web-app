import { biasSide } from "~/utils/biasSide";
import { biasPercents } from "~/lib/utrinki/bias";
import type { BiasDistribution } from "~/lib/services/ranking";

export function getBiasDistribution(
  articles: { newsProvider: { biasRating: string | null } }[],
): BiasDistribution {
  const sides = articles.map((a) => biasSide(a.newsProvider.biasRating));
  const leftCount = sides.filter((side) => side === "left").length;
  const centerCount = sides.filter((side) => side === "center").length;
  const rightCount = sides.filter((side) => side === "right").length;
  const totalCount = articles.filter(
    (a) => a.newsProvider.biasRating !== null,
  ).length;

  // Largest-remainder rounding (shared with Utrinki) so the three shares
  // always add up to 100 %; plain rounding could show 88 + 13 + 0.
  const percents = biasPercents({
    left: leftCount,
    center: centerCount,
    right: rightCount,
    unrated: articles.length - totalCount,
    total: articles.length,
  });

  return {
    leftPercent: percents.left,
    centerPercent: percents.center,
    rightPercent: percents.right,
    leftCount,
    centerCount,
    rightCount,
    totalCount,
  };
}
