import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AppSegmentedOption<T extends string> {
  value: T;
  label: string;
  ariaLabel?: string;
  icon?: LucideIcon;
}

export function AppSegmentedControl<T extends string>({
  value,
  onValueChange,
  options,
  className,
  compact = false
}: {
  value: T;
  onValueChange: (value: T) => void;
  options: AppSegmentedOption<T>[];
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "inline-flex h-control items-center rounded-control border border-line bg-subtle p-0.5",
        className
      )}
      role="group"
    >
      {options.map((option) => {
        const Icon = option.icon;
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onValueChange(option.value)}
            aria-label={option.ariaLabel ?? option.label}
            aria-pressed={selected}
            className={cn(
              "flex h-7 items-center justify-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-[var(--motion-fast)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
              selected
                ? "bg-surface text-primary shadow-[0_1px_3px_rgb(var(--shadow-color)/0.22)] ring-1 ring-inset ring-primary/15"
                : "text-muted hover:text-ink"
            )}
          >
            {Icon ? <Icon className="h-3.5 w-3.5" aria-hidden="true" /> : null}
            <span className={compact ? "sr-only" : ""}>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export const AppButtonGroup = AppSegmentedControl;
