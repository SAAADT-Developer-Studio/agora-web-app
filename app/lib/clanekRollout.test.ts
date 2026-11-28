import { describe, expect, it } from "vitest";
import { clanekRolloutFromEnv, inClanekRollout } from "./clanekRollout";

describe("clanek rollout", () => {
  it.each([undefined, "invalid", "5.5", "-1", "101"])(
    "treats %s as disabled",
    (value) => {
      expect(clanekRolloutFromEnv({ CLANEK_REDIRECT_PERCENT: value })).toEqual({
        percent: 0,
        scope: "one_story",
      });
    },
  );

  it("keeps the same URL keys as the rollout grows", () => {
    const keys = Array.from({ length: 100 }, (_, id) => `stara-zgodba-${id}`);
    const cohort = (percent: number) =>
      keys.filter((key) => inClanekRollout(key, percent));
    expect(cohort(0)).toEqual([]);
    expect(cohort(100)).toEqual(keys);
    expect(cohort(20)).toEqual(cohort(20));
    expect(cohort(20).length).toBeGreaterThan(0);
    expect(cohort(20).length).toBeLessThan(cohort(60).length);
    expect(cohort(20).every((key) => cohort(60).includes(key))).toBe(true);
  });
});
