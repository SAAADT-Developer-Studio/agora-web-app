import { Link } from "react-router";
import { ArrowRight, Bookmark, X } from "lucide-react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Dialog, DialogOverlay, DialogPortal } from "~/components/ui/dialog";
import { SavedRow } from "~/components/saved/saved-row";
import { savedInOrder } from "~/hooks/use-saved-stories";
import type { SavedMap } from "~/lib/utrinki/store";

/** The reel's list of saved stories. The full list lives on `/shranjeno`. */
export function SavedSheet({
  open,
  saved,
  onClose,
  onUnsave,
  onOpen,
}: {
  open: boolean;
  saved: SavedMap;
  onClose: () => void;
  onUnsave: (id: number) => void;
  onOpen: (id: number) => void;
}) {
  const items = savedInOrder(saved);
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogPortal>
        <DialogOverlay className="bg-[rgba(5,6,7,0.58)] backdrop-blur-none" />
        <DialogPrimitive.Content className="bg-surface text-surface-text fixed right-0 bottom-0 left-0 z-50 mx-auto flex max-h-[min(78dvh,640px)] w-full max-w-[430px] flex-col rounded-t-[20px] shadow-[0px_-8px_32px_-4px_rgba(0,0,0,0.28)] outline-none [font-family:'Source_Sans_3','Source_Sans_Pro',Inter,system-ui,sans-serif]">
          <div className="flex justify-center pt-2.5">
            <span className="bg-surface-text/25 h-1 w-10 rounded-full" />
          </div>
          <div className="flex items-center gap-3 px-4 pt-2">
            <DialogPrimitive.Title className="text-[20px] font-bold">
              Shranjeno
            </DialogPrimitive.Title>
            <div className="ml-auto flex items-center gap-3">
              {items.length > 0 && (
                <Link
                  to="/shranjeno"
                  onClick={onClose}
                  className="inline-flex items-center gap-1 text-[14px] font-semibold text-[#0074cc] hover:underline dark:text-[#4aa8ff]"
                >
                  Vse
                  <ArrowRight size={15} aria-hidden />
                </Link>
              )}
              <DialogPrimitive.Close
                aria-label="Zapri"
                className="bg-surface-text/[0.07] hover:bg-surface-text/[0.12] focus-visible:ring-surface-text grid size-8 place-items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                <X size={16} aria-hidden />
              </DialogPrimitive.Close>
            </div>
          </div>
          <DialogPrimitive.Description className="sr-only">
            Zgodbe, shranjene na tej napravi.
          </DialogPrimitive.Description>
          {items.length === 0 ? (
            <div className="flex flex-col items-center px-6 pt-8 pb-[max(32px,env(safe-area-inset-bottom))] text-center">
              <span className="bg-surface-text/[0.07] grid size-12 place-items-center rounded-full">
                <Bookmark size={20} aria-hidden />
              </span>
              <p className="mt-3 text-[16px] font-semibold">
                Še nič shranjenega
              </p>
              <p className="text-surface-text/60 mt-1 max-w-[260px] text-[14px] leading-5">
                Tapni zaznamek na zgodbi, ki jo želiš prebrati kasneje.
              </p>
            </div>
          ) : (
            <ul className="mt-1 overflow-y-auto overscroll-contain px-4 pb-[max(12px,env(safe-area-inset-bottom))]">
              {items.map((item) => (
                <SavedRow
                  key={item.id}
                  id={item.id}
                  title={item.title}
                  imageUrl={item.imageUrl}
                  categoryLabel={item.categoryLabel}
                  savedAt={item.savedAt}
                  onOpen={() => onOpen(item.id)}
                  onUnsave={() => onUnsave(item.id)}
                />
              ))}
            </ul>
          )}
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
