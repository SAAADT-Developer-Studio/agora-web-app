import { beforeEach, describe, expect, it, vi } from "vitest";
import { FEEDBACK_BODY_MAX_BYTES, feedbackCopy } from "~/lib/feedback/messages";

const harness = vi.hoisted(() => {
  const values = new Map<string, string>();
  const inserts = vi.fn(async (_row: Record<string, unknown>) => undefined);
  return {
    inserts,
    store: {
      values,
      get: async (key: string) => values.get(key) ?? null,
      put: async (key: string, value: string) => {
        values.set(key, value);
      },
    },
  };
});

vi.mock("~/lib/appContext", () => ({
  getAppContext: () => ({
    db: { insert: () => ({ values: harness.inserts }) },
    measurer: {
      time: (_name: string, fn: () => Promise<unknown>) => fn(),
    },
    cloudflare: {
      env: { VIDIK_CACHE: harness.store, ENVIRONMENT: "prod" },
    },
    kvCache: {},
  }),
}));

import { action } from "~/routes/contact";

type ActionArgs = Parameters<typeof action>[0];

function submit(
  fields: Record<string, string>,
  headers: Record<string, string> = {},
  ip: string | null = "203.0.113.10",
) {
  const body = new URLSearchParams(fields);
  const requestHeaders = new Headers(headers);
  if (ip) requestHeaders.set("cf-connecting-ip", ip);
  return action({
    request: new Request("https://vidik.si/kontakt", {
      method: "POST",
      headers: requestHeaders,
      body,
    }),
    context: {},
    params: {},
  } as unknown as ActionArgs);
}

function readResult(result: unknown) {
  if (
    result &&
    typeof result === "object" &&
    "type" in result &&
    result.type === "DataWithResponseInit" &&
    "data" in result
  ) {
    const wrapped = result as unknown as {
      data: { ok: boolean; error?: string; field?: string };
      init: ResponseInit | null;
    };
    const responseHeaders = new Headers(wrapped.init?.headers);
    return {
      status: wrapped.init?.status ?? 200,
      body: wrapped.data,
      retryAfter: responseHeaders.get("Retry-After"),
    };
  }
  return {
    status: 200,
    body: result as { ok: boolean; error?: string; field?: string },
    retryAfter: null as string | null,
  };
}

const valid = {
  kind: "idea",
  message: "Na naslovnici manjka sveža zgodba.",
};

beforeEach(() => {
  harness.inserts.mockClear();
  harness.store.values.clear();
});

describe("kontakt action", () => {
  it("stores a valid submission", async () => {
    const result = readResult(await submit(valid));
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ ok: true });
    expect(harness.inserts).toHaveBeenCalledOnce();
    expect(harness.inserts.mock.calls[0]?.[0]).toMatchObject({
      kind: "idea",
      message: valid.message,
      email: null,
    });
  });

  it("rejects empty, oversized and invalid fields without writing", async () => {
    const empty = readResult(await submit({ kind: "idea", message: "   " }));
    expect(empty).toMatchObject({
      status: 400,
      body: { ok: false, field: "message", error: feedbackCopy.messageEmpty },
    });

    const tooLong = readResult(
      await submit({ kind: "idea", message: "b".repeat(5001) }),
    );
    expect(tooLong.body).toMatchObject({
      ok: false,
      field: "message",
      error: feedbackCopy.messageTooLong,
    });

    const email = readResult(await submit({ ...valid, email: "ne-velja" }));
    expect(email.body).toMatchObject({
      ok: false,
      field: "email",
      error: feedbackCopy.emailInvalid,
    });

    const kind = readResult(await submit({ ...valid, kind: "spam" }));
    expect(kind.body).toEqual({ ok: false, error: feedbackCopy.kindMissing });

    expect(harness.inserts).not.toHaveBeenCalled();
  });

  it("rejects an oversized body before insert", async () => {
    const result = readResult(
      await submit({
        ...valid,
        pad: "x".repeat(FEEDBACK_BODY_MAX_BYTES),
      }),
    );
    expect(result.status).toBe(400);
    expect(result.body).toMatchObject({
      field: "message",
      error: feedbackCopy.messageTooLong,
    });
    expect(harness.inserts).not.toHaveBeenCalled();
  });

  it("swallows a filled honeypot without writing", async () => {
    const result = readResult(
      await submit({ ...valid, website: "https://spam.test" }),
    );
    expect(result).toMatchObject({ status: 200, body: { ok: true } });
    expect(harness.inserts).not.toHaveBeenCalled();
    expect(harness.store.values.size).toBe(0);
  });

  it("returns 429 once the client passes five submissions", async () => {
    for (let i = 0; i < 5; i++) {
      const ok = readResult(
        await submit({
          ...valid,
          message: `Sporočilo številka ${i} je dovolj dolgo`,
        }),
      );
      expect(ok.body).toEqual({ ok: true });
    }

    const blocked = readResult(
      await submit({
        ...valid,
        message: "Šesto sporočilo je tudi dovolj dolgo",
      }),
    );
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ ok: false, error: feedbackCopy.rateBurst });
    expect(Number(blocked.retryAfter)).toBeGreaterThan(0);
    expect(harness.inserts).toHaveBeenCalledTimes(5);
  });

  it("does not insert a duplicate message from the same IP", async () => {
    expect(readResult(await submit(valid)).body).toEqual({ ok: true });
    const duplicate = readResult(await submit(valid));
    expect(duplicate.status).toBe(429);
    expect(duplicate.body.error).toBe(feedbackCopy.duplicate);
    expect(harness.inserts).toHaveBeenCalledOnce();
  });

  it("limits x-forwarded-for when cf-connecting-ip is absent", async () => {
    const forwarded = { "x-forwarded-for": "198.51.100.20, 10.0.0.8" };
    for (let i = 0; i < 5; i++) {
      await submit(
        { ...valid, message: `posredovano ${i} je dovolj` },
        forwarded,
        null,
      );
    }
    const blocked = readResult(
      await submit(
        { ...valid, message: "posredovano čez mejo je dovolj" },
        forwarded,
        null,
      ),
    );
    expect(blocked.status).toBe(429);

    const other = readResult(
      await submit(
        { ...valid, message: "drug posredovan naslov je dovolj" },
        { "x-forwarded-for": "198.51.100.21" },
        null,
      ),
    );
    expect(other.body).toEqual({ ok: true });
  });

  it("shows a visible error and skips the insert when the limiter fails", async () => {
    const get = harness.store.get;
    harness.store.get = async () => {
      throw new Error("kv down");
    };
    try {
      const result = readResult(await submit(valid));
      expect(result.status).toBe(503);
      expect(result.body).toEqual({
        ok: false,
        error: feedbackCopy.unavailable,
      });
      expect(harness.inserts).not.toHaveBeenCalled();
    } finally {
      harness.store.get = get;
    }
  });
});
