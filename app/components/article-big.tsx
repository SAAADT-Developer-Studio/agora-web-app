import { Link } from "react-router";
import { cn } from "~/lib/utils";
import type { ArticleType } from "~/lib/services/ranking";
import { CategoryChip, tileClassName, tileImageClassName } from "./article";
import { BiasBar, StoryMetaLine } from "./story-meta";

/**
 * Lead story tile. One stable photo: cycling member photos blended unrelated
 * outlets' images into the lead and added motion that didn't help reading.
 */
export default function ArticleBig({
  section,
  ...article
}: ArticleType & { section?: string }) {
  const { image, title, tags, biasDistribution, providerKeys, to } = article;
  if (!to) return null;

  return (
    <Link
      to={to}
      prefetch="intent"
      className={cn(
        tileClassName,
        "h-[280px] sm:col-span-2 sm:row-span-2 sm:h-[420px] md:h-[500px]",
      )}
    >
      <img
        src={image.src}
        alt=""
        fetchPriority="high"
        loading="eager"
        decoding="async"
        className={cn(tileImageClassName, "object-[center_30%]")}
      />
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 via-45% to-black/0"
      />

      <div className="relative flex gap-1.5 p-4 md:p-6">
        {(section ? [section, ...tags.filter((tag) => tag !== section)] : tags)
          .slice(0, 2)
          .map((tag) => (
            <CategoryChip key={tag} tag={tag} />
          ))}
      </div>

      <div className="relative flex flex-col gap-3 p-4 md:gap-4 md:p-6">
        <h2 className="max-w-[34ch] text-[1.4rem] leading-[1.15] font-bold tracking-tight text-balance first-letter:uppercase md:text-[2.1rem] md:leading-[1.1]">
          {title}
        </h2>
        <StoryMetaLine
          providerKeys={providerKeys}
          numberOfArticles={article.numberOfArticles}
          lastPublishedAt={article.lastPublishedAt}
          className="text-sm text-white/80"
          stackClassName="size-6 border-black/40"
        />
        <BiasBar distribution={biasDistribution} labels="row" />
      </div>
    </Link>
  );
}
