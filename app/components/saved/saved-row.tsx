import { Link } from "react-router";
import { Bookmark } from "lucide-react";
import logoNoText from "~/assets/logo-no-text.svg";
import { useClientNow } from "~/components/render-clock";
import { BiasBar } from "~/components/utrinki/story-card";
import { shortAgo, type UtrinkiBias } from "~/lib/utrinki/model";
import { cn } from "~/lib/utils";

/**
 * One saved story: the whole row opens it, the filled bookmark unsaves it.
 * Used by the Utrinki sheet and `/shranjeno`.
 */
export function SavedRow({
  id,
  title,
  imageUrl,
  categoryLabel,
  savedAt,
  bias,
  onOpen,
  onUnsave,
  className,
}: {
  id: number;
  title: string;
  imageUrl: string | null;
  categoryLabel: string;
  savedAt: number;
  /** Live bias; omitted when only the saved snapshot is known. */
  bias?: UtrinkiBias;
  onOpen?: () => void;
  onUnsave: () => void;
  className?: string;
}) {
  const now = useClientNow();
  return (
    <li
      className={cn(
        "border-surface-text/[0.08] relative flex items-center gap-3 border-t py-3 first:border-t-0",
        className,
      )}
    >
      <span className="bg-surface-text/[0.06] grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt=""
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          <img src={logoNoText} alt="" className="size-7 opacity-40" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        {/* The link covers the row; the unsave button sits above it. */}
        <Link
          to={`/zgodba/${id}`}
          onClick={onOpen}
          className="line-clamp-2 block text-[15px] leading-5 font-semibold first-letter:uppercase after:absolute after:inset-0 after:content-['']"
        >
          {title}
        </Link>
        <span
          className="text-surface-text/60 mt-1 block text-[12px] font-semibold"
          suppressHydrationWarning
        >
          {categoryLabel && (
            <span className="text-[#0074cc] uppercase dark:text-[#4aa8ff]">
              {categoryLabel}
            </span>
          )}
          {categoryLabel && " · "}
          shranjeno {shortAgo(new Date(savedAt).toISOString(), now)}
        </span>
        {bias && <BiasBar bias={bias} adaptive compact className="mt-2" />}
      </span>
      <button
        type="button"
        onClick={onUnsave}
        aria-label="Odstrani iz shranjenih"
        title="Odstrani iz shranjenih"
        className="focus-visible:ring-surface-text relative z-10 grid size-10 shrink-0 place-items-center rounded-xl text-[#0084e5] transition-colors hover:bg-current/10 focus-visible:ring-2 focus-visible:outline-none"
      >
        <Bookmark size={20} fill="currentColor" aria-hidden />
      </button>
    </li>
  );
}
