/* eslint-disable react-refresh/only-export-components */
import { addDays, addWeeks, parseISO, startOfWeek } from "date-fns";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { DateNavigation } from "@/components/ui/date-navigation";
import { Card } from "@/components/ui/card";
import { MetricCard, type MetricAction } from "@/components/ui/metric-card";
import type { Task, WorkType } from "@/lib/types";
import { cn, toIsoDate } from "@/lib/utils";
import i18n from "@/i18n";

export function PlannerDateNavigator({
  value,
  onChange,
  mode = "day"
}: {
  value: string;
  onChange: (value: string) => void;
  mode?: "day" | "week";
}) {
  const { t, i18n } = useTranslation(["planner", "common"]);
  const date = parseISO(value);
  const label =
    mode === "day"
      ? new Intl.DateTimeFormat(i18n.resolvedLanguage, {
          dateStyle: "full"
        }).format(date)
      : new Intl.DateTimeFormat(i18n.resolvedLanguage, {
          dateStyle: "medium"
        }).formatRange(date, addDays(date, 6));
  return (
    <Card className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 p-2.5">
      <p className="min-w-0 text-base font-semibold leading-snug text-ink sm:text-xl">{label}</p>
      <DateNavigation
        previousLabel={mode === "day" ? t("daily.previousDay") : t("weekly.previousWeek")}
        nextLabel={mode === "day" ? t("daily.nextDay") : t("weekly.nextWeek")}
        resetLabel={mode === "week" ? t("weekly.thisWeek") : t(value === toIsoDate(new Date()) ? "common:actions.today" : "common:actions.backToToday")}
        onPrevious={() => onChange(toIsoDate(mode === "day" ? addDays(date, -1) : addWeeks(date, -1)))}
        onNext={() => onChange(toIsoDate(mode === "day" ? addDays(date, 1) : addWeeks(date, 1)))}
        onReset={() => {
          const today = new Date();
          onChange(toIsoDate(mode === "week" ? startOfWeek(today, { weekStartsOn: 1 }) : today));
        }}
      />
    </Card>
  );
}

export function WorkTypeBadge({ workType, className }: { workType: WorkType; className?: string }) {
  const { t } = useTranslation("planner");
  return <Badge tone="gray" className={className}>{t(`workTypes.${workType}`)}</Badge>;
}

export function formatMinutes(
  minutes: number | null,
  fallback = "—"
): string {
  if (minutes === null) return fallback;
  if (minutes < 60) {
    return i18n.t("planner:common.durationMinutes", { minutes });
  }
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return remaining
    ? i18n.t("planner:common.durationHoursMinutes", {
        hours,
        minutes: remaining
      })
    : i18n.t("planner:common.durationHours", { hours });
}

export function PlannerStat({
  label,
  value,
  detail,
  icon,
  action
}: {
  label: string;
  value: ReactNode;
  detail?: string;
  icon?: ReactNode;
  action: MetricAction;
}) {
  return (
    <MetricCard label={label} action={action} className="p-4 pr-8">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-secondary">
          {label}
        </p>
        {icon ? <span className="text-muted">{icon}</span> : null}
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-ink">
        {value}
      </p>
      {detail ? <p className="mt-1 text-sm text-secondary">{detail}</p> : null}
    </MetricCard>
  );
}

export function usePlannerMetricDetails() {
  const [searchParams, setSearchParams] = useSearchParams();
  const setDetails = (value?: string) =>
    setSearchParams((current) => {
      const params = new URLSearchParams(current);
      if (value) params.set("details", value);
      else params.delete("details");
      return params;
    }, { replace: true });

  return {
    selected: searchParams.get("details"),
    open: (value: string): MetricAction => ({ onClick: () => setDetails(value), dialog: true }),
    close: () => setDetails()
  };
}

export function taskMetricRow(task: Task) {
  return {
    id: task.id,
    title: task.title,
    detail: i18n.t("common:status.task." + task.status)
  };
}

export function workLogsHref(start: string, end: string = start) {
  return "/planner/logs?" + new URLSearchParams({ date_from: start, date_to: end });
}

export function MarkdownText({
  value,
  className
}: {
  value: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "whitespace-pre-wrap break-words text-sm leading-6 text-secondary",
        className
      )}
    >
      {value}
    </div>
  );
}
