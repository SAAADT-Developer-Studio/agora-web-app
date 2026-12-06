import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  type ShouldRevalidateFunctionArgs,
} from "react-router";
import { shouldRevalidateUtrinki } from "~/lib/utrinki/navigation";

import type { Route } from "./+types/root";
import "./app.css";
import { ErrorComponent } from "~/components/error-component";
import { RenderClockProvider } from "~/components/render-clock";
import { Suspense, useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "~/components/ui/tooltip";
import { Toaster } from "sonner";
import { readAnonymousUserId } from "~/lib/anonymousUserId";

export const links: Route.LinksFunction = () => [
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  {
    rel: "preconnect",
    href: "https://fonts.gstatic.com",
    crossOrigin: "anonymous",
  },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap",
  },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Sarabun:wght@500;600;700&display=swap",
  },
  {
    rel: "alternate",
    type: "application/rss+xml",
    href: "/rss.xml",
    title: "Vidik — RSS vir",
  },
  {
    rel: "alternate",
    type: "text/plain",
    href: "/llms.txt",
    title: "llms.txt",
  },
];

function initTheme() {
  let theme = localStorage.getItem("theme");
  if (!theme) {
    theme = window.matchMedia(`(prefers-color-scheme: dark)`).matches
      ? `dark`
      : `light`;
  } else {
    theme = JSON.parse(theme) as string;
  }
  document.documentElement.classList.add(theme);
  localStorage.setItem("theme", JSON.stringify(theme));
}

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sl" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
        <script
          suppressHydrationWarning
        >{`(${initTheme.toString()})()`}</script>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/site.webmanifest" />
        <meta name="theme-color" content="#FFFFFF" />

        <meta name="format-detection" content="telephone=no" />
        <meta httpEquiv="x-ua-compatible" content="ie=edge" />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        {import.meta.env.PROD && (
          <script suppressHydrationWarning>
            {`!function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagPayload isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey getNextSurveyStep identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException loadToolbar get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing debug".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
    posthog.init('phc_iJYlDXqJPqKDriu5OGgnHigHIm9I9XNOnxEA1DAGWFb',{api_host:'https://ingest.vidik.si', defaults:'2025-05-24'})`}
          </script>
        )}
        <Scripts />
      </body>
    </html>
  );
}

const queryClient = new QueryClient();

export function loader() {
  return { renderedAt: new Date().toISOString() };
}

/** A swipe only changes `?zgodba=`. The root loader must not refetch for that. */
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

export default function App({ loaderData }: Route.ComponentProps) {
  useEffect(() => {
    try {
      const userId = readAnonymousUserId(localStorage);
      window.posthog?.identify(
        userId,
        { last_visit_date: new Date() }, // updates every time
        { created_date: new Date() }, // sets only once
      );
    } catch {
      // Storage can throw in private mode; analytics then stay anonymous.
    }
  }, []);

  return (
    // This suspense is here so that in case of hydration errors, react does not rerender the head (it only rerenders from the closest Suspense boundary down)
    <RenderClockProvider renderedAt={loaderData.renderedAt}>
      <QueryClientProvider client={queryClient}>
        <Suspense>
          <TooltipProvider>
            {/* Dark glass, centred under the header: the same in both themes
                and never over the reel's action row. */}
            <Toaster
              position="top-center"
              offset={{ top: 68 }}
              mobileOffset={{ top: 64, left: 12, right: 12 }}
              toastOptions={{
                unstyled: true,
                classNames: {
                  toast:
                    "flex w-full items-center gap-2.5 rounded-2xl bg-[#1b1b1b]/95 px-4 py-3 text-[14px] leading-5 font-semibold text-white shadow-[0_12px_32px_-10px_rgba(0,0,0,0.6)] ring-1 ring-white/10 backdrop-blur-md",
                  icon: "text-[#6cb8ff] [&>svg]:size-[18px]",
                  error: "[&_[data-icon]]:text-[#ff8a89]",
                  actionButton:
                    "ml-auto shrink-0 cursor-pointer rounded-full px-2 py-1 text-[14px] font-bold text-[#6cb8ff] transition-colors hover:bg-white/10",
                },
              }}
            />
            <Outlet />
          </TooltipProvider>
        </Suspense>
      </QueryClientProvider>
    </RenderClockProvider>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <ErrorComponent error={error} />;
}
