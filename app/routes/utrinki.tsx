import type { Route } from "./+types/utrinki";
import { data, type ShouldRevalidateFunctionArgs } from "react-router";
import { shouldRevalidateUtrinki } from "~/lib/utrinki/navigation";
import type { ReactNode } from "react";
import { ErrorComponent } from "~/components/error-component";
import { Header } from "~/components/header";
import { UtrinkiFeed } from "~/components/utrinki/feed";
import { UtrinkiSkeleton } from "~/components/utrinki/states";
import { getSeoMetas } from "~/lib/seo";
import { storyHook } from "~/lib/utrinki/model";
import { readUtrinkiPage } from "~/lib/utrinki/readPage";

export function links() {
  return [
    {
      rel: "stylesheet",
      href: "https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400;600;700&display=swap",
    },
  ];
}

export function meta({ loaderData, location }: Route.MetaArgs) {
  // A reader's saved list is theirs, not a page to index.
  const noindex = loaderData?.saved === true;
  // A link to one story (`?zgodba=`) previews that story when shared.
  const story = loaderData?.focus !== undefined ? loaderData.stories[0] : null;
  if (story) {
    const hook = storyHook(story.bias, story.providerCount);
    return getSeoMetas({
      title: `${story.title} | Utrinki | Vidik`,
      description: hook
        ? `${hook.text}. ${story.coverageLabel}.`
        : `${story.coverageLabel}. Kako o tem poročajo slovenski mediji.`,
      pathname: location.pathname,
      image: story.imageUrl ?? undefined,
      ogType: "article",
      noindex,
    });
  }
  return getSeoMetas({
    title: "Utrinki | Vidik",
    description:
      "Kratki sklopi slovenskih novic: kaj se je zgodilo in kako o tem poročajo mediji.",
    pathname: location.pathname,
    ogType: "website",
    noindex,
  });
}

export function headers({ loaderHeaders }: Route.HeadersArgs) {
  return loaderHeaders;
}

/** Swiping updates `?zgodba=` without reloading the cards already on screen. */
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  return shouldRevalidateUtrinki({
    current: currentUrl,
    next: nextUrl,
    defaultShouldRevalidate,
  });
}

export async function loader({ request, context }: Route.LoaderArgs) {
  const { page, cacheControl } = await readUtrinkiPage(request, context);
  return data(page, {
    headers: { "Cache-Control": cacheControl },
  });
}

/** The site header on top, the reel filling the rest of the screen. */
function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Header categories={false} />
      {children}
    </div>
  );
}

export function HydrateFallback() {
  return (
    <Frame>
      <UtrinkiSkeleton />
    </Frame>
  );
}

export default function UtrinkiRoute({ loaderData }: Route.ComponentProps) {
  return (
    <Frame>
      <UtrinkiFeed page={loaderData} />
    </Frame>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-3 py-4 md:px-6">
        <ErrorComponent error={error} />
      </main>
    </>
  );
}
