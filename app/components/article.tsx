import { Link } from "react-router";
import { cn } from "~/lib/utils";
import type { ArticleType } from "~/lib/services/ranking";
import { BiasBar, categoryLabel, StoryMetaLine } from "./story-meta";

/** Shared chrome for photo tiles: rounded frame, focus ring, hover zoom. */
export const tileClassName = cn(
  "group bg-muted relative flex w-full flex-col justify-between overflow-hidden rounded-xl border border-primary/10 text-white shadow-xs transition-shadow duration-200",
  "hover:shadow-vidik focus-visible:ring-electricblue focus-visible:ring-offset-surface focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
);

export const tileImageClassName =
  "absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]";

export function CategoryChip({ tag }: { tag: string }) {
  return (
    <span className="rounded-sm bg-black/55 px-1.5 py-0.5 text-[11px] font-bold tracking-wider text-white/90 uppercase">
      {categoryLabel(tag)}
    </span>
  );
}

/**
 * Story card. Below `sm` it is a compact row (thumbnail, title, meta, bias
 * bar) so a phone screen shows several stories and their coverage at once;
 * from `sm` up it is the photo tile. `section` hides the category chip when
 * the card already sits under that category's heading.
 */
export function Article({
  section,
  ...article
}: ArticleType & { section?: string }) {
  const { image, title, tags, biasDistribution, providerKeys, to } = article;
  if (!to) return null;
  const chip = section ? undefined : tags[0];

  return (
    <Link
      to={to}
      prefetch="intent"
      className={cn(
        "group border-primary/10 relative flex gap-3 border-b pb-3 transition-colors sm:rounded-xl",
        "focus-visible:ring-electricblue focus-visible:ring-offset-surface focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
        // sm+: photo tile.
        "sm:bg-muted sm:hover:shadow-vidik sm:h-[240px] sm:flex-col sm:justify-between sm:gap-0 sm:overflow-hidden sm:border sm:pb-0 sm:text-white sm:shadow-xs sm:transition-shadow sm:duration-200",
      )}
    >
      <span className="bg-muted relative size-[84px] shrink-0 overflow-hidden rounded-lg sm:absolute sm:inset-0 sm:size-auto sm:rounded-none">
        <img
          src={image.src}
          alt=""
          loading="lazy"
          decoding="async"
          className={tileImageClassName}
        />
      </span>
      <div
        aria-hidden
        className="absolute inset-0 hidden bg-gradient-to-t from-black/90 via-black/45 via-55% to-black/0 sm:block"
      />

      <div className="relative hidden p-3 sm:flex">
        {chip && <CategoryChip tag={chip} />}
      </div>

      <div className="relative flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-none sm:gap-2 sm:p-3 sm:pt-0">
        <h3 className="text-primary group-hover:text-link line-clamp-3 text-[15px] leading-snug font-semibold text-pretty first-letter:uppercase sm:text-white sm:group-hover:text-white">
          {title}
        </h3>
        <StoryMetaLine
          providerKeys={providerKeys}
          numberOfArticles={article.numberOfArticles}
          lastPublishedAt={article.lastPublishedAt}
          className="text-primary/65 sm:text-white/75"
          stackClassName="border-surface sm:border-black/40"
        />
        <BiasBar
          distribution={biasDistribution}
          labels="row"
          className="mt-auto sm:mt-0.5"
        />
      </div>
    </Link>
  );
}
