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
  variant = "list",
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
  /** `list`: divided rows (the reel sheet). `card`: one card per story (`/shranjeno`). */
  variant?: "list" | "card";
  className?: string;
}) {
  const now = useClientNow();
  return (
    <li
      className={cn(
        "relative flex items-center gap-3",
        variant === "list" &&
          "border-surface-text/[0.08] border-t py-3 first:border-t-0",
        variant === "card" &&
          "group bg-surface-light text-surface-light-text border-primary/10 hover:border-primary/25 hover:shadow-vidik rounded-xl border p-3 shadow-xs transition-all sm:gap-4 sm:p-3.5",
        className,
      )}
    >
      <span
        className={cn(
          "bg-surface-text/[0.06] grid shrink-0 place-items-center overflow-hidden rounded-xl",
          variant === "card" ? "size-20 sm:size-24" : "size-16",
        )}
      >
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
          className={cn(
            "line-clamp-2 block font-semibold first-letter:uppercase after:absolute after:inset-0 after:rounded-xl after:content-['']",
            variant === "card"
              ? "group-hover:text-link text-[16px] leading-[1.3] transition-colors sm:text-[17px]"
              : "text-[15px] leading-5",
          )}
        >
          {title}
        </Link>
        <span
          className="mt-1 block text-[12px] font-semibold"
          suppressHydrationWarning
        >
          {categoryLabel && (
            <span className="text-[#0074cc] uppercase dark:text-[#4aa8ff]">
              {categoryLabel}
            </span>
          )}
          <span className="opacity-60">
            {categoryLabel && " · "}
            shranjeno {shortAgo(new Date(savedAt).toISOString(), now)}
          </span>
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
