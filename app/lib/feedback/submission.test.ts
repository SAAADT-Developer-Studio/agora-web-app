import { describe, expect, it } from "vitest";
import { FEEDBACK_BODY_MAX_BYTES, feedbackCopy } from "~/lib/feedback/messages";
import {
  feedbackBodyTooLarge,
  formPayloadTooLarge,
  parseFeedbackForm,
} from "~/lib/feedback/submission";

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

describe("feedback validation", () => {
  it("accepts a trimmed message and optional email", () => {
    const parsed = parseFeedbackForm(
      form({
        kind: "rating",
        message: "  Ocena medija je napačna  ",
        email: "bralec@example.si",
        pagePath: "/mediji",
        userId: "11111111-1111-4111-8111-111111111111",
      }),
    );
    expect(parsed).toEqual({
      ok: true,
      data: {
        kind: "rating",
        message: "Ocena medija je napačna",
        email: "bralec@example.si",
        pagePath: "/mediji",
        userId: "11111111-1111-4111-8111-111111111111",
      },
    });
  });

  it("rejects empty and whitespace-only messages", () => {
    for (const message of ["", "   ", "\n\t "]) {
      const parsed = parseFeedbackForm(form({ kind: "idea", message }));
      expect(parsed).toMatchObject({
        ok: false,
        field: "message",
        error: feedbackCopy.messageEmpty,
      });
    }
  });

  it("rejects a message over the length cap", () => {
    const parsed = parseFeedbackForm(
      form({ kind: "idea", message: "a".repeat(5001) }),
    );
    expect(parsed).toEqual({
      ok: false,
      field: "message",
      error: feedbackCopy.messageTooLong,
    });
  });

  it("rejects an invalid email and a missing topic", () => {
    expect(
      parseFeedbackForm(
        form({ kind: "idea", message: "Dovolj dolgo", email: "ne-velja" }),
      ),
    ).toEqual({
      ok: false,
      field: "email",
      error: feedbackCopy.emailInvalid,
    });

    expect(
      parseFeedbackForm(form({ kind: "spam", message: "Dovolj dolgo" })),
    ).toEqual({
      ok: false,
      error: feedbackCopy.kindMissing,
    });
  });

  it("drops a page path or user id that cannot be stored", () => {
    const parsed = parseFeedbackForm(
      form({
        kind: "other",
        message: "Dovolj dolgo",
        pagePath: "https://evil.example",
        userId: "not-a-uuid",
      }),
    );
    expect(parsed).toMatchObject({
      ok: true,
      data: { pagePath: null, userId: null, email: null },
    });
  });

  it("treats an oversized content-length as too large", () => {
    expect(feedbackBodyTooLarge(null)).toBe(false);
    expect(feedbackBodyTooLarge("12")).toBe(false);
    expect(feedbackBodyTooLarge(String(FEEDBACK_BODY_MAX_BYTES))).toBe(false);
    expect(feedbackBodyTooLarge(String(FEEDBACK_BODY_MAX_BYTES + 1))).toBe(
      true,
    );
    expect(feedbackBodyTooLarge("nope")).toBe(false);

    const oversized = new FormData();
    oversized.set("kind", "idea");
    oversized.set("message", "x".repeat(FEEDBACK_BODY_MAX_BYTES));
    expect(formPayloadTooLarge(oversized)).toBe(true);

    const small = new FormData();
    small.set("kind", "idea");
    small.set("message", "Dovolj dolgo");
    expect(formPayloadTooLarge(small)).toBe(false);
  });
});
