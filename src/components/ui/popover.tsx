import * as PopoverPrimitive from "@radix-ui/react-popover";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const AppPopover = PopoverPrimitive.Root;
export const AppPopoverTrigger = PopoverPrimitive.Trigger;
export const AppPopoverAnchor = PopoverPrimitive.Anchor;

export function AppPopoverContent({
  className,
  align = "start",
  sideOffset = 6,
  ...props
}: ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        align={align}
        sideOffset={sideOffset}
        collisionPadding={10}
        className={cn(
          "z-[75] rounded-menu border border-line bg-surface p-2 text-ink shadow-popover outline-none",
          className
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}
