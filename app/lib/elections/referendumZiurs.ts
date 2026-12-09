/**
 * Facts about the 6 December 2026 legislative referendum on ZIURS (Zakon o
 * interventnih ukrepih za razvoj Slovenije). Sources: DVK referendum page,
 * RTV SLO "Referendum o zakonu ZIURS, 6. 12. 2026", sl.wikipedia (quorum,
 * citing Ljubljanske novice). No result is recorded here yet.
 */

export const POLLS_OPEN = "2026-12-06T07:00:00+01:00";
export const POLLS_CLOSE = "2026-12-06T19:00:00+01:00";
/** After this the referendum strip leaves the home page. */
export const REFERENDUM_PROMOTE_UNTIL = "2026-12-13T00:00:00+01:00";

/** The law is rejected if most valid votes are PROTI and at least this many. */
export const REJECTION_QUORUM = 339_525;

export const DVK_URL =
  "https://www.dvk-rs.si/volitve-in-referendumi/referendumi/volitve-referenduma/zakonodajni-referendum-o-ziurs/";

/** Vidik's own story search for the referendum coverage. */
export const SEARCH_QUERY = "referendum interventni zakon ZIURS";

export type ReferendumPhase = "before" | "voting" | "counting";

export function referendumPhase(now: number): ReferendumPhase {
  if (now < Date.parse(POLLS_OPEN)) return "before";
  if (now < Date.parse(POLLS_CLOSE)) return "voting";
  return "counting";
}

/** DVK's live feed; files hold only `datum` until data is published. */
export const DVK_DATA_URL = "https://volitve.dvk-rs.si/referendum-ziurs/data";
/** Referendum coverage is counted from this day on (request filed 9 Oct). */
export const COVERAGE_SINCE = "2026-10-01";
