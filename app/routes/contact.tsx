import { useEffect, useId, useRef, useState } from "react";
import { data, useFetcher, useSearchParams } from "react-router";
import { Check } from "lucide-react";
import { ErrorComponent } from "~/components/error-component";
import { feedback } from "~/drizzle/schema";
import { readAnonymousUserId } from "~/lib/anonymousUserId";
import { getAppContext } from "~/lib/appContext";
import {
  enforceFeedbackRateLimit,
  feedbackClientKey,
} from "~/lib/feedback/rateLimit";
import {
  FEEDBACK_MESSAGE_MAX as MESSAGE_MAX,
  feedbackCopy,
} from "~/lib/feedback/messages";
import {
  feedbackBodyTooLarge,
  formPayloadTooLarge,
  honeypotFilled,
  parseFeedbackForm,
} from "~/lib/feedback/submission";
import { getSeoMetas } from "~/lib/seo";
import { cn } from "~/lib/utils";
import type { Route } from "./+types/contact";

const CONTACT_EMAIL = "info@vidik.si";

/** Keys match the `ck_feedback_kind` constraint on the `feedback` table. */
const KINDS = [
  {
    key: "idea",
    param: "ideja",
    label: "Ideja",
    placeholder: "Kaj bi na Vidiku dodal ali spremenil?",
  },
  {
    key: "issue",
    param: "napaka",
    label: "Napaka na strani",
    placeholder: "Kaj je šlo narobe in na kateri strani?",
  },
  {
    key: "rating",
    param: "ocena",
    label: "Ocena medija",
    placeholder: "Kateri medij in zakaj se ti zdi ocena napačna?",
  },
  {
    key: "other",
    param: "drugo",
    label: "Drugo",
    placeholder: "Napiši sporočilo.",
  },
] as const;

type KindKey = (typeof KINDS)[number]["key"];

type ActionResult =
  | { ok: true }
  | { ok: false; field?: "message" | "email"; error: string };

export async function action({ request, context }: Route.ActionArgs) {
  if (feedbackBodyTooLarge(request.headers.get("content-length"))) {
    return reject(400, {
      field: "message",
      error: feedbackCopy.messageTooLong,
    });
  }

  const form = await request.formData();
  if (formPayloadTooLarge(form)) {
    return reject(400, {
      field: "message",
      error: feedbackCopy.messageTooLong,
    });
  }

  if (honeypotFilled(form)) {
    return { ok: true } satisfies ActionResult;
  }

  const parsed = parseFeedbackForm(form);
  if (!parsed.ok) {
    return reject(400, parsed);
  }

  const { db, measurer, cloudflare } = getAppContext(context);
  const kv = cloudflare.env.VIDIK_CACHE;

  let decision;
  try {
    decision = await enforceFeedbackRateLimit({
      store: {
        get: (key) => kv.get(key),
        put: (key, value, options) => kv.put(key, value, options),
      },
      clientKey: feedbackClientKey(request),
      message: parsed.data.message,
      kind: parsed.data.kind,
      keyPrefix: import.meta.env.DEV
        ? "dev"
        : cloudflare.env.ENVIRONMENT || "prod",
    });
  } catch (error) {
    console.error("kontakt: rate limit check failed", error);
    return reject(503, { error: feedbackCopy.unavailable });
  }

  if (!decision.allowed) {
    return reject(
      429,
      { error: decision.error },
      { "Retry-After": String(decision.retryAfterSeconds) },
    );
  }

  try {
    await measurer.time("feedback-insert", () =>
      db.insert(feedback).values({
        ...parsed.data,
        userAgent: request.headers.get("user-agent")?.slice(0, 500) ?? null,
      }),
    );
  } catch (error) {
    console.error("kontakt: feedback insert failed", error);
    return reject(500, {
      error: `Sporočila nismo mogli shraniti. Poskusi znova ali piši na ${CONTACT_EMAIL}.`,
    });
  }

  return { ok: true } satisfies ActionResult;
}

function reject(
  status: number,
  body: { error: string; field?: "message" | "email" },
  responseHeaders?: HeadersInit,
) {
  const result: ActionResult = body.field
    ? { ok: false, field: body.field, error: body.error }
    : { ok: false, error: body.error };
  return data(result, { status, headers: responseHeaders });
}

