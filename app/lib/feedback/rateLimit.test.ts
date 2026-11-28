import { describe, expect, it } from "vitest";
import { feedbackCopy } from "~/lib/feedback/messages";
import {
  FEEDBACK_LIMITS,
  enforceFeedbackRateLimit,
  feedbackClientKey,
  type FeedbackRateLimitStore,
} from "~/lib/feedback/rateLimit";

class MemoryStore implements FeedbackRateLimitStore {
  values = new Map<string, { value: string; expirationTtl: number }>();

  async get(key: string) {
    return this.values.get(key)?.value ?? null;
  }

  async put(key: string, value: string, options: { expirationTtl: number }) {
    this.values.set(key, { value, expirationTtl: options.expirationTtl });
  }
}

const start = Date.parse("2026-11-28T12:00:00.000Z");

function hit(
  store: MemoryStore,
  options: {
    now: number;
    message?: string;
    clientKey?: string;
    kind?: string;
  },
) {
  return enforceFeedbackRateLimit({
    store,
    now: options.now,
    clientKey: options.clientKey ?? "203.0.113.10",
    message: options.message ?? "To je edinstveno sporočilo",
    kind: options.kind ?? "idea",
    keyPrefix: "test",
  });
}

describe("feedback rate limit", () => {
  it("allows submissions under the burst cap", async () => {
    const store = new MemoryStore();
    for (let i = 0; i < FEEDBACK_LIMITS.burst.max; i++) {
      const decision = await hit(store, {
        now: start,
        message: `sporočilo ${i}`,
      });
      expect(decision.allowed).toBe(true);
    }
  });

  it("blocks the next submission in the same 10-minute window", async () => {
    const store = new MemoryStore();
    for (let i = 0; i < FEEDBACK_LIMITS.burst.max; i++) {
      await hit(store, { now: start, message: `sporočilo ${i}` });
    }

    const blocked = await hit(store, {
      now: start + 60_000,
      message: "še eno sporočilo",
    });

    expect(blocked.allowed).toBe(false);
    if (!blocked.allowed) {
      expect(blocked.reason).toBe("burst");
      expect(blocked.error).toBe(feedbackCopy.rateBurst);
      expect(blocked.retryAfterSeconds).toBe(9 * 60);
    }
  });

  it("allows again after the burst window resets", async () => {
    const store = new MemoryStore();
    for (let i = 0; i < FEEDBACK_LIMITS.burst.max; i++) {
      await hit(store, { now: start, message: `sporočilo ${i}` });
    }
    const blocked = await hit(store, { now: start, message: "čez mejo" });
    expect(blocked.allowed).toBe(false);

    const later = start + FEEDBACK_LIMITS.burst.windowMs;
    const again = await hit(store, { now: later, message: "po oknu" });
    expect(again.allowed).toBe(true);
  });

  it("blocks at the daily cap even after burst windows reset", async () => {
    const store = new MemoryStore();
    let sent = 0;
    const windows = FEEDBACK_LIMITS.daily.max / FEEDBACK_LIMITS.burst.max;
    for (let window = 0; window < windows; window++) {
      const now = start + window * FEEDBACK_LIMITS.burst.windowMs;
      for (let i = 0; i < FEEDBACK_LIMITS.burst.max; i++) {
        const decision = await hit(store, {
          now,
          message: `dan ${sent}`,
        });
        expect(decision.allowed).toBe(true);
        sent++;
      }
    }
    expect(sent).toBe(20);

    const blocked = await hit(store, {
      now: start + windows * FEEDBACK_LIMITS.burst.windowMs,
      message: "enaindvajseto",
    });
    expect(blocked.allowed).toBe(false);
    if (!blocked.allowed) {
      expect(blocked.reason).toBe("daily");
      expect(blocked.error).toBe(feedbackCopy.rateDaily);
      expect(blocked.retryAfterSeconds).toBeGreaterThan(60 * 60);
    }
  });

  it("keeps a separate bucket per client", async () => {
    const store = new MemoryStore();
    for (let i = 0; i < FEEDBACK_LIMITS.burst.max; i++) {
      await hit(store, {
        now: start,
        message: `a ${i}`,
        clientKey: "198.51.100.4",
      });
    }
    const other = await hit(store, {
      now: start,
      message: "drug naslov",
      clientKey: "198.51.100.5",
    });
    expect(other.allowed).toBe(true);
  });

  it("dedupes the same message from the same client until the window resets", async () => {
    const store = new MemoryStore();
    const first = await hit(store, {
      now: start,
      message: "  Enako Sporočilo  ",
    });
    expect(first.allowed).toBe(true);

    const again = await hit(store, {
      now: start + 1_000,
      message: "enako   sporočilo",
    });
    expect(again.allowed).toBe(false);
    if (!again.allowed) {
      expect(again.reason).toBe("duplicate");
      expect(again.error).toBe(feedbackCopy.duplicate);
    }

    const otherKind = await hit(store, {
      now: start + 1_000,
      message: "enako sporočilo",
      kind: "issue",
    });
    expect(otherKind.allowed).toBe(true);

    const afterWindow = await hit(store, {
      now: start + FEEDBACK_LIMITS.dedupeWindowMs,
      message: "enako sporočilo",
    });
    expect(afterWindow.allowed).toBe(true);
  });

  it("stores counters with a TTL that covers the window", async () => {
    const store = new MemoryStore();
    await hit(store, { now: start, message: "prvo" });
    const burst = [...store.values.entries()].find(([key]) =>
      key.endsWith(":burst"),
    );
    expect(burst?.[1].expirationTtl).toBe(
      FEEDBACK_LIMITS.burst.windowMs / 1000,
    );
  });

  it("reads cf-connecting-ip before x-forwarded-for", () => {
    const request = new Request("https://vidik.si/kontakt", {
      headers: {
        "cf-connecting-ip": "203.0.113.8",
        "x-forwarded-for": "198.51.100.1, 10.0.0.1",
      },
    });
    expect(feedbackClientKey(request)).toBe("203.0.113.8");

    const forwarded = new Request("https://vidik.si/kontakt", {
      headers: { "x-forwarded-for": " 198.51.100.9 , 10.0.0.2" },
    });
    expect(feedbackClientKey(forwarded)).toBe("198.51.100.9");
    expect(feedbackClientKey(new Request("https://vidik.si/kontakt"))).toBe(
      "unknown",
    );
  });
});
