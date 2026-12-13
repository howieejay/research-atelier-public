import { format, parseISO } from "date-fns";
import { ArrowRight, CalendarDays, CheckCircle2, FileText, NotebookPen } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, Skeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { api } from "@/lib/api";
import type { ResearchHeatmapPoint } from "@/lib/types";
import { cn, toIsoDate } from "@/lib/utils";

const activityColors = ["bg-subtle", "bg-primary/20", "bg-primary/40", "bg-primary/65", "bg-primary"];
const activity = (point: ResearchHeatmapPoint) => point.tasks_completed + point.work_logs + point.notes;
function ResearchActivitySummary({ points }: { points: ResearchHeatmapPoint[] }) {
  const { t, i18n } = useTranslation("planner");
  const totals = points.reduce((summary, point) => {
    if (activity(point) > 0) summary.days += 1;
    summary.tasks += point.tasks_completed;
    summary.logs += point.work_logs;
    summary.notes += point.notes;
    return summary;
  }, { days: 0, tasks: 0, logs: 0, notes: 0 });
  const metrics = [
    { label: t("heatmap.activeDays"), value: totals.days, icon: CalendarDays },
    { label: t("heatmap.completedTasks"), value: totals.tasks, icon: CheckCircle2 },
    { label: t("analytics.workLogs"), value: totals.logs, icon: FileText },
    { label: t("quickNotes.heading"), value: totals.notes, icon: NotebookPen }
  ];
  const numberFormatter = new Intl.NumberFormat(i18n.resolvedLanguage);

  return (
    <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {metrics.map(({ label, value, icon: Icon }) => (
        <Card key={label} className="min-w-0 p-3 sm:p-4">
          <dt className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-medium text-secondary">
            <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>{label}</span>
          </dt>
          <dd className="mt-2 text-2xl font-semibold tabular-nums text-ink">
            {numberFormatter.format(value)}
          </dd>
        </Card>
      ))}
    </dl>
  );
}

