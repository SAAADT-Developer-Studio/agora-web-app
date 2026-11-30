import type { Route } from "./+types/not-found";
import { data } from "react-router";
import { ErrorComponent } from "~/components/error-component";

/**
 * Catch-all inside the site layout, so an unknown URL keeps the header, nav
 * and footer instead of falling through to the bare root error page.
 */
export function loader() {
  throw data(null, { status: 404 });
}

export function meta(): Route.MetaDescriptors {
  return [
    { title: "Stran ni najdena | Vidik" },
    { name: "robots", content: "noindex" },
  ];
}

export default function NotFound() {
  return null;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <ErrorComponent error={error} />;
}
