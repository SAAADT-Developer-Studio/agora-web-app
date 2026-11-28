import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link, data, href, useFetcher, useSearchParams } from "react-router";
import { ArrowUpRight, Check } from "lucide-react";
import { z } from "zod";
import { ErrorComponent } from "~/components/error-component";
import { feedback } from "~/drizzle/schema";
import { readAnonymousUserId } from "~/lib/anonymousUserId";
import { getAppContext } from "~/lib/appContext";
import { getSeoMetas } from "~/lib/seo";
import { cn } from "~/lib/utils";
import type { Route } from "./+types/contact";

const MESSAGE_MAX = 5000;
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

const FeedbackSchema = z.object({
  kind: z.enum(["idea", "issue", "rating", "other"]),
  message: z.string().trim().min(3).max(MESSAGE_MAX),
  email: z
    .union([z.literal(""), z.email().max(320)])
    .optional()
    .transform((v) => v || null),
  pagePath: z
    .string()
    .max(500)
    .optional()
    .transform((v) => (v && v.startsWith("/") ? v : null)),
  userId: z
    .union([z.literal(""), z.uuid()])
    .optional()
    .transform((v) => v || null),
});

type ActionResult =
  | { ok: true }
  | { ok: false; field?: "message" | "email"; error: string };

export async function action({ request, context }: Route.ActionArgs) {
  const form = await request.formData();

  // Honeypot: people never see this field, form-filling bots do.
  const trap = form.get("website");
  if (typeof trap === "string" && trap !== "") {
    return { ok: true } satisfies ActionResult;
  }

  const parsed = FeedbackSchema.safeParse({
    kind: form.get("kind"),
    message: form.get("message") ?? "",
    email: form.get("email") ?? "",
    pagePath: form.get("pagePath") ?? "",
    userId: form.get("userId") ?? "",
  });

  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path[0];
    const result: ActionResult =
      field === "email"
        ? {
            ok: false,
            field: "email",
            error:
              "E-poštni naslov ni veljaven. Popravi ga ali pusti polje prazno.",
          }
        : field === "message"
          ? {
              ok: false,
              field: "message",
              error: "Sporočilo je prazno ali predolgo.",
            }
          : { ok: false, error: "Izberi, o čem nam pišeš." };
    return data(result, { status: 400 });
  }

  const { db, measurer } = getAppContext(context);
  try {
    await measurer.time("feedback-insert", () =>
      db.insert(feedback).values({
        ...parsed.data,
        userAgent: request.headers.get("user-agent")?.slice(0, 500) ?? null,
      }),
    );
  } catch (error) {
    console.error("kontakt: feedback insert failed", error);
    return data(
      {
        ok: false,
        error: `Sporočila nismo mogli shraniti. Poskusi znova ali piši na ${CONTACT_EMAIL}.`,
      } satisfies ActionResult,
      { status: 500 },
    );
  }

  return { ok: true } satisfies ActionResult;
}

export function headers() {
  // Prevent caching, for now, since we have some sort of caching issue
  return {
    "Cache-Control": "max-age=0, must-revalidate",
  };
}

export default function ContactPage({}: Route.ComponentProps) {
  return (
    <div className="mx-auto max-w-6xl px-1 pt-2 pb-32 md:pt-8">
      <header className="max-w-3xl">
        <h1 className="text-primary text-[2.1rem] leading-[1.05] font-bold tracking-tight text-balance md:text-6xl">
          Kontakt
        </h1>
        <p className="text-primary/75 mt-5 max-w-2xl text-lg leading-snug md:text-xl">
          Imaš vprašanje, idejo ali si opazil napako? Napiši nam spodaj ali nam
          pošlji e-pošto.
        </p>
      </header>

      <div className="mt-12 grid gap-16 md:mt-16 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-20">
        <section aria-labelledby="sporocilo" className="max-w-2xl">
          <SectionTitle id="sporocilo">Sporoči nam</SectionTitle>
          <FeedbackForm />
        </section>

        <aside className="lg:pt-2">
          <SectionTitle as="h2" small>
            Raje po e-pošti
          </SectionTitle>
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="group text-primary decoration-primary/25 hover:decoration-primary inline-flex items-center gap-1.5 text-xl font-bold tracking-tight underline decoration-2 underline-offset-[6px] transition-colors duration-200"
          >
            {CONTACT_EMAIL}
            <ArrowUpRight className="text-primary/40 group-hover:text-primary size-5 transition-colors duration-200" />
          </a>

          <dl className="border-primary/10 mt-10 border-b">
            <Row name="Ocena medija se ti zdi napačna?">
              Na strani vsakega medija lahko oddaš svoj glas.{" "}
              <Link
                to={href("/mediji")}
                className="text-link font-semibold hover:underline"
              >
                Vsi mediji
              </Link>
            </Row>
            <Row name="Kako ocenjujemo">
              Lestvica, viri ocen in izračun pokritosti so opisani v{" "}
              <Link
                to={href("/metodologija")}
                className="text-link font-semibold hover:underline"
              >
                metodologiji
              </Link>
              .
            </Row>
            <Row name="Kaj shranimo">
              Kaj se ob pošiljanju shrani, piše v{" "}
              <Link
                to={href("/politika-zasebnosti")}
                className="text-link font-semibold hover:underline"
              >
                politiki zasebnosti
              </Link>
              .
            </Row>
          </dl>
        </aside>
      </div>
    </div>
  );
}

