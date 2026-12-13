export function Progress({ value, label }: {
  value: number;
  label?: string;
}) {
  const width = Math.min(100, Math.max(0, value));
  return (
    <div className="flex items-center gap-2.5">
      <div
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-line ring-1 ring-inset ring-secondary/20"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={width}
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-300"
          style={{ width: `${width}%` }}
        />
      </div>
      <span className="w-9 shrink-0 text-right text-[13px] font-medium tabular-nums text-secondary">{width}%</span>
    </div>
  );
}

export const AppProgress = Progress;

