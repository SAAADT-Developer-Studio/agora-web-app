import { data, useSearchParams } from "react-router";
import { z } from "zod";
import { ErrorComponent } from "~/components/error-component";
import {
  CONTACT_EMAIL,
  MESSAGE_MAX,
  type ActionResult,
} from "~/components/kontakt/feedback-form";
import { VersionSwitch, parseVersion } from "~/components/kontakt/shared";
import { VariantKartica } from "~/components/kontakt/variant-kartica";
import { VariantPismo } from "~/components/kontakt/variant-pismo";
import { VariantVodnik } from "~/components/kontakt/variant-vodnik";
import { feedback } from "~/drizzle/schema";
import { getAppContext } from "~/lib/appContext";
import { getSeoMetas } from "~/lib/seo";
import type { Route } from "./+types/contact";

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
  const [searchParams] = useSearchParams();
  const version = parseVersion(searchParams.get("v"));
  const Variant = { a: VariantKartica, b: VariantPismo, c: VariantVodnik }[
    version
  ];
  return (
    <div className="mx-auto max-w-6xl px-1 pt-2 pb-32 md:pt-8">
      {/* key: each version starts with a fresh form */}
      <Variant key={version} />
      <VersionSwitch current={version} />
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
