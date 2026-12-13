import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type Tone = "blue" | "mint" | "cream" | "purple" | "pink" | "gray" | "red";

const tones: Record<Tone, string> = {
  blue: "bg-primary-soft text-primary",
  mint: "bg-mint/15 text-mint-strong dark:text-mint",
  cream: "bg-cream/20 text-cream-strong dark:text-cream",
  purple: "bg-purple/15 text-purple-strong dark:text-purple",
  pink: "bg-pink/15 text-pink-strong dark:text-pink",
  gray: "bg-subtle text-secondary",
  red: "bg-danger/10 text-danger"
};

export function Badge({
  className,
  tone = "gray",
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-md px-2 text-[11px] font-medium",
        tones[tone],
        className
      )}
      {...props}
    />
  );
}

export const AppBadge = Badge;

