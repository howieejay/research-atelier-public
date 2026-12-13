import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type StatusTone = "neutral" | "success" | "warning" | "error" | "info";

const dotTones: Record<StatusTone, string> = {
  neutral: "bg-muted",
  success: "bg-mint",
  warning: "bg-cream",
  error: "bg-danger",
  info: "bg-primary"
};

export function AppStatusIndicator({
  tone = "neutral",
  label,
  detail,
  className
}: {
  tone?: StatusTone;
  label: ReactNode;
  detail?: ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dotTones[tone])} aria-hidden="true" />
      <span className="min-w-0">
        <span className="block truncate">{label}</span>
        {detail ? <span className="mt-0.5 block truncate text-muted">{detail}</span> : null}
      </span>
    </span>
  );
}
