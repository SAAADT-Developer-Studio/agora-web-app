import type { BiasRating } from "~/enums/biasRatingKey";

export function biasKeyToColor(biasKey: string, withOpacity = false): string {
  const biasMapOpaque = {
    // Dark text on every fill: white on the brand red/blue measured ~3.6:1.
    left: "bg-[#FA2D36] text-vidikblack",
    // Dark text on the two lighter fills: white measured ~2.5:1 there.
    "center-left": "bg-[#FF6166] text-vidikblack",
    center:
      "bg-[#FEFFFF] text-black shadow-[inset_0_0_0_1px_rgb(0_0_0/0.3)] dark:shadow-none",
    "center-right": "bg-[#52A1FF] text-vidikblack",
    right: "bg-[#2D7EFF] text-vidikblack",
  } satisfies Record<BiasRating, string>;

  const biasMapWithOpacity = {
    left: "bg-[#FA2D36]/70 border-1 md:border-2 border-[#FA2D36] text-vidikwhite",
    "center-left":
      "bg-[#FF6166]/70 border-1 md:border-2 border-[#FF6166] text-vidikwhite",
    center:
      "bg-[#FEFFFF]/90 border-1 md:border-2 dark:border-[#FEFFFF] border-vidikblack/10 text-black",
    "center-right":
      "bg-[#52A1FF]/70 border md:border-2 border-[#52A1FF] text-vidikwhite",
    right:
      "bg-[#2D7EFF]/70 border-1 md:border-2 border-[#2D7EFF] text-vidikwhite",
  } satisfies Record<BiasRating, string>;

  const biasMap = withOpacity ? biasMapWithOpacity : biasMapOpaque;

  const defaultClass = withOpacity
    ? "bg-surface-light/70 border-1 md:border-2 border-surface-light text-surface-light-text"
    : "bg-surface-light text-surface-light-text border border-current/10";

  return biasMap[biasKey as BiasRating] ?? defaultClass;
}

/**
 * Fill for one segment of a coverage bar. The center colour is near-white, so
 * on light surfaces it gets an inset outline; without it a center share reads
 * as an empty gap between left and right.
 */
export function biasSegmentClass(side: "left" | "center" | "right"): string {
  if (side === "center")
    return "bg-[#FEFFFF] shadow-[inset_0_0_0_1.5px_rgb(0_0_0/0.45)] dark:shadow-none";
  return side === "left" ? "bg-[#FA2D36]" : "bg-[#2D7EFF]";
}
