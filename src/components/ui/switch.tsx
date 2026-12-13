import { cn } from "@/lib/utils";

export function AppSwitch({
  checked,
  onCheckedChange,
  label,
  description,
  disabled = false,
  className
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center justify-between gap-4",
        disabled && "cursor-not-allowed opacity-50",
        className
      )}
    >
      <span className="min-w-0">
        <span className="block text-[13px] font-medium text-ink">{label}</span>
        {description ? (
          <span className="mt-0.5 block text-[13px] leading-5 text-secondary">
            {description}
          </span>
        ) : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          "relative flex h-6 w-11 shrink-0 items-center rounded-full border transition-[background-color,border-color,box-shadow] duration-[var(--motion-fast)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
          checked ? "border-primary bg-primary" : "border-line bg-secondary/30"
        )}
      >
        <span
          className={cn(
            "absolute left-0.5 h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform duration-[var(--motion-fast)] ease-[var(--ease-standard)]",
            checked && "translate-x-5"
          )}
          aria-hidden="true"
        />
      </button>
    </label>
  );
}
