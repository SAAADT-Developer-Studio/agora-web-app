/**
 * Facts about the 6 December 2026 legislative referendum on ZIURS (Zakon o
 * interventnih ukrepih za razvoj Slovenije). Voters rejected the law with the
 * quorum cleared. Sources: DVK live feed (`volitve.dvk-rs.si/referendum-ziurs`,
 * snapshot 9 Dec 2026 15:00 including domestic postal ballots; official report
 * due by 25 Dec 2026), RTV SLO, Delo.
 */

export const POLLS_OPEN = "2026-12-06T07:00:00+01:00";
export const POLLS_CLOSE = "2026-12-06T19:00:00+01:00";
/** End of election-night counting; afterwards the outcome is known and no longer live. */
export const COUNTING_ENDS = "2026-12-07T00:00:00+01:00";
/** After this the referendum strip leaves the home page. */
export const REFERENDUM_PROMOTE_UNTIL = "2026-12-13T00:00:00+01:00";

/**
 * The law is rejected if most valid votes are PROTI and at least this many
 * (one-fifth of the 1,697,758 eligible voters per DVK's 9 Dec roll).
 */
export const REJECTION_QUORUM = 339_552;

/**
 * Fallback DVK unofficial snapshot (9 Dec 2026, 15:00; includes domestic
 * postal ballots, 99.99 % counted). Live `/api/referendum` data overrides this
 * when loaded.
 */
export const LATEST_RESULTS = {
  updatedAt: "9. 12. ob 15:00",
  turnout: {
    at: "19:00",
    voters: 835_814,
    eligible: 1_697_758,
    share: 835_814 / 1_697_758,
  },
  count: {
    za: 344_232,
    proti: 489_385,
    counted: 835_728,
    countedShare: 835_728 / 835_814,
  },
};

export const DVK_URL =
  "https://www.dvk-rs.si/volitve-in-referendumi/referendumi/volitve-referenduma/zakonodajni-referendum-o-ziurs/";

/** Vidik's own story search for the referendum coverage. */
export const SEARCH_QUERY = "referendum interventni zakon ZIURS";

export type ReferendumPhase = "before" | "voting" | "counting" | "decided";

export function referendumPhase(now: number): ReferendumPhase {
  if (now < Date.parse(POLLS_OPEN)) return "before";
  if (now < Date.parse(POLLS_CLOSE)) return "voting";
  if (now < Date.parse(COUNTING_ENDS)) return "counting";
  return "decided";
}

/** DVK's live feed; files hold only `datum` until data is published. */
export const DVK_DATA_URL = "https://volitve.dvk-rs.si/referendum-ziurs/data";
/** Referendum coverage is counted from this day on (request filed 9 Oct). */
export const COVERAGE_SINCE = "2026-10-01";
