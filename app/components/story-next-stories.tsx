import { ArrowRight, GalleryVerticalEnd } from "lucide-react";
import { Link } from "react-router";
import { useClientNow } from "~/components/render-clock";
import { Skeleton } from "~/components/ui/skeleton";
import { formatSlovenianShortDate } from "~/lib/date";
import type { RelatedStory } from "~/lib/seo/story";
import { utrinkiStoryHref } from "~/lib/utrinki/model";
import { timeDiffInSlovenian } from "~/utils/timeDiffInSlovenian";

/** Where on the story page a link to another story sits. */
export type RecirculationModule = "next_up" | "next_list" | "more_stories";

/** Why a story is linked: it shares the topic, or it is fresh in the category. */
export type StoryRelation = "topic" | "category";

export function trackRelatedStoryClick(props: {
  module: RecirculationModule;
  relation: StoryRelation;
  position: number;
  fromStoryId: number;
  toStory: RelatedStory;
  fromCategory?: string | null;
}) {
  window.posthog?.capture("related_story_click", {
    module: props.module,
    relation: props.relation,
    position: props.position,
    from_story_id: props.fromStoryId,
    to_story_id: props.toStory.storyId,
    ...(props.toStory.similarity !== undefined
      ? { similarity: props.toStory.similarity }
      : {}),
    ...(props.fromCategory ? { story_category: props.fromCategory } : {}),
  });
}

/**
 * The next click, placed beside the summary so readers who land on a story
 * meet it before the coverage list rather than after it: one lead card and a
 * few compact links.
 */
export function NextStories({
  stories,
  relation,
  storyId,
  category,
}: {
  stories: RelatedStory[];
  relation: StoryRelation;
  storyId: number;
  category: { key?: string; name: string; path: string } | null;
}) {
  const [first, ...rest] = stories;
  if (!first) return null;

  return (
    <section
      aria-labelledby="next-stories"
      className="bg-surface-light text-surface-light-text rounded-lg border border-current/10 p-4 shadow-xs"
    >
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 id="next-stories" className="font-bold tracking-wide uppercase">
          {relation === "topic" ? "Več o tem" : "Naslednja zgodba"}
        </h2>
        <Link
          to={category?.path ?? "/"}
          className="text-link flex shrink-0 items-center gap-1 text-xs font-semibold hover:underline"
        >
          {category ? category.name : "Vse zgodbe"}
          <ArrowRight className="size-3" />
        </Link>
      </div>

      {/* Horizontal on phones so the block stays short; 16:9 lead image in the
          wider desktop sidebar. */}
      <Link
        to={first.to}
        className="group flex gap-3 lg:block"
        onClick={() =>
          trackRelatedStoryClick({
            module: "next_up",
            relation,
            position: 0,
            fromStoryId: storyId,
            toStory: first,
            fromCategory: category?.key ?? null,
          })
        }
      >
        {first.image && (
          <img
            src={first.image}
            alt=""
            loading="lazy"
            className="bg-primary/5 aspect-[4/3] w-24 shrink-0 self-start rounded-md object-cover lg:mb-3 lg:aspect-[16/9] lg:w-full"
          />
        )}
        <span className="min-w-0 flex-1 lg:block">
          <span className="text-primary group-hover:text-link line-clamp-3 block text-[0.95rem] leading-snug font-bold text-pretty transition-colors first-letter:uppercase lg:text-base">
            {first.title}
          </span>
          <StoryMeta story={first} />
        </span>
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
                    relation,
                    position: index + 1,
                    fromStoryId: storyId,
                    toStory: story,
                    fromCategory: category?.key ?? null,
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
    </section>
  );
}

/** Holds the block's place while same-topic stories stream in. */
export function NextStoriesSkeleton() {
  return (
    <div
      aria-hidden
      className="bg-surface-light rounded-lg border border-current/10 p-4 shadow-xs"
    >
      <Skeleton className="mb-4 h-5 w-32" />
      <div className="flex gap-3 lg:block">
        <Skeleton className="aspect-[4/3] w-24 shrink-0 self-start lg:mb-3 lg:aspect-[16/9] lg:w-full" />
        <SkeletonLines />
      </div>
      <div className="border-primary/10 mt-4 space-y-3 border-t pt-4">
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex gap-3">
            <Skeleton className="size-14 shrink-0" />
            <SkeletonLines />
          </div>
        ))}
      </div>
    </div>
  );
}

function SkeletonLines() {
  return (
    <div className="flex-1 space-y-2 pt-1">
      <Skeleton className="h-3.5" />
      <Skeleton className="h-3.5 w-2/3" />
    </div>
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
            <StoryAge date={story.lastPublishedAt} />
          </time>
        </>
      )}
    </span>
  );
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** "pred 3 urami", or the date once counting days stops being useful. */
function StoryAge({ date }: { date: string }) {
  const now = useClientNow();
  const published = new Date(date);
  return now - published.getTime() > WEEK_MS
    ? formatSlovenianShortDate(published)
    : timeDiffInSlovenian(published, new Date(now));
}

/** 1 vir, 2 vira, 3–4 viri, 5+ virov (by the last two digits). */
export function sourcesNoun(count: number) {
  const mod = count % 100;
  if (mod === 1) return "vir";
  if (mod === 2) return "vira";
  if (mod === 3 || mod === 4) return "viri";
  return "virov";
}
