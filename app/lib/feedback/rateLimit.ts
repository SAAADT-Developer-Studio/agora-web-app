import { feedbackCopy } from "~/lib/feedback/messages";

/**
 * Fixed windows stored in the existing VIDIK_CACHE namespace.
 *
 * The Workers Rate Limiting binding only allows a 10s or 60s period and counts
 * per Cloudflare location, so it cannot express 5 submissions / 10 minutes
 * and 20 / day for one client.
 */
export const FEEDBACK_LIMITS = {
  burst: { max: 5, windowMs: 10 * 60 * 1000 },
  daily: { max: 20, windowMs: 24 * 60 * 60 * 1000 },
  dedupeWindowMs: 10 * 60 * 1000,
} as const;

/** KV refuses expirationTtl below 60 seconds. The counter's resetAt still ends the window. */
const KV_MIN_TTL_SECONDS = 60;

export interface FeedbackRateLimitStore {
  get(key: string): Promise<string | null>;
  put(
    key: string,
    value: string,
    options: { expirationTtl: number },
  ): Promise<void>;
}

export type FeedbackLimitReason = "burst" | "daily" | "duplicate";

export type FeedbackLimitDecision =
  | { allowed: true }
  | {
      allowed: false;
      reason: FeedbackLimitReason;
      error: string;
      retryAfterSeconds: number;
    };

type Counter = { count: number; resetAt: number };

/**
 * Cloudflare sets `cf-connecting-ip` to the client. `x-forwarded-for` is the
 * fallback for local dev and other proxies; only the first hop is used.
 */
export function feedbackClientKey(request: Request): string {
  const connecting = request.headers.get("cf-connecting-ip")?.trim();
  if (connecting) return connecting;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  return "unknown";
}

export async function enforceFeedbackRateLimit(options: {
  store: FeedbackRateLimitStore;
  clientKey: string;
  message: string;
  kind: string;
  keyPrefix: string;
  now?: number;
  limits?: typeof FEEDBACK_LIMITS;
}): Promise<FeedbackLimitDecision> {
  const now = options.now ?? Date.now();
  const limits = options.limits ?? FEEDBACK_LIMITS;
  const clientHash = await sha256(options.clientKey || "unknown");
  const base = `${options.keyPrefix}:feedback-rl:v1:${clientHash}`;
  const burstKey = `${base}:burst`;
  const dailyKey = `${base}:day`;
  const dupKey = `${base}:dup:${await sha256(
    `${options.kind}\n${normalizeMessage(options.message)}`,
  )}`;

  const [burstRaw, dailyRaw, dupRaw] = await Promise.all([
    options.store.get(burstKey),
    options.store.get(dailyKey),
    options.store.get(dupKey),
  ]);

  const duplicateUntil = readResetAt(dupRaw, now);
  if (duplicateUntil !== null) {
    return blocked(
      "duplicate",
      feedbackCopy.duplicate,
      secondsUntil(duplicateUntil, now),
    );
  }

  const burst = readCounter(burstRaw, now);
  if (burst && burst.count >= limits.burst.max) {
    return blocked(
      "burst",
      feedbackCopy.rateBurst,
      secondsUntil(burst.resetAt, now),
    );
  }

  const daily = readCounter(dailyRaw, now);
  if (daily && daily.count >= limits.daily.max) {
    return blocked(
      "daily",
      feedbackCopy.rateDaily,
      secondsUntil(daily.resetAt, now),
    );
  }

  const burstNext: Counter = {
    count: (burst?.count ?? 0) + 1,
    resetAt: burst?.resetAt ?? now + limits.burst.windowMs,
  };
  const dailyNext: Counter = {
    count: (daily?.count ?? 0) + 1,
    resetAt: daily?.resetAt ?? now + limits.daily.windowMs,
  };
  const dedupeUntil = now + limits.dedupeWindowMs;

  await Promise.all([
    options.store.put(burstKey, JSON.stringify(burstNext), {
      expirationTtl: ttlSeconds(burstNext.resetAt, now),
    }),
    options.store.put(dailyKey, JSON.stringify(dailyNext), {
      expirationTtl: ttlSeconds(dailyNext.resetAt, now),
    }),
    options.store.put(dupKey, JSON.stringify({ resetAt: dedupeUntil }), {
      expirationTtl: ttlSeconds(dedupeUntil, now),
    }),
  ]);

  return { allowed: true };
}

function blocked(
  reason: FeedbackLimitReason,
  error: string,
  retryAfterSeconds: number,
): FeedbackLimitDecision {
  return { allowed: false, reason, error, retryAfterSeconds };
}

function readCounter(raw: string | null, now: number): Counter | null {
  const parsed = parseRecord(raw);
  const resetAt = parsed ? resetAtFrom(parsed, now) : null;
  if (!parsed || resetAt === null) return null;
  if (typeof parsed.count !== "number" || parsed.count < 0) return null;
  return { count: parsed.count, resetAt };
}

function readResetAt(raw: string | null, now: number): number | null {
  const parsed = parseRecord(raw);
  if (!parsed) return null;
  return resetAtFrom(parsed, now);
}

function parseRecord(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function resetAtFrom(parsed: Record<string, unknown>, now: number) {
  const resetAt = parsed.resetAt;
  if (typeof resetAt !== "number" || resetAt <= now) return null;
  return resetAt;
}

function secondsUntil(resetAt: number, now: number) {
  return Math.max(1, Math.ceil((resetAt - now) / 1000));
}

function ttlSeconds(resetAt: number, now: number) {
  return Math.max(KV_MIN_TTL_SECONDS, secondsUntil(resetAt, now));
}

function normalizeMessage(message: string) {
  return message.trim().toLowerCase().replace(/\s+/g, " ");
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
