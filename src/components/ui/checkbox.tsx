import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function AppCheckbox({
  checked,
  onCheckedChange,
  label,
  description,
  ariaLabel,
  disabled = false,
  size = "default",
  className
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: ReactNode;
  description?: ReactNode;
  ariaLabel?: string;
  disabled?: boolean;
  size?: "sm" | "default";
  className?: string;
}) {
  return (
    <label
      className={cn(
        "group inline-flex cursor-pointer items-start gap-2.5 text-ink",
        disabled && "cursor-not-allowed opacity-50",
        className
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onCheckedChange(event.target.checked)}
        aria-label={label ? undefined : ariaLabel}
        disabled={disabled}
        className="peer sr-only"
      />
      <span
        className={cn(
          "mt-0.5 flex shrink-0 items-center justify-center rounded-[6px] border border-line bg-surface text-transparent transition-[background-color,border-color,color,box-shadow] duration-[var(--motion-fast)] peer-checked:border-primary peer-checked:bg-primary peer-checked:text-on-primary peer-focus-visible:ring-2 peer-focus-visible:ring-focus-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-canvas peer-disabled:bg-subtle",
          size === "sm" ? "h-4 w-4" : "h-[18px] w-[18px]"
        )}
      >
        <Check className={size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5"} aria-hidden="true" />
      </span>
      {label || description ? (
        <span className="min-w-0">
          {label ? <span className="block text-[13px] font-medium text-ink">{label}</span> : null}
          {description ? (
            <span className="mt-0.5 block text-[13px] leading-5 text-secondary">
              {description}
            </span>
          ) : null}
        </span>
      ) : null}
    </label>
  );
}
