import type { BiasRating } from "~/enums/biasRatingKey";
import type {
  MediaLandscape,
  MediaOutlet,
} from "~/lib/services/mediaLandscape";
import { getBiasDistribution } from "~/utils/getBiasDistribution";
import { BLINDSPOT_MIN_PERCENT, BLINDSPOT_MIN_RATED } from "~/utils/blindspots";
import type { BiasSide } from "~/utils/biasSide";

/** The slice of an outlet the methodology page needs. */
export type MethodOutlet = Pick<
  MediaOutlet,
  "key" | "name" | "biasRating" | "side" | "owner" | "limitedData" | "votes"
> & { reachPercent: number | null };

export type ExampleStory = { id: number; title: string; outlets: string[] };

export type MethodologyData = {
  outlets: MethodOutlet[];
  /** A widely covered story with all three sides present. */
  balanced: ExampleStory | null;
  /** A widely covered story one side barely touched. */
  blindspot: (ExampleStory & { side: "left" | "right" }) | null;
  bigStoryCount: number;
  windowDays: number;
};

/** Position on the five-step scale, -2 (left) .. +2 (right). */
export const RATING_POSITION: Record<BiasRating, number> = {
  left: -2,
  "center-left": -1,
  center: 0,
  "center-right": 1,
  right: 2,
};

/** Mean reader vote on the -2..+2 scale; null without votes. */
export function readerPosition(votes: MediaOutlet["votes"]): number | null {
  if (votes.total === 0) return null;
  let sum = 0;
  for (const [k, n] of Object.entries(votes.byRating)) {
    sum += RATING_POSITION[k as BiasRating] * n;
  }
  return sum / votes.total;
}

/** Each outlet counted once, the same way the story bar counts articles. */
export function distributionOf(
  outletKeys: string[],
  ratingOf: Map<string, BiasRating | null>,
) {
  return getBiasDistribution(
    outletKeys.map((k) => ({
      newsProvider: { biasRating: ratingOf.get(k) ?? null },
    })),
  );
}

export function blindspotSideOf(
  d: ReturnType<typeof getBiasDistribution>,
): "left" | "right" | null {
  if (d.totalCount < BLINDSPOT_MIN_RATED) return null;
  if (d.leftPercent >= BLINDSPOT_MIN_PERCENT) return "left";
  if (d.rightPercent >= BLINDSPOT_MIN_PERCENT) return "right";
  return null;
}

export function toMethodologyData(landscape: MediaLandscape): MethodologyData {
  const outlets: MethodOutlet[] = landscape.outlets.map((o) => ({
    key: o.key,
    name: o.name,
    biasRating: o.biasRating,
    side: o.side,
    owner: o.owner,
    limitedData: o.limitedData,
    votes: o.votes,
    reachPercent: o.reach?.percent ?? null,
  }));
  const ratingOf = new Map(outlets.map((o) => [o.key, o.biasRating]));

  const balanced =
    landscape.bigStories.find((s) => {
      const d = distributionOf(s.outlets, ratingOf);
      return (
        d.totalCount >= 6 &&
        d.leftCount > 0 &&
        d.centerCount > 0 &&
        d.rightCount > 0
      );
    }) ?? null;

  let blindspot: MethodologyData["blindspot"] = null;
  for (const s of landscape.bigStories) {
    const side = blindspotSideOf(distributionOf(s.outlets, ratingOf));
    if (side) {
      blindspot = { id: s.id, title: s.title, outlets: s.outlets, side };
      break;
    }
  }

  const pick = (s: ExampleStory | null) =>
    s && { id: s.id, title: s.title, outlets: s.outlets };

  return {
    outlets,
    balanced: pick(balanced),
    blindspot,
    bigStoryCount: landscape.bigStories.length,
    windowDays: landscape.windowDays,
  };
}

export const SIDE_NAME: Record<BiasSide, string> = {
  left: "Leva",
  center: "Center",
  right: "Desna",
};
