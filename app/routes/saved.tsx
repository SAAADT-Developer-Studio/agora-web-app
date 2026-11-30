import type { Route } from "./+types/saved";
import { Link } from "react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Bookmark, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { Page, PageHeader } from "~/components/page";
import { SavedRow } from "~/components/saved/saved-row";
import { useSavedStories } from "~/hooks/use-saved-stories";
import { get } from "~/lib/fetcher";
import { getSeoMetas } from "~/lib/seo";
import {
  savedReelHref,
  savedStoriesHref,
  type UtrinkiStory,
} from "~/lib/utrinki/model";

export function meta({ location }: Route.MetaArgs) {
  return getSeoMetas({
    title: "Shranjeno | Vidik",
    description: "Zgodbe, ki si jih shranil na tej napravi.",
    pathname: location.pathname,
    noindex: true,
  });
}

export function headers() {
  // The list lives in the browser; the document is the same for everyone.
  return { "Cache-Control": "public, max-age=300, s-maxage=3600" };
}

const DAY_MS = 24 * 60 * 60 * 1000;

type Group = "Danes" | "Včeraj" | "Ta teden" | "Starejše";

function groupFor(savedAt: number, now: Date): Group {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const start = today.getTime();
  if (savedAt >= start) return "Danes";
  if (savedAt >= start - DAY_MS) return "Včeraj";
  if (savedAt >= start - 6 * DAY_MS) return "Ta teden";
  return "Starejše";
}

export default function SavedRoute() {
  const saved = useSavedStories();
  // Saves are in localStorage: until mount the server's empty list shows.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const ids = saved.ordered.map((item) => item.id);
  const live = useQuery({
    queryKey: ["saved-stories", [...ids].sort((a, b) => a - b).join(",")],
    queryFn: ({ signal }) =>
      get<{ stories: UtrinkiStory[] }>(savedStoriesHref(ids), { signal }),
    enabled: mounted && ids.length > 0,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const byId = new Map(live.data?.stories.map((story) => [story.id, story]));

  const now = new Date();
  const groups = new Map<Group, typeof saved.ordered>();
  for (const item of saved.ordered) {
    const group = groupFor(item.savedAt, now);
    groups.set(group, [...(groups.get(group) ?? []), item]);
  }
  // Only stories that still exist can play; the reel would skip the rest.
  const playable = ids.filter((id) => !live.data || byId.has(id));

  return (
    <Page className="max-w-2xl">
      <PageHeader title="Shranjeno">
        Zgodbe, ki si jih shranil. Shranjene so samo na tej napravi.
      </PageHeader>

      {!mounted ? (
        <div className="space-y-3" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="bg-primary/5 h-20 animate-pulse rounded-xl"
            />
          ))}
        </div>
      ) : ids.length === 0 ? (
        <div className="border-primary/10 flex flex-col items-center rounded-2xl border px-6 py-14 text-center">
          <span className="bg-primary/5 text-primary grid size-12 place-items-center rounded-full">
            <Bookmark size={20} aria-hidden />
          </span>
          <p className="text-primary mt-4 text-lg font-semibold">
            Še nič shranjenega
          </p>
          <p className="text-primary/70 mt-1 max-w-sm text-[15px] leading-snug">
            Tapni zaznamek na zgodbi ali v Utrinkih in zgodba bo počakala tukaj.
          </p>
          <Link
            to="/utrinki"
            className="mt-5 inline-flex h-11 items-center rounded-xl bg-[#0070c4] px-5 font-bold text-white transition-colors hover:bg-[#005fa8]"
          >
            Odpri Utrinke
          </Link>
        </div>
      ) : (
        <>
          {playable.length > 0 && (
            <Link
              to={savedReelHref(playable)}
              onClick={() =>
                window.posthog?.capture("saved_play_reel", {
                  count: playable.length,
                })
              }
              className="mb-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0084e5] text-[16px] font-bold text-white shadow-[0_8px_24px_-6px_rgba(0,132,229,0.6)] transition-colors hover:bg-[#1a92ec] focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none sm:w-auto sm:px-6"
            >
              <Play size={16} fill="currentColor" aria-hidden />
              Predvajaj kot Utrinke
            </Link>
          )}
          <div className="space-y-8">
            {[...groups].map(([group, items]) => (
              <section key={group} aria-labelledby={`saved-${group}`}>
                <h2
                  id={`saved-${group}`}
                  className="text-surface-text/70 text-[12px] font-bold tracking-[0.08em] uppercase"
                >
                  {group}
                </h2>
                <ul className="mt-2.5 space-y-2.5">
                  {items.map((item) => {
                    const story = byId.get(item.id);
                    return (
                      <SavedRow
                        key={item.id}
                        id={item.id}
                        title={story?.title ?? item.title}
                        imageUrl={story?.imageUrl ?? item.imageUrl}
                        categoryLabel={
                          story?.categoryLabel ?? item.categoryLabel
                        }
                        savedAt={item.savedAt}
                        bias={story?.bias}
                        variant="card"
                        onOpen={() =>
                          window.posthog?.capture("saved_open_story", {
                            story_id: item.id,
                          })
                        }
                        onUnsave={() => {
                          saved.unsave(item.id);
                          window.posthog?.capture("story_save", {
                            story_id: item.id,
                            saved: false,
                            from: "shranjeno",
                          });
                        }}
                      />
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </Page>
  );
}
