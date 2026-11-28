import { Check } from "lucide-react";
import { cn } from "~/lib/utils";
import {
  ErrorLine,
  HiddenFields,
  KINDS,
  MESSAGE_MAX,
  MailLine,
  useFeedbackForm,
} from "./feedback-form";
import { PageTitle } from "./shared";

const CARD =
  "bg-surface-light shadow-vidik ring-primary/[0.06] rounded-2xl ring-1";

/** A: one compose card. Topic, message, email and send in a single panel. */
export function VariantKartica() {
  const form = useFeedbackForm();

  return (
    <div className="max-w-2xl">
      <PageTitle>
        Pošlji nam idejo, prijavi napako ali nam povej, kateri medij smo po
        tvoje ocenili napačno.
      </PageTitle>

      <div className="mt-10 md:mt-14">
        {form.sent ? (
          <div
            ref={form.doneRef}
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
              onClick={form.writeAnother}
              className="text-link mt-4 text-[15px] font-semibold hover:underline"
            >
              Napiši novo sporočilo
            </button>
          </div>
        ) : (
          <form.Form ref={form.formRef} method="post">
            <div
              className={cn(
                CARD,
                "focus-within:ring-primary/20 overflow-hidden transition-shadow duration-300",
                form.fieldError === "message" &&
                  "dark:ring-leftred/60 ring-red-700/50",
              )}
            >
              <div
                role="radiogroup"
                aria-label="O čem nam pišeš?"
                className="flex flex-wrap gap-1.5 px-4 pt-4 md:px-6 md:pt-5"
              >
                {KINDS.map((k) => (
                  <button
                    key={k.key}
                    type="button"
                    role="radio"
                    aria-checked={form.kind.key === k.key}
                    onClick={() => form.setKind(k.key)}
                    className={cn(
                      "focus-visible:ring-primary/40 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors duration-200 focus-visible:ring-2 focus-visible:outline-none",
                      form.kind.key === k.key
                        ? "bg-primary text-primary-text"
                        : "text-primary/60 hover:bg-primary/[0.06] hover:text-primary",
                    )}
                  >
                    {k.label}
                  </button>
                ))}
              </div>

              <label htmlFor={form.ids.message} className="sr-only">
                Sporočilo
              </label>
              <textarea
                id={form.ids.message}
                name="message"
                required
                minLength={3}
                maxLength={MESSAGE_MAX}
                rows={7}
                placeholder={form.kind.prompt}
                onChange={(e) => form.onMessageInput(e.target.value)}
                aria-invalid={form.fieldError === "message" || undefined}
                className="text-primary placeholder:text-primary/35 block min-h-52 w-full resize-none bg-transparent px-4 pt-4 pb-2 text-lg leading-relaxed outline-none md:px-6"
              />

              <div className="border-primary/[0.08] flex flex-col gap-3 border-t px-4 py-3 sm:flex-row sm:items-center md:px-6">
                <label htmlFor={form.ids.email} className="sr-only">
                  E-pošta za odgovor (neobvezno)
                </label>
                <input
                  id={form.ids.email}
                  type="email"
                  name="email"
                  autoComplete="email"
                  inputMode="email"
                  maxLength={320}
                  placeholder="E-pošta za odgovor (neobvezno)"
                  aria-invalid={form.fieldError === "email" || undefined}
                  className="text-primary placeholder:text-primary/40 dark:aria-invalid:decoration-leftred h-11 w-full min-w-0 shrink-0 bg-transparent text-[15px] outline-none aria-invalid:underline aria-invalid:decoration-red-700 aria-invalid:decoration-wavy aria-invalid:underline-offset-4 sm:w-auto sm:flex-1"
                />
                <div className="flex items-center justify-between gap-4 sm:justify-end">
                  {form.nearLimit && (
                    <span className="text-primary/50 text-sm tabular-nums">
                      {form.length} / {MESSAGE_MAX}
                    </span>
                  )}
                  <button
                    type="submit"
                    disabled={form.submitting}
                    className="bg-primary text-primary-text focus-visible:ring-primary/40 focus-visible:ring-offset-surface-light ml-auto inline-flex h-11 items-center justify-center rounded-full px-6 text-[15px] font-semibold transition-[opacity,transform] duration-200 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.98] disabled:cursor-wait disabled:opacity-60"
                  >
                    {form.submitting ? "Pošiljam …" : "Pošlji"}
                  </button>
                </div>
              </div>
            </div>
            <HiddenFields form={form} />
            <ErrorLine form={form} className="mt-3" />
          </form.Form>
        )}
      </div>

      <MailLine className="mt-8" />
    </div>
  );
}
