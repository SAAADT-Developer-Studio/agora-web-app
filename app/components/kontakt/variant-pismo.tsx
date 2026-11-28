import { Fragment } from "react";
import { ArrowRight } from "lucide-react";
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

const SENTENCE =
  "text-[1.65rem] leading-[1.2] font-bold tracking-[-0.02em] text-balance md:text-[2.6rem] md:leading-[1.15]";

/** B: a letter. The topic is part of the opening sentence; no boxes. */
export function VariantPismo() {
  const form = useFeedbackForm();

  if (form.sent) {
    return (
      <div className="max-w-4xl">
        <PageTitle />
        <div
          ref={form.doneRef}
          tabIndex={-1}
          role="status"
          className="animate-in fade-in slide-in-from-bottom-2 mt-10 duration-700 outline-none md:mt-14"
        >
          <p className={cn(SENTENCE, "text-primary")}>
            Hvala.{" "}
            <span className="text-primary/40">Sporočilo smo prejeli.</span>
          </p>
          <button
            type="button"
            onClick={form.writeAnother}
            className="text-link mt-8 text-[17px] font-semibold hover:underline"
          >
            Napiši novo sporočilo
          </button>
        </div>
        <MailLine className="mt-16" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl">
      <PageTitle />

      <form.Form ref={form.formRef} method="post" className="mt-10 md:mt-14">
        <p
          id="pismo-tema"
          className={cn(SENTENCE, "text-primary")}
          role="radiogroup"
          aria-label="O čem nam pišeš?"
        >
          <span aria-hidden>Pišem vam glede </span>
          {KINDS.map((k, i) => {
            const on = form.kind.key === k.key;
            return (
              <Fragment key={k.key}>
                <span className="whitespace-nowrap">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={k.label}
                    onClick={() => form.setKind(k.key)}
                    className={cn(
                      "focus-visible:ring-primary/40 rounded-sm text-left underline-offset-[0.18em] transition-[color,text-decoration-color] duration-300 focus-visible:ring-2 focus-visible:outline-none",
                      on
                        ? "text-primary decoration-primary underline decoration-[0.07em]"
                        : "text-primary/25 hover:text-primary/55 decoration-transparent",
                    )}
                  >
                    {k.about}
                  </button>
                  <span aria-hidden className="text-primary/25">
                    {i < KINDS.length - 1 ? "\u00A0/" : "."}
                  </span>
                </span>
                {i < KINDS.length - 1 && " "}
              </Fragment>
            );
          })}
        </p>

        <label htmlFor={form.ids.message} className="sr-only">
          Sporočilo
        </label>
        <textarea
          id={form.ids.message}
          name="message"
          required
          minLength={3}
          maxLength={MESSAGE_MAX}
          rows={5}
          placeholder={form.kind.prompt}
          onChange={(e) => form.onMessageInput(e.target.value)}
          aria-invalid={form.fieldError === "message" || undefined}
          className="text-primary placeholder:text-primary/30 border-primary/15 focus:border-primary dark:aria-invalid:border-leftred mt-10 block [field-sizing:content] min-h-48 w-full resize-none border-b bg-transparent pb-6 text-xl leading-relaxed transition-colors duration-300 outline-none aria-invalid:border-red-700 md:mt-14 md:text-2xl md:leading-relaxed"
        />
        {form.nearLimit && (
          <p className="text-primary/50 mt-2 text-right text-sm tabular-nums">
            {form.length} / {MESSAGE_MAX}
          </p>
        )}

        <div className="mt-8 flex flex-col gap-8 md:mt-10 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0 flex-1 md:max-w-md">
            <label
              htmlFor={form.ids.email}
              className="text-primary/55 block text-sm font-semibold"
            >
              Odgovor na <span className="font-normal">(neobvezno)</span>
            </label>
            <input
              id={form.ids.email}
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              maxLength={320}
              placeholder="tvoja@eposta.si"
              aria-invalid={form.fieldError === "email" || undefined}
              className="text-primary placeholder:text-primary/30 border-primary/15 focus:border-primary dark:aria-invalid:border-leftred mt-1 block h-12 w-full border-b bg-transparent text-xl transition-colors duration-300 outline-none aria-invalid:border-red-700"
            />
          </div>

          <button
            type="submit"
            disabled={form.submitting}
            className="group bg-primary text-primary-text focus-visible:ring-primary/40 focus-visible:ring-offset-surface inline-flex h-14 items-center justify-center gap-3 self-start rounded-full pr-6 pl-8 text-lg font-bold transition-[opacity,transform] duration-200 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.98] disabled:cursor-wait disabled:opacity-60 md:self-auto"
          >
            {form.submitting ? "Pošiljam …" : "Pošlji"}
            <ArrowRight className="size-5 transition-transform duration-300 ease-out group-hover:translate-x-1" />
          </button>
        </div>

        <HiddenFields form={form} />
        <ErrorLine form={form} className="mt-4" />
      </form.Form>

      <MailLine className="mt-16" />
    </div>
  );
}