function initialKind(param: string | null): KindKey {
  return KINDS.find((k) => k.param === param || k.key === param)?.key ?? "idea";
}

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
        className="border-primary/10 animate-in fade-in slide-in-from-bottom-1 border-y py-10 duration-500 outline-none"
      >
        <div className="flex items-start gap-4">
          <span className="bg-vidikgreen mt-1 grid size-9 shrink-0 place-items-center rounded-full text-white">
            <Check className="size-5" strokeWidth={2.5} />
          </span>
          <div>
            <p className="text-primary text-2xl font-bold tracking-tight">
              Hvala, sporočilo smo prejeli.
            </p>
            <button
              type="button"
              onClick={() => setSentCount(0)}
              className="text-link mt-5 text-sm font-semibold hover:underline"
            >
              Napiši novo sporočilo
            </button>
          </div>
        </div>
      </div>
    );
  }

  const active = KINDS.find((k) => k.key === kind) ?? KINDS[0];
  const failure = result && !result.ok && !submitting ? result : null;
  const fieldError = failure?.field;
  const generalError = failure && !failure.field ? failure.error : null;

  return (
    <fetcher.Form ref={formRef} method="post" className="space-y-7">
      <fieldset>
        <legend className="text-primary mb-3 text-sm font-semibold">
          O čem nam pišeš?
        </legend>
        <div className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <label
              key={k.key}
              className={cn(
                "has-focus-visible:ring-primary/40 has-focus-visible:ring-offset-surface cursor-pointer rounded-full border px-4 py-2 text-sm font-semibold transition-colors duration-200 select-none has-focus-visible:ring-2 has-focus-visible:ring-offset-2",
                kind === k.key
                  ? "bg-primary text-primary-text border-primary"
                  : "border-primary/12 bg-surface-light text-primary/80 hover:border-primary/30 hover:text-primary",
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

      <Field
        id={ids.message}
        label="Sporočilo"
        error={fieldError === "message" ? failure?.error : null}
        hint={
          length > MESSAGE_MAX - 500 ? (
            <span
              className={cn(
                "tabular-nums",
                length > MESSAGE_MAX &&
                  "dark:text-leftred font-semibold text-red-700",
              )}
            >
              {length} / {MESSAGE_MAX}
            </span>
          ) : null
        }
      >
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
          className={inputClass("min-h-44 resize-y leading-relaxed")}
        />
      </Field>

      <Field
        id={ids.email}
        label={
          <>
            E-pošta{" "}
            <span className="text-primary/50 font-normal">(neobvezno)</span>
          </>
        }
        hint="Vpiši jo, če želiš odgovor."
        error={fieldError === "email" ? failure?.error : null}
      >
        <input
          id={ids.email}
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          maxLength={320}
          placeholder="ime@primer.si"
          aria-invalid={fieldError === "email" || undefined}
          className={inputClass("h-12")}
        />
      </Field>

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

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-1">
        <button
          type="submit"
          disabled={submitting}
          className="bg-primary text-primary-text focus-visible:ring-primary/40 focus-visible:ring-offset-surface inline-flex h-12 items-center justify-center rounded-full px-7 text-[15px] font-semibold transition-[opacity,transform] duration-200 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.98] disabled:cursor-wait disabled:opacity-60"
        >
          {submitting ? "Pošiljam …" : "Pošlji sporočilo"}
        </button>
        {generalError && (
          <p
            id={ids.error}
            role="alert"
            className="dark:text-leftred text-sm font-medium text-red-700"
          >
            {generalError}
          </p>
        )}
      </div>
    </fetcher.Form>
  );
}

function inputClass(extra: string) {
  return cn(
    "bg-surface-light text-primary placeholder:text-primary/40 border-primary/12 block w-full rounded-xl border px-4 py-3 text-[17px] transition-[border-color,box-shadow] duration-200 outline-none",
    "hover:border-primary/25 focus:border-primary/45 focus:ring-primary/10 focus:ring-4",
    "aria-invalid:border-leftred aria-invalid:focus:ring-leftred/15",
    extra,
  );
}

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="text-primary mb-2 block text-sm font-semibold"
      >
        {label}
      </label>
      {children}
      {(error || hint) && (
        <p
          className={cn(
            "mt-2 text-sm",
            error
              ? "dark:text-leftred font-medium text-red-700"
              : "text-primary/55",
          )}
          role={error ? "alert" : undefined}
        >
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

function SectionTitle({
  children,
  id,
  as: Tag = "h2",
  small,
}: {
  children: ReactNode;
  id?: string;
  as?: "h2" | "h3";
  small?: boolean;
}) {
  return (
    <Tag
      id={id}
      className={cn(
        "text-primary leading-tight font-bold tracking-tight text-balance",
        small ? "mb-4 text-xl" : "mb-6 text-2xl md:text-[2rem]",
      )}
    >
      {children}
    </Tag>
  );
}

function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="border-primary/10 border-t py-4">
      <dt className="text-primary font-semibold">{name}</dt>
      <dd className="text-primary/70 mt-1 text-[15px] leading-relaxed">
        {children}
      </dd>
    </div>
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
