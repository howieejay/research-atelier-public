import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";

export function DateResetButton({ children, ...props }: Pick<ComponentProps<typeof Button>, "children" | "disabled" | "onClick">) {
  return (
    <Button type="button" variant="ghost" className="h-8 px-2 text-[13px] text-primary hover:text-primary [@media(pointer:coarse)]:h-11" {...props}>
      {children}
    </Button>
  );
}

export function DateNavigation({ previousLabel, nextLabel, resetLabel, onPrevious, onNext, onReset }: {
  previousLabel: string;
  nextLabel: string;
  resetLabel: string;
  onPrevious: () => void;
  onNext: () => void;
  onReset: () => void;
}) {
  return (
    <div data-date-navigation className="inline-flex shrink-0 items-center gap-0.5">
      <Button type="button" variant="icon" className="size-8 [@media(pointer:coarse)]:size-11" aria-label={previousLabel} onClick={onPrevious}>
        <ChevronLeft className="size-4" aria-hidden="true" />
      </Button>
      <DateResetButton onClick={onReset}>{resetLabel}</DateResetButton>
      <Button type="button" variant="icon" className="size-8 [@media(pointer:coarse)]:size-11" aria-label={nextLabel} onClick={onNext}>
        <ChevronRight className="size-4" aria-hidden="true" />
      </Button>
    </div>
  );
}
