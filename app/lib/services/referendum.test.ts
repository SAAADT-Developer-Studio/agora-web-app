import { describe, expect, it } from "vitest";
import { parseDvk } from "./referendum";

const sloTurnout = (gl: number) => ({
  datum: "2026-12-06T20:15:00Z",
  cas_udelezba: "19:00",
  slovenija: { upr: 1_697_632, gl, prc: gl / 1_697_632 },
});

describe("parseDvk", () => {
  it("ignores DVK's pre-published test files from earlier referendums", () => {
    expect(
      parseDvk(
        { datum: "2022-11-08T13:25:00Z", slovenija: { upr: 1, gl: 1 } },
        { datum: "2022-11-08T13:25:00Z", slovenija: [], glas: 1 },
      ),
    ).toBeNull();
  });

  it("keeps turnout and leaves the count empty before votes are counted", () => {
    const parsed = parseDvk(sloTurnout(546_175), {
      datum: "2026-12-06T17:30:00Z",
      slovenija: [
        { st: 1, gl: 0, prc: null },
        { st: 0, gl: 0, prc: null },
      ],
      glas: 0,
    });
    expect(parsed?.turnout?.voters).toBe(546_175);
    expect(parsed?.count).toBeNull();
  });

  it("reads ZA (st 1) and PROTI (st 0) and the counted share", () => {
    const parsed = parseDvk(sloTurnout(800_000), {
      datum: "2026-12-06T20:15:00Z",
      slovenija: [
        { st: 1, gl: 300_000, prc: 0.375 },
        { st: 0, gl: 500_000, prc: 0.625 },
      ],
      glas: 400_000,
    });
    expect(parsed?.updatedAt).toBe("20:15");
    expect(parsed?.count).toEqual({
      za: 300_000,
      proti: 500_000,
      counted: 400_000,
      countedShare: 0.5,
    });
  });
});
