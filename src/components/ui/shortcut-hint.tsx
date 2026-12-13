import { cn } from "@/lib/utils";

export function ShortcutHint({
  keys,
  ariaLabel,
  className
}: {
  keys: readonly string[];
  ariaLabel: string;
  className?: string;
}) {
  return (
    <span
      className={cn("inline-flex items-center gap-1", className)}
      aria-label={ariaLabel}
    >
      {keys.map((key, index) => (
        <span key={key} className="inline-flex items-center gap-1">
          {index > 0 ? (
            <span className="text-[10px] text-muted" aria-hidden="true">
              +
            </span>
          ) : null}
          <kbd className="rounded-md border border-line bg-subtle px-1.5 py-0.5 font-sans text-[10px] font-medium leading-4 text-secondary">
            {key}
          </kbd>
        </span>
      ))}
    </span>
  );
}
