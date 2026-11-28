export type ClanekRollout = {
  percent: number;
  scope: "one_story" | "matched" | "all";
};

export function clanekRolloutFromEnv(env: {
  CLANEK_REDIRECT_PERCENT?: string;
  CLANEK_REDIRECT_SCOPE?: string;
}): ClanekRollout {
  const percent = Number(env.CLANEK_REDIRECT_PERCENT);
  const scope = env.CLANEK_REDIRECT_SCOPE;
  return {
    percent:
      Number.isInteger(percent) && percent >= 0 && percent <= 100 ? percent : 0,
    scope: scope === "matched" || scope === "all" ? scope : "one_story",
  };
}

export function inClanekRollout(articleId: string, percent: number): boolean {
  if (!articleId || percent === 0) return false;
  if (percent === 100) return true;

  // FNV-1a keeps the cohort stable across requests, including category aliases.
  let hash = 2166136261;
  for (let index = 0; index < articleId.length; index++) {
    hash = Math.imul(hash ^ articleId.charCodeAt(index), 16777619);
  }
  return (hash >>> 0) % 100 < percent;
}
