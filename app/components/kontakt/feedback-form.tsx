import { useEffect, useId, useRef, useState } from "react";
import { useFetcher, useSearchParams } from "react-router";
import { readAnonymousUserId } from "~/lib/anonymousUserId";

export const MESSAGE_MAX = 5000;
export const CONTACT_EMAIL = "info@vidik.si";

/** Keys match the `ck_feedback_kind` constraint on the `feedback` table. */
export const KINDS = [
  {
    key: "idea",
    param: "ideja",
    label: "Ideja",
    /** Completes "Pišem vam glede …" in the letter version. */
    about: "ideje",
    prompt: "Kaj bi na Vidiku dodal ali spremenil?",
    help: "Rubrika, funkcija ali medij, ki ga pogrešaš.",
  },
  {
    key: "issue",
    param: "napaka",
    label: "Napaka na strani",
    about: "napake na strani",
    prompt: "Kaj je šlo narobe in na kateri strani?",
    help: "Nekaj ne deluje ali je narobe prikazano. Napiši, kje.",
  },
  {
    key: "rating",
    param: "ocena",
    label: "Ocena medija",
    about: "ocene medija",
    prompt: "Kateri medij in zakaj se ti zdi ocena napačna?",
    help: "Misliš, da ima medij napačno oceno usmeritve.",
  },
  {
    key: "other",
    param: "drugo",
    label: "Drugo",
    about: "nečesa drugega",
    prompt: "Napiši sporočilo.",
    help: "Vprašanja in vse ostalo.",
  },
] as const;

export type Kind = (typeof KINDS)[number];
export type KindKey = Kind["key"];

export type ActionResult =
  | { ok: true }
  | { ok: false; field?: "message" | "email"; error: string };

function initialKind(param: string | null): KindKey {
  return KINDS.find((k) => k.param === param || k.key === param)?.key ?? "idea";
}

/**
 * Everything the contact form needs, independent of how it looks: the
 * fetcher, chosen topic, sent/error state, and the hidden context fields.
 */
export function useFeedbackForm() {
  const fetcher = useFetcher<ActionResult>();
  const [searchParams] = useSearchParams();
  const [kindKey, setKind] = useState<KindKey>(() =>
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

  const failure = result && !result.ok && !submitting ? result : null;

  return {
    Form: fetcher.Form,
    formRef,
    doneRef,
    ids,
    kind: KINDS.find((k) => k.key === kindKey) ?? KINDS[0],
    setKind,
    submitting,
    sent,
    writeAnother: () => setSentCount(0),
    length,
    onMessageInput: (value: string) => setLength(value.length),
    nearLimit: length > MESSAGE_MAX - 500,
    fieldError: failure?.field,
    error: failure?.error ?? null,
    context,
  };
}

export type FeedbackForm = ReturnType<typeof useFeedbackForm>;

/** Topic radio value, referring page, anonymous id and the bot trap. */
export function HiddenFields({ form }: { form: FeedbackForm }) {
  return (
    <>
      <input type="hidden" name="kind" value={form.kind.key} />
      <input type="hidden" name="pagePath" value={form.context.pagePath} />
      <input type="hidden" name="userId" value={form.context.userId} />
      <div
        aria-hidden
        className="absolute -left-[9999px] h-px w-px overflow-hidden"
      >
        <label>
          Spletna stran
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
    </>
  );
}

export function ErrorLine({
  form,
  className,
}: {
  form: FeedbackForm;
  className?: string;
}) {
  if (!form.error) return null;
  return (
    <p
      id={form.ids.error}
      role="alert"
      className={
        "dark:text-leftred text-sm font-medium text-red-700 " +
        (className ?? "")
      }
    >
      {form.error}
    </p>
  );
}

export function MailLine({ className }: { className?: string }) {
  return (
    <p className={"text-primary/60 text-[15px] " + (className ?? "")}>
      Raje po e-pošti? Piši na{" "}
      <a
        href={`mailto:${CONTACT_EMAIL}`}
        className="text-primary decoration-primary/30 hover:decoration-primary font-semibold underline underline-offset-4 transition-colors duration-200"
      >
        {CONTACT_EMAIL}
      </a>
      .
    </p>
  );
}