export function ResearchHeatmap({ standalone = false, compact = false }: { standalone?: boolean; compact?: boolean }) {
  const { t, i18n } = useTranslation(["planner", "common"]);
  const lastDay = toIsoDate(new Date());
  const [selectedDate, setSelectedDate] = useState(lastDay);
  const grid = useRef<HTMLDivElement>(null);
  const query = useQuery({
    queryKey: ["research-heatmap", lastDay],
    queryFn: () => api.researchHeatmap(lastDay),
    refetchOnWindowFocus: true
  });
  const points = query.data ?? [];
  const last = points.at(-1);
  const selected = points.find((point) => point.date === selectedDate) ?? last;
  const locale = i18n.resolvedLanguage;
  const monthFormatter = new Intl.DateTimeFormat(locale, { month: "short" });
  const dateFormatter = new Intl.DateTimeFormat(locale, { dateStyle: "full" });
  const weekdayFormatter = new Intl.DateTimeFormat(locale, { weekday: "short" });
  const compactWeekdayFormatter = locale === "zh-CN"
    ? new Intl.DateTimeFormat(locale, { weekday: "narrow" })
    : weekdayFormatter;
  const first = points[0];
  const period = t("heatmap.period");
  const range = standalone && first && last
    ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).formatRange(parseISO(first.date), parseISO(last.date))
    : null;
  const leading = first ? (parseISO(first.date).getDay() + 6) % 7 : 0;
  const columns = Math.ceil((leading + points.length) / 7);
  const cellHeight = cn("h-4 sm:h-5", !compact && "[@container_(min-width:38rem)]:h-7");
  const labels = new Map<number, string>();
  let previousMonth = "";
  points.forEach((point, index) => {
    const month = format(parseISO(point.date), "yyyy-MM");
    if (month !== previousMonth) {
      labels.set(Math.floor((leading + index) / 7), monthFormatter.format(parseISO(point.date)));
      previousMonth = month;
    }
  });

  function moveFocus(event: KeyboardEvent, index: number) {
    const shifts: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };
    if (!(event.key in shifts) && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? points.length - 1 : index + (shifts[event.key] ?? 0);
    grid.current?.querySelector<HTMLButtonElement>(`[data-day-index="${Math.max(0, Math.min(points.length - 1, next))}"]`)?.focus();
  }

  const heatmap = (
    <Card
      className={cn("min-w-0 p-4 [container-type:inline-size]", !compact && "sm:p-5", standalone && "mt-4")}
      data-dashboard-heatmap={compact ? "" : undefined}
    >
      <div className={cn("flex flex-wrap items-baseline justify-between gap-2", compact && "min-h-8 items-center")}>
        <h2 className="text-base font-semibold text-ink">{t("heatmap.title")}</h2>
        {!standalone && <span className="text-xs text-secondary">{period}</span>}
      </div>
      {query.isError ? <div className="mt-4"><ErrorState description={t("heatmap.loadFailed")} onRetry={() => query.refetch()} /></div> :
        !selected ? <Skeleton className="mt-4 h-44" /> : (
          <div
            className={cn(
              "grid",
              compact
                ? "mt-2 gap-3 [@container_(min-width:25rem)]:grid-cols-[minmax(0,1fr)_clamp(8rem,30%,12rem)]"
                : "mt-4 gap-4 [@container_(min-width:38rem)]:grid-cols-[minmax(0,1fr)_clamp(12rem,26%,20rem)]"
            )}
            data-heatmap-layout
          >
            <div className="min-w-0">
              <div className="grid gap-x-1.5 gap-y-1 sm:gap-x-2"
                style={{ gridTemplateColumns: `auto repeat(${columns}, minmax(0, 1fr))` }}>
                <div />
                {Array.from({ length: columns }, (_, index) => (
                  <span key={index} className="h-5 whitespace-nowrap text-[10px] text-secondary sm:text-xs">
                    {labels.get(index)}
                  </span>
                ))}
                <div
                  className="grid grid-rows-7 gap-1 whitespace-nowrap text-[11px] leading-none text-secondary sm:gap-1.5 sm:text-xs"
                  aria-hidden="true"
                  data-heatmap-weekdays
                >
                  {Array.from({ length: 7 }, (_, day) => {
                    const date = new Date(2024, 0, 1 + day);
                    return (
                      <div key={day} className="flex items-center pr-0.5">
                        <span className="sm:hidden">{compactWeekdayFormatter.format(date)}</span>
                        <span className="hidden sm:inline">{weekdayFormatter.format(date)}</span>
                      </div>
                    );
                  })}
                </div>
                <div
                  ref={grid}
                  role="group"
                  aria-label={t("heatmap.title")}
                  className="col-start-2 grid grid-flow-col grid-rows-7 gap-1 sm:gap-1.5"
                  style={{ gridColumnEnd: -1, gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
                >
                  {Array.from({ length: leading }, (_, index) => (
                    <span key={index} aria-hidden="true" className={cellHeight} />
                  ))}
                  {points.map((point, index) => {
                    const total = activity(point);
                    const active = selected.date === point.date;
                    const label = t("heatmap.day", { date: dateFormatter.format(parseISO(point.date)), count: total });
                    return (
                      <button key={point.date} type="button"
                        data-day-index={index}
                        className={cn("min-w-0 rounded-[4px] transition-colors hover:ring-1 hover:ring-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                          cellHeight,
                          activityColors[Math.min(total, 4)],
                          active && "ring-1 ring-primary ring-offset-1 ring-offset-surface")}
                        tabIndex={active ? 0 : -1}
                        title={label}
                        aria-label={label}
                        aria-pressed={active}
                        onClick={() => setSelectedDate(point.date)}
                        onFocus={() => setSelectedDate(point.date)}
                        onKeyDown={(event) => moveFocus(event, index)}
                      />
                    );
                  })}
                </div>
              </div>
              <div className={cn("flex items-center justify-end gap-1.5 text-xs text-secondary", compact ? "mt-2" : "mt-3")}>
                <span>{t("heatmap.less")}</span>
                {activityColors.map((color) => <span key={color} aria-hidden="true" className={cn("h-3 w-3 rounded-[3px]", color)} />)}
                <span>{t("heatmap.more")}</span>
              </div>
            </div>
            <div className={cn("rounded-control bg-subtle p-3", compact ? "self-start" : "sm:p-4")}>
              <p className="text-sm font-semibold text-ink">{dateFormatter.format(parseISO(selected.date))}</p>
              <dl className="mt-2 space-y-1.5 text-[13px] text-secondary">
                <div className="flex justify-between gap-2"><dt>{t("analytics.completed")}</dt><dd className="font-semibold text-ink">{selected.tasks_completed}</dd></div>
                <div className="flex justify-between gap-2"><dt>{t("analytics.workLogs")}</dt><dd className="font-semibold text-ink">{selected.work_logs}</dd></div>
                <div className="flex justify-between gap-2"><dt>{t("quickNotes.heading")}</dt><dd className="font-semibold text-ink">{selected.notes}</dd></div>
              </dl>
              {activity(selected) === 0 && (
                <p className="mt-4 border-t border-line pt-3 text-[13px] leading-5 text-secondary">
                  {t("heatmap.emptyDay")}
                </p>
              )}
            </div>
          </div>
        )}
    </Card>
  );

  if (!standalone) return heatmap;

  return (
    <>
      <PageHeader
        title={t("common:nav.researchAnalytics")}
        description={range ? `${period} · ${range}` : period}
        actions={
          <Button asChild>
            <Link to="/planner/analytics">
              {t("common:nav.plannerAnalytics")}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        }
      />
      {query.isLoading ? (
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-24" />)}
        </div>
      ) : !query.isError && selected ? <ResearchActivitySummary points={points} /> : null}
      {heatmap}
    </>
  );
}
