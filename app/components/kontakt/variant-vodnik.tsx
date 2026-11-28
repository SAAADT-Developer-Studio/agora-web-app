import { Check } from "lucide-react";
import { BIAS_FILL } from "~/components/mediji/shared";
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

const SCALE = [
  "left",
  "center-left",
  "center",
  "center-right",
  "right",
] as const;

/** C: topics as a guided list on the left, the composer beside it. */
export function VariantVodnik() {
  const form = useFeedbackForm();

  return (
    <>
      <PageTitle>
        Pošlji nam idejo, prijavi napako ali nam povej, kateri medij smo po
        tvoje ocenili napačno.
      </PageTitle>

      <div className="mt-10 grid gap-10 md:mt-14 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:gap-14">
        <div>
          <div
            role="radiogroup"
            aria-label="O čem nam pišeš?"
            className="border-primary/10 border-b"
          >
            {KINDS.map((k) => {
              const on = form.kind.key === k.key;
              return (
                <button
                  key={k.key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => form.setKind(k.key)}
                  className={cn(
                    "border-primary/10 group focus-visible:ring-primary/40 flex w-full items-start gap-4 border-t py-5 text-left transition-colors duration-200 focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "mt-1 grid size-5 shrink-0 place-items-center rounded-full ring-[1.5px] transition-[background-color,box-shadow] duration-200",
                      on
                        ? "bg-primary ring-primary"
                        : "ring-primary/25 group-hover:ring-primary/50",
                    )}
                  >
                    <span
                      className={cn(
                        "bg-surface size-2 rounded-full transition-transform duration-200",
                        on ? "scale-100" : "scale-0",
                      )}
                    />
                  </span>
                  <span className="min-w-0">
                    <span
                      className={cn(
                        "flex items-center gap-3 text-lg leading-tight font-bold tracking-tight transition-colors duration-200",
                        on
                          ? "text-primary"
                          : "text-primary/60 group-hover:text-primary/85",
                      )}
                    >
                      {k.label}
                      {k.key === "rating" && (
                        <span aria-hidden className="flex gap-[3px]">
                          {SCALE.map((s) => (
                            <span
                              key={s}
                              className={cn(
                                "h-3.5 w-1.5 rounded-[1.5px]",
                                BIAS_FILL[s],
                              )}
                            />
                          ))}
                        </span>
                      )}
                    </span>
                    <span className="text-primary/60 mt-1 block text-[15px] leading-snug">
                      {k.help}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <MailLine className="mt-6 hidden lg:block" />
        </div>

        <div className="lg:sticky lg:top-28 lg:self-start">
          <div className="bg-surface-light shadow-vidik ring-primary/[0.06] rounded-2xl p-5 ring-1 md:p-8">
            {form.sent ? (
              <div
                ref={form.doneRef}
                tabIndex={-1}
                role="status"
                className="animate-in fade-in flex min-h-[22rem] flex-col items-start justify-center duration-500 outline-none"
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
                <h2
                  key={form.kind.key}
                  className="text-primary animate-in fade-in slide-in-from-bottom-1 text-2xl leading-tight font-bold tracking-tight text-balance duration-300 md:text-[1.75rem]"
                >
                  {form.kind.prompt}
                </h2>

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
                  placeholder="Napiši čim bolj konkretno."
                  onChange={(e) => form.onMessageInput(e.target.value)}
                  aria-invalid={form.fieldError === "message" || undefined}
                  className={field(
                    "mt-5 min-h-48 resize-y py-3 leading-relaxed",
                  )}
                />
                {form.nearLimit && (
                  <p className="text-primary/50 mt-1.5 text-right text-sm tabular-nums">
                    {form.length} / {MESSAGE_MAX}
                  </p>
                )}

                <label
                  htmlFor={form.ids.email}
                  className="text-primary mt-5 mb-2 block text-sm font-semibold"
                >
                  E-pošta{" "}
                  <span className="text-primary/50 font-normal">
                    (neobvezno, če želiš odgovor)
                  </span>
                </label>
                <input
                  id={form.ids.email}
                  type="email"
                  name="email"
                  autoComplete="email"
                  inputMode="email"
                  maxLength={320}
                  placeholder="ime@primer.si"
                  aria-invalid={form.fieldError === "email" || undefined}
                  className={field("h-12")}
                />

                <HiddenFields form={form} />

                <button
                  type="submit"
                  disabled={form.submitting}
                  className="bg-primary text-primary-text focus-visible:ring-primary/40 focus-visible:ring-offset-surface-light mt-6 inline-flex h-12 w-full items-center justify-center rounded-full px-7 text-[15px] font-semibold transition-[opacity,transform] duration-200 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.99] disabled:cursor-wait disabled:opacity-60 sm:w-auto"
                >
                  {form.submitting ? "Pošiljam …" : "Pošlji sporočilo"}
                </button>
                <ErrorLine form={form} className="mt-3" />
              </form.Form>
            )}
          </div>
          <MailLine className="mt-6 lg:hidden" />
        </div>
      </div>
    </>
  );
}

function field(extra: string) {
  return cn(
    "bg-surface text-primary placeholder:text-primary/40 border-primary/10 block w-full rounded-xl border px-4 text-[17px] transition-[border-color,box-shadow] duration-200 outline-none",
    "hover:border-primary/25 focus:border-primary/45 focus:ring-primary/10 focus:ring-4",
    "aria-invalid:border-red-700 dark:aria-invalid:border-leftred",
    extra,
  );
}