export function headers() {
  // Prevent caching, for now, since we have some sort of caching issue
  return {
    "Cache-Control": "max-age=0, must-revalidate",
  };
}

export default function ContactPage({}: Route.ComponentProps) {
  return (
    <div className="mx-auto max-w-6xl pt-2 pb-12 md:pt-8">
      <div className="max-w-2xl">
        <header>
          <h1 className="text-primary text-[2.1rem] leading-[1.05] font-bold tracking-tight text-balance md:text-6xl">
            Kontakt
          </h1>
          <p className="text-primary/75 mt-5 text-lg leading-snug md:text-xl">
            Pošlji nam idejo, prijavi napako ali nam povej, kateri medij smo po
            tvoje ocenili napačno.
          </p>
        </header>

        <div className="mt-10 md:mt-14">
          <FeedbackForm />
        </div>

        <p className="text-primary/70 mt-8 text-[15px]">
          Raje po e-pošti? Piši na{" "}
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="text-primary decoration-primary/30 hover:decoration-primary font-semibold underline underline-offset-4 transition-colors duration-200"
          >
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      </div>
    </div>
  );
}

function initialKind(param: string | null): KindKey {
  return KINDS.find((k) => k.param === param || k.key === param)?.key ?? "idea";
}

const CARD =
  "bg-surface-light shadow-vidik ring-primary/[0.06] rounded-2xl ring-1";

