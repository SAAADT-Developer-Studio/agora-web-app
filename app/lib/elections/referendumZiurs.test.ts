import { describe, expect, it } from "vitest";
import { referendumPhase } from "./referendumZiurs";

describe("referendumPhase", () => {
  it("follows the polling hours in Slovenian time", () => {
    expect(referendumPhase(Date.parse("2026-12-06T06:59:00+01:00"))).toBe(
      "before",
    );
    expect(referendumPhase(Date.parse("2026-12-06T18:29:00+01:00"))).toBe(
      "voting",
    );
    expect(referendumPhase(Date.parse("2026-12-06T19:00:00+01:00"))).toBe(
      "counting",
    );
    expect(referendumPhase(Date.parse("2026-12-07T00:00:00+01:00"))).toBe(
      "decided",
    );
  });
});
