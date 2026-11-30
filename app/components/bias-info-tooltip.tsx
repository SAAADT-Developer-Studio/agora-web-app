import * as React from "react";
import { ChevronRight, CircleQuestionMark, ExternalLink } from "lucide-react";
import { href, Link } from "react-router";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

const biasRatings = [
  { label: "Leva", color: "bg-[#FA2D36]", textColor: "text-vidikblack" },
  { label: "C. Leva", color: "bg-[#FF6166]", textColor: "text-vidikblack" },
  {
    label: "Center",
    color: "bg-[#FEFFFF] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.2)]",
    textColor: "text-vidikblack",
  },
  { label: "C. Desna", color: "bg-[#52A1FF]", textColor: "text-vidikblack" },
  { label: "Desna", color: "bg-[#2D7EFF]", textColor: "text-vidikblack" },
];

export function BiasInfoTooltip({ iconClassName }: { iconClassName?: string }) {
  const [open, setOpen] = React.useState(false);

  const trigger = (
    <button
      type="button"
      // A click-to-open dialog on every device: a hover tooltip never opened
      // on touch tablets and couldn't hold its methodology link reachably.
      className="-m-3 grid size-10 shrink-0 place-items-center rounded-full transition-opacity hover:opacity-70 focus-visible:ring-2 focus-visible:ring-current/40 focus-visible:outline-none"
      aria-label="Razlaga ocene pristranskosti"
    >
      <CircleQuestionMark className={cn("size-4", iconClassName)} />
    </button>
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-start text-xl">
            Ocena pristranskosti
          </DialogTitle>
          <DialogDescription asChild>
            <div className="text-primary/70 text-start text-sm">
              Pristranskost ocenjujemo na podlagi znanstvenih raziskav in
              analize lastništva medijev
            </div>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div>
            <h3 className="text-primary mb-3 text-sm font-semibold">
              Lestvica pristranskosti
            </h3>
            <div className="flex flex-wrap justify-start gap-1.5">
              {biasRatings.map((rating, index) => (
                <div
                  key={index}
                  className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 ${rating.color}`}
                >
                  <div className={`text-xs font-medium ${rating.textColor}`}>
                    {rating.label}
                  </div>
                </div>
              ))}
            </div>
            <p className="text-primary/70 mt-4 text-start text-xs leading-normal">
              Klasificiramo medijske organizacije, ne posamezne članke
            </p>
          </div>

          <div>
            <h3 className="text-primary mb-2 text-sm font-semibold">
              Raziskave
            </h3>
            <div className="space-y-2">
              <a
                href="https://www.researchgate.net/publication/388646081_Analysing_Bias_in_Slovenian_News_Media_A_Computational_Comparison_Based_on_Readers'_Political_Orientation"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary/80 hover:text-primary border-primary/10 flex items-start justify-between gap-2 rounded border p-2 text-xs transition-colors"
              >
                <div className="flex-1">
                  <div className="font-medium">
                    Analiza pristranskosti v slovenskih medijih
                  </div>
                  <div className="text-primary/70 text-xs">
                    Caporusso et al. (2024)
                  </div>
                </div>
                <ExternalLink className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
              </a>

              <a
                href="https://www.frontiersin.org/journals/communication/articles/10.3389/fcomm.2023.1143786/full"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary/80 hover:text-primary border-primary/10 flex items-start justify-between gap-2 rounded border p-2 text-xs transition-colors"
              >
                <div className="flex-1">
                  <div className="font-medium">
                    Medijski pluralizem in ideološka usmeritev
                  </div>
                  <div className="text-primary/70 text-xs">
                    Besednjak Valič et al. (2023)
                  </div>
                </div>
                <ExternalLink className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
              </a>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            className="bg-primary text-primary-text"
            asChild
          >
            <Link to={href("/metodologija")}>
              Več o metodologiji
              <ChevronRight className="h-4 w-4" />
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