function FeedbackForm() {
  const fetcher = useFetcher<ActionResult>();
  const [searchParams] = useSearchParams();
  const [kind, setKind] = useState<KindKey>(() =>
    initialKind(searchParams.get("tema")),
  );
  const [length, setLength] = useState(0);
  const [sentCount, setSentCount] = useState(0);
  const [context, setContext] = useState({ pagePath: "", userId: "" });
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const ids = { message: useId(), email: useId(), error: useId() };

  const submitting = fetcher.state !== "idle";
  const result = fetcher.data;
  const sent = !submitting && result?.ok === true && sentCount > 0;

  useEffect(() => {
    let pagePath = "";
    try {
      const ref = document.referrer ? new URL(document.referrer) : null;
      if (
        ref &&
        ref.origin === location.origin &&
        ref.pathname !== "/kontakt"
      ) {
        pagePath = ref.pathname + ref.search;
      }
    } catch {}
    let userId = "";
    try {
      userId = readAnonymousUserId(localStorage);
    } catch {}
    setContext({ pagePath, userId });
  }, []);

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.ok) {
      setSentCount((n) => n + 1);
      formRef.current?.reset();
      setLength(0);
    }
  }, [fetcher.state, fetcher.data]);

  useEffect(() => {
    if (sent) doneRef.current?.focus();
  }, [sent]);

  if (sent) {
    return (
      <div
        ref={doneRef}
        tabIndex={-1}
        role="status"
        className={cn(
          CARD,
          "animate-in fade-in zoom-in-[0.98] flex min-h-80 flex-col items-start justify-center px-6 py-10 duration-500 outline-none md:px-10",
        )}
      >
        <span className="bg-vidikgreen grid size-11 place-items-center rounded-full text-white">
          <Check className="size-6" strokeWidth={2.5} />
        </span>
        <p className="text-primary mt-5 text-2xl font-bold tracking-tight md:text-3xl">
          Hvala, sporočilo smo prejeli.
        </p>
        <button
          type="button"
          onClick={() => setSentCount(0)}
          className="text-link mt-4 text-[15px] font-semibold hover:underline"
        >
          Napiši novo sporočilo
        </button>
      </div>
    );
  }

  const active = KINDS.find((k) => k.key === kind) ?? KINDS[0];
  const failure = result && !result.ok && !submitting ? result : null;
  const fieldError = failure?.field;
  const error = failure?.error ?? null;

  return (
    <fetcher.Form
      ref={formRef}
      method="post"
      aria-describedby={error ? ids.error : undefined}
    >
      <div
        className={cn(
          CARD,
          "focus-within:ring-primary/20 overflow-hidden transition-shadow duration-300",
          fieldError === "message" && "dark:ring-leftred/60 ring-red-700/50",
        )}
      >
        <fieldset className="px-4 pt-4 md:px-6 md:pt-5">
          <legend className="sr-only">O čem nam pišeš?</legend>
          <div className="flex flex-wrap gap-1.5">
            {KINDS.map((k) => (
              <label
                key={k.key}
                className={cn(
                  "has-focus-visible:ring-primary/40 flex min-h-10 cursor-pointer items-center rounded-full px-4 text-sm font-semibold transition-colors duration-200 select-none has-focus-visible:ring-2",
                  kind === k.key
                    ? "bg-primary text-primary-text"
                    : "text-primary/70 hover:bg-primary/[0.06] hover:text-primary",
                )}
              >
                <input
                  type="radio"
                  name="kind"
                  value={k.key}
                  checked={kind === k.key}
                  onChange={() => setKind(k.key)}
                  className="sr-only"
                />
                {k.label}
              </label>
            ))}
          </div>
        </fieldset>

        <label htmlFor={ids.message} className="sr-only">
          Sporočilo
        </label>
        <textarea
          id={ids.message}
          name="message"
          required
          minLength={3}
          maxLength={MESSAGE_MAX}
          rows={7}
          placeholder={active.placeholder}
          onChange={(e) => setLength(e.target.value.length)}
          aria-invalid={fieldError === "message" || undefined}
          aria-errormessage={
            fieldError === "message" && error ? ids.error : undefined
          }
          className="text-primary placeholder:text-primary/70 block min-h-52 w-full resize-none bg-transparent px-4 pt-4 pb-2 text-lg leading-relaxed outline-none md:px-6"
        />

        <div className="border-primary/[0.08] border-t px-4 py-3 md:px-6">
          {error && (
            <p
              id={ids.error}
              role="alert"
              className="dark:text-leftred mb-3 text-sm font-medium text-pretty text-red-700"
            >
              {error}
            </p>
          )}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label htmlFor={ids.email} className="sr-only">
              E-pošta za odgovor (neobvezno)
            </label>
            <input
              id={ids.email}
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              maxLength={320}
              placeholder="E-pošta za odgovor (neobvezno)"
              aria-invalid={fieldError === "email" || undefined}
              aria-errormessage={
                fieldError === "email" && error ? ids.error : undefined
              }
              className="text-primary placeholder:text-primary/70 dark:aria-invalid:decoration-leftred focus-visible:border-primary/40 h-11 w-full min-w-0 shrink-0 border-b border-transparent bg-transparent text-[15px] outline-none aria-invalid:underline aria-invalid:decoration-red-700 aria-invalid:decoration-wavy aria-invalid:underline-offset-4 sm:w-auto sm:flex-1"
            />
            <div className="flex items-center justify-between gap-4 sm:justify-end">
              {length > MESSAGE_MAX - 500 && (
                <span
                  className={cn(
                    "text-primary/70 text-sm tabular-nums",
                    length >= MESSAGE_MAX && "dark:text-leftred text-red-700",
                  )}
                >
                  {length} / {MESSAGE_MAX}
                </span>
              )}
              <button
                type="submit"
                disabled={submitting}
                aria-describedby={error ? ids.error : undefined}
                className="bg-primary text-primary-text focus-visible:ring-primary/40 focus-visible:ring-offset-surface-light ml-auto inline-flex h-11 items-center justify-center rounded-full px-6 text-[15px] font-semibold transition-[opacity,transform] duration-200 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.98] disabled:cursor-wait disabled:opacity-60"
              >
                {submitting ? "Pošiljam …" : "Pošlji"}
              </button>
            </div>
          </div>
        </div>
      </div>

      <input type="hidden" name="pagePath" value={context.pagePath} />
      <input type="hidden" name="userId" value={context.userId} />
      <div
        aria-hidden
        className="absolute -left-[9999px] h-px w-px overflow-hidden"
      >
        <label>
          Spletna stran
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
    </fetcher.Form>
  );
}

export function meta({ location }: Route.MetaArgs): Route.MetaDescriptors {
  return getSeoMetas({
    title: "Kontakt | Vidik",
    description:
      "Pošlji nam idejo, prijavi napako ali predlagaj popravek ocene medija. Ali pa nam piši na info@vidik.si.",
    pathname: location.pathname,
    ogType: "website",
  });
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <ErrorComponent error={error} />;
}
