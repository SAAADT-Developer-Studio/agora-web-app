import { ArrowRight, GalleryVerticalEnd } from "lucide-react";
import { Link } from "react-router";
import { RelativeTime } from "~/components/render-clock";
import type { RelatedStory } from "~/lib/seo/story";
import { utrinkiStoryHref } from "~/lib/utrinki/model";

/** Where on the story page a link to another story sits. */
export type RecirculationModule = "next_up" | "next_list" | "more_stories";

export function trackRelatedStoryClick(props: {
  module: RecirculationModule;
  position: number;
  fromStoryId: number;
  toStoryId: number | null;
}) {
  window.posthog?.capture("related_story_click", {
    module: props.module,
    position: props.position,
    from_story_id: props.fromStoryId,
    to_story_id: props.toStoryId,
  });
}

/**
 * The next click, placed beside the summary so readers who land on a story
 * meet it before the coverage list rather than after it: one large card, a
 * couple of plain links, and a way into the Utrinki reel.
 */
export function NextStories({
  stories,
  storyId,
  category,
}: {
  stories: RelatedStory[];
  storyId: number;
  category: { name: string; path: string } | null;
}) {
  const [first, ...rest] = stories;
  if (!first) return null;

  return (
    <section
      aria-labelledby="next-stories"
      className="bg-surface-light text-surface-light-text rounded-lg border border-current/10 p-4 shadow-xs"
    >
      <h2 id="next-stories" className="mb-3 font-bold tracking-wide uppercase">
        Naslednja zgodba
      </h2>

      <Link
        to={first.to}
        className="group block"
        onClick={() =>
          trackRelatedStoryClick({
            module: "next_up",
            position: 0,
            fromStoryId: storyId,
            toStoryId: first.storyId,
          })
        }
      >
        {first.image && (
          <img
            src={first.image}
            alt=""
            loading="lazy"
            className="bg-primary/5 mb-3 aspect-[16/9] w-full rounded-md object-cover"
          />
        )}
        <span className="text-primary group-hover:text-link line-clamp-3 block text-base leading-snug font-bold text-pretty transition-colors first-letter:uppercase">
          {first.title}
        </span>
        <StoryMeta story={first} />
      </Link>

      {rest.length > 0 && (
        <ul className="border-primary/10 mt-4 space-y-3 border-t pt-4">
          {rest.map((story, index) => (
            <li key={story.to}>
              <Link
                to={story.to}
                className="group flex gap-3"
                onClick={() =>
                  trackRelatedStoryClick({
                    module: "next_list",
                    position: index + 1,
                    fromStoryId: storyId,
                    toStoryId: story.storyId,
                  })
                }
              >
                {story.image && (
                  <img
                    src={story.image}
                    alt=""
                    loading="lazy"
                    className="bg-primary/5 aspect-square w-14 shrink-0 self-start rounded-md object-cover"
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span className="text-primary group-hover:text-link line-clamp-2 block text-sm leading-snug font-semibold text-pretty transition-colors first-letter:uppercase">
                    {story.title}
                  </span>
                  <StoryMeta story={story} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex flex-col gap-2">
        {first.storyId !== null && (
          <UtrinkiLink
            storyId={first.storyId}
            fromStoryId={storyId}
            module="next_up"
          />
        )}
        <Link
          to={category?.path ?? "/"}
          className="text-link flex items-center gap-1 self-start text-sm font-semibold hover:underline"
        >
          {category ? `Vse iz rubrike ${category.name}` : "Vse zgodbe"}
          <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </section>
  );
}

/** Opens the Utrinki reel on `storyId`, then the rest of the home order. */
export function UtrinkiLink({
  storyId,
  fromStoryId,
  module,
}: {
  storyId: number;
  fromStoryId: number;
  module: RecirculationModule;
}) {
  return (
    <Link
      to={utrinkiStoryHref(storyId)}
      onClick={() =>
        window.posthog?.capture("utrinki_cta_click", {
          module,
          from_story_id: fromStoryId,
          to_story_id: storyId,
        })
      }
      className="bg-primary text-primary-text flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold transition-opacity hover:opacity-90"
    >
      <GalleryVerticalEnd className="size-4" />
      Prelistaj naslednje zgodbe
    </Link>
  );
}

export function StoryMeta({ story }: { story: RelatedStory }) {
  return (
    <span className="text-primary/50 mt-1 block text-xs">
      {story.providerCount} {sourcesNoun(story.providerCount)}
      {story.lastPublishedAt && (
        <>
          {" · "}
          <time dateTime={story.lastPublishedAt}>
            <RelativeTime date={story.lastPublishedAt} />
          </time>
        </>
      )}
    </span>
  );
}

/** 1 vir, 2 vira, 3–4 viri, 5+ virov (by the last two digits). */
export function sourcesNoun(count: number) {
  const mod = count % 100;
  if (mod === 1) return "vir";
  if (mod === 2) return "vira";
  if (mod === 3 || mod === 4) return "viri";
  return "virov";
}
