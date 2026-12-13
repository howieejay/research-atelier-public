import {
  AlertCircle,
  CircleCheck,
  CircleX,
  Inbox,
  Info,
  LoaderCircle,
  RefreshCw,
  TriangleAlert
} from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn("animate-pulse rounded-lg bg-subtle", className)}
      aria-hidden="true"
    />
  );
}

export function AppLoading({
  label,
  className
}: {
  label: string;
  className?: string;
}) {
  return (
    <div
      className={cn("flex items-center justify-center gap-2 text-xs text-muted", className)}
      role="status"
      aria-live="polite"
    >
      <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
      {label}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  compact = false,
  icon,
  className
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-sidebar/50 px-5 text-center",
        compact ? "min-h-32 py-5" : "min-h-48 py-8",
        className
      )}
    >
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
        {icon ?? <Inbox className="h-5 w-5" aria-hidden="true" />}
      </div>
      <p className="text-base font-semibold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-full break-words text-pretty text-sm leading-5 text-secondary">{description}</p>}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title,
  description,
  onRetry
}: {
  title?: string;
  description: string;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Card className="flex min-h-56 flex-col items-center justify-center p-8 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-danger/10 text-danger">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h2 className="text-sm font-semibold text-ink">{title ?? t("states.error")}</h2>
      <p className="mt-1 max-w-full break-words text-pretty text-sm leading-5 text-secondary">{description}</p>
      {onRetry ? (
        <Button
          className="mt-4"
          variant="secondary"
          icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
          onClick={onRetry}
        >
          {t("actions.retry")}
        </Button>
      ) : null}
    </Card>
  );
}

type AlertTone = "info" | "success" | "warning" | "error";

const alertTones: Record<
  AlertTone,
  { icon: typeof Info; className: string; iconClassName: string }
> = {
  info: {
    icon: Info,
    className: "border-primary/15 bg-primary-soft/40",
    iconClassName: "text-primary"
  },
  success: {
    icon: CircleCheck,
    className: "border-mint/25 bg-mint/10",
    iconClassName: "text-mint-strong dark:text-mint"
  },
  warning: {
    icon: TriangleAlert,
    className: "border-cream/30 bg-cream/10",
    iconClassName: "text-cream-strong dark:text-cream"
  },
  error: {
    icon: CircleX,
    className: "border-danger/20 bg-danger-soft",
    iconClassName: "text-danger"
  }
};

export function AppAlert({
  tone = "info",
  title,
  children,
  action,
  className
}: {
  tone?: AlertTone;
  title?: ReactNode;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const config = alertTones[tone];
  const Icon = config.icon;
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-xl border p-3.5",
        config.className,
        className
      )}
      role={tone === "error" ? "alert" : "status"}
    >
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", config.iconClassName)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title ? <p className="text-sm font-semibold text-ink">{title}</p> : null}
        <div className={cn("break-words text-[13px] leading-5 text-secondary", title && "mt-0.5")}>
          {children}
        </div>
      </div>
      {action}
    </div>
  );
}

export const AppEmptyState = EmptyState;
export const AppSkeleton = Skeleton;

