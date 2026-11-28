import { z } from "zod";
import {
  FEEDBACK_BODY_MAX_BYTES,
  FEEDBACK_MESSAGE_MAX,
  feedbackCopy,
} from "~/lib/feedback/messages";

const FeedbackSchema = z.object({
  kind: z.enum(["idea", "issue", "rating", "other"]),
  message: z.string().trim().min(3).max(FEEDBACK_MESSAGE_MAX),
  email: z
    .union([z.literal(""), z.email().max(320)])
    .optional()
    .transform((value) => value || null),
  pagePath: z
    .string()
    .optional()
    .transform((value) =>
      value && value.startsWith("/") && value.length <= 500 ? value : null,
    ),
  userId: z
    .string()
    .optional()
    .transform((value) => {
      if (!value) return null;
      const parsed = z.uuid().safeParse(value);
      return parsed.success ? parsed.data : null;
    }),
});

export type FeedbackSubmission = z.output<typeof FeedbackSchema>;

export type FeedbackField = "message" | "email";

export type FeedbackRejection = {
  ok: false;
  field?: FeedbackField;
  error: string;
};

export function feedbackBodyTooLarge(contentLength: string | null): boolean {
  if (!contentLength) return false;
  const size = Number(contentLength);
  return Number.isFinite(size) && size > FEEDBACK_BODY_MAX_BYTES;
}

/** Used when Content-Length is missing. File parts are rejected outright. */
export function formPayloadTooLarge(form: FormData): boolean {
  let bytes = 0;
  for (const [key, value] of form.entries()) {
    if (typeof value !== "string") return true;
    bytes += key.length + value.length;
    if (bytes > FEEDBACK_BODY_MAX_BYTES) return true;
  }
  return false;
}

export function formText(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}

/** People never see `website`. Form-filling bots do. */
export function honeypotFilled(form: FormData): boolean {
  const trap = form.get("website");
  return typeof trap === "string" && trap !== "";
}

export function parseFeedbackForm(
  form: FormData,
): { ok: true; data: FeedbackSubmission } | FeedbackRejection {
  const parsed = FeedbackSchema.safeParse({
    kind: formText(form.get("kind")),
    message: formText(form.get("message")),
    email: formText(form.get("email")),
    pagePath: formText(form.get("pagePath")),
    userId: formText(form.get("userId")),
  });

  if (!parsed.success) {
    return rejectionFor(parsed.error.issues[0]);
  }

  return { ok: true, data: parsed.data };
}

function rejectionFor(issue: z.core.$ZodIssue | undefined): FeedbackRejection {
  const field = issue?.path[0];
  if (field === "email") {
    return { ok: false, field: "email", error: feedbackCopy.emailInvalid };
  }
  if (field === "message") {
    return {
      ok: false,
      field: "message",
      error:
        issue?.code === "too_big"
          ? feedbackCopy.messageTooLong
          : feedbackCopy.messageEmpty,
    };
  }
  return { ok: false, error: feedbackCopy.kindMissing };
}
