import type { Route } from "./+types/layout";

import { Outlet } from "react-router";
import { ErrorComponent } from "~/components/error-component";
import Footer from "~/components/footer";
import { Header } from "~/components/header";

export default function RootLayout({}: Route.ComponentProps) {
  return (
    <>
      <a
        href="#vsebina"
        className="bg-primary text-primary-text sr-only z-50 rounded-md px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Preskoči na vsebino
      </a>
      <Header />

      <main
        id="vsebina"
        tabIndex={-1}
        className="mx-auto h-full w-full max-w-[1200px] flex-1 px-4 py-4 outline-none md:mt-4 md:px-6"
      >
        <Outlet />
      </main>

      <div className="mt-auto">
        <Footer />
      </div>
    </>
  );
}

// Keep the header and footer on 404s so an unknown URL isn't a dead end.
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 md:px-6">
        <ErrorComponent error={error} />
      </main>
      <div className="mt-auto">
        <Footer />
      </div>
    </>
  );
}
