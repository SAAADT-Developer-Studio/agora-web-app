import { isRouteErrorResponse, Link, useLocation } from "react-router";
import { Button } from "~/components/ui/button";

/**
 * Error and 404 body. Renders a plain `div`: route boundaries sit inside the
 * layout's `<main>`, and the layout/root boundaries supply their own.
 */
export function ErrorComponent({ error }: { error: unknown }) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  let title = notFound ? "Te strani ni." : "Nekaj je šlo narobe.";
  let details = notFound
    ? "Povezava je morda zastarela ali pa je zgodba združena z drugo."
    : "Prišlo je do nepričakovane napake. Poskusite znova čez nekaj trenutkov.";
  let stack: string | undefined;
  const showHomeLink = useLocation().pathname !== "/";

  if (isRouteErrorResponse(error) && !notFound && error.statusText) {
    details = error.statusText;
  } else if (import.meta.env.DEV && error instanceof Error) {
    title = "Napaka";
    details = error.message;
    stack = error.stack;
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center px-4 py-16 text-center md:py-24">
      {notFound && (
        <p className="text-primary/60 mb-3 text-sm font-semibold tracking-widest tabular-nums">
          404
        </p>
      )}
      <h1 className="text-primary text-3xl font-bold tracking-tight text-balance md:text-4xl">
        {title}
      </h1>
      <p className="text-primary/70 mt-3 text-base text-pretty">{details}</p>
      {import.meta.env.DEV && stack && (
        <pre className="mt-6 w-full overflow-x-auto p-4 text-left text-xs">
          <code>{stack}</code>
        </pre>
      )}
      {showHomeLink && (
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button asChild className="min-h-11 px-5">
            <Link to="/">Na naslovnico</Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11 px-5">
            <Link to="/utrinki">Odpri Utrinke</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
