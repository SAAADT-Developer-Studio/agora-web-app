import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart } from "lucide-react";
import { href } from "react-router";
import { toast } from "sonner";
import fetcher, { get } from "~/lib/fetcher";
import {
  UTRINKI_LIKE_READER_HEADER,
  type StoryLike,
} from "~/lib/utrinki/likes";
import { cn } from "~/lib/utils";

const formatCount = new Intl.NumberFormat("sl-SI", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export function LikeButton({
  storyId,
  readerId,
  near,
  draft,
}: {
  storyId: number;
  readerId: string | null | undefined;
  near: boolean;
  draft?: boolean;
}) {
  const url = href("/api/utrinki/vsecki/:storyId", {
    storyId: String(storyId),
  });
  const options = {
    headers: readerId ? { [UTRINKI_LIKE_READER_HEADER]: readerId } : undefined,
  };
  const queryKey = ["utrinki-like", storyId, readerId, Boolean(draft)];
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (liked: boolean) =>
      fetcher<StoryLike>(url, { ...options, method: liked ? "PUT" : "DELETE" }),
    onMutate: () => queryClient.cancelQueries({ queryKey }),
    onSuccess: (state) => queryClient.setQueryData(queryKey, state),
    onError: () => {
      toast.error("Všečka ni bilo mogoče posodobiti. Poskusi znova.");
      return queryClient.invalidateQueries({ queryKey });
    },
  });
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => get<StoryLike>(url, { ...options, signal }),
    enabled: near && !draft && readerId !== undefined && !mutation.isPending,
    staleTime: 30_000,
  });

  const state = query.data;
  const liked = mutation.isPending
    ? mutation.variables
    : (state?.liked ?? false);
  const count =
    state && state.count + (liked === state.liked ? 0 : liked ? 1 : -1);
  const retry = !state && query.isError;
  const disabled = mutation.isPending || (!retry && (!state || !readerId));

  return (
    <button
      type="button"
      aria-label={retry ? "Znova naloži všečke" : "Všeč mi je"}
      aria-pressed={retry ? undefined : liked}
      aria-description={
        count === undefined
          ? undefined
          : `Število všečkov: ${count.toLocaleString("sl-SI")}`
      }
      aria-disabled={disabled}
      title={retry ? "Znova naloži všečke" : "Všeč mi je"}
      onClick={() => {
        if (disabled) return;
        if (retry) void query.refetch();
        else if (state) mutation.mutate(!state.liked);
      }}
      className={cn(
        "text-surface-text bg-surface-text/[0.07] hover:bg-surface-text/[0.12] focus-visible:ring-surface-text flex h-12 min-w-12 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 transition-colors focus-visible:ring-2 focus-visible:outline-none @max-[23rem]:min-w-11 @max-[23rem]:gap-1 @max-[23rem]:px-2.5",
        liked && "text-[#0084e5]",
      )}
    >
      <Heart size={20} fill={liked ? "currentColor" : "none"} aria-hidden />
      <span aria-hidden className="text-sm leading-none font-semibold tabular-nums">
        {count === undefined ? "–" : formatCount.format(count)}
      </span>
    </button>
  );
}
