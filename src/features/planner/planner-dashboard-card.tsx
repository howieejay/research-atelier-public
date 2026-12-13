import { addDays, parseISO } from "date-fns";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  FileText,
  Paperclip,
  Target
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MetricCard } from "@/components/ui/metric-card";
import { Skeleton } from "@/components/ui/feedback";
import { workLogsHref } from "@/features/planner/planner-shared";
import type { PlannerOverview } from "@/lib/types";
import { toIsoDate } from "@/lib/utils";

export function PlannerDashboardCard({ data }: { data?: PlannerOverview }) {
  const { t } = useTranslation(["planner", "common"]);
  const navigate = useNavigate();
  if (!data) return <Skeleton className="h-48" />;

  const metrics = [
    {
      label: t("overview.todayTasks"),
      value: data.today_summary.total_tasks,
      detail: `${data.today_summary.completed_tasks} ${t("overview.completed")}`,
      href: "/planner/daily?details=tasks",
      icon: CheckCircle2
    },
    {
      label: t("overview.plannedGoals"),
      value: data.week_summary.planned_goals,
      detail: `${data.week_summary.completed_goals} ${t("overview.completedGoals")}`,
      href: "/planner/weekly?details=goals",
      icon: Target
    },
    {
      label: t("overview.weekLogs"),
      value: data.week_summary.work_logs,
      detail: t("overview.recentLogs"),
      href: workLogsHref(data.week_start, toIsoDate(addDays(parseISO(data.week_start), 6))),
      icon: Clock3
    }
  ];

  return (
    <Card className="min-w-0 p-4" data-dashboard-planner>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2">
        <h2 className="text-base font-semibold text-ink">
          {t("overview.title")}
        </h2>
        <Button
          variant="ghost"
          className="h-8 px-2 text-primary hover:text-primary"
          icon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => navigate("/planner")}
        >
          {t("daily.today")}
        </Button>
        <p className="col-span-2 break-words text-[13px] leading-5 text-secondary">
          {data.date} · {t("overview.week")}
        </p>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <MetricCard
              key={metric.label}
              label={metric.label}
              action={{ href: metric.href }}
              className="min-w-0 bg-sidebar/40 p-3 pr-8 shadow-none"
            >
              <div className="flex items-start gap-1.5 text-secondary">
                <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="text-[13px] font-medium leading-5">
                  {metric.label}
                </span>
              </div>
              <p className="mt-2 text-xl font-semibold text-ink">
                {metric.value}
              </p>
              <p className="mt-0.5 text-xs text-secondary">{metric.detail}</p>
            </MetricCard>
          );
        })}
      </div>
      <div className="mt-3 grid gap-3 border-t border-line pt-3 lg:grid-cols-3">
        <section className="min-w-0">
          <h3 className="flex items-start gap-1.5 text-sm font-semibold text-ink">
            <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-secondary" aria-hidden="true" />
            {t("overview.recentLogs")}
          </h3>
          {data.recent_logs.length ? (
            data.recent_logs.slice(0, 2).map((log) => (
              <button
                type="button"
                key={log.id}
                className="mt-1.5 line-clamp-2 w-full break-words rounded-sm text-left text-[13px] leading-5 text-ink hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                onClick={() => navigate("/planner/logs")}
              >
                {log.title}
              </button>
            ))
          ) : (
            <p className="mt-1.5 text-[13px] leading-5 text-secondary">
              {t("overview.emptyLogs")}
            </p>
          )}
        </section>
        <section className="min-w-0">
          <h3 className="flex items-start gap-1.5 text-sm font-semibold text-ink">
            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-secondary" aria-hidden="true" />
            {t("overview.recentReports")}
          </h3>
          {data.recent_reports.length ? (
            data.recent_reports.slice(0, 2).map((report) => (
              <button
                type="button"
                key={report.id}
                className="mt-1.5 line-clamp-2 w-full break-words rounded-sm text-left text-[13px] leading-5 text-ink hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                onClick={() => navigate("/planner/reports")}
              >
                {report.title}
              </button>
            ))
          ) : (
            <p className="mt-1.5 text-[13px] leading-5 text-secondary">
              {t("overview.emptyReports")}
            </p>
          )}
        </section>
        <section className="min-w-0">
          <h3 className="flex items-start gap-1.5 text-sm font-semibold text-ink">
            <Paperclip className="mt-0.5 h-4 w-4 shrink-0 text-secondary" aria-hidden="true" />
            {t("overview.recentAttachments")}
          </h3>
          {data.recent_attachments.length ? (
            data.recent_attachments.slice(0, 2).map((attachment) => (
              <button
                type="button"
                key={attachment.id}
                className="mt-1.5 line-clamp-2 w-full break-words rounded-sm text-left text-[13px] leading-5 text-ink hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                onClick={() => navigate("/attachments")}
              >
                {attachment.display_name}
              </button>
            ))
          ) : (
            <p className="mt-1.5 text-[13px] leading-5 text-secondary">
              {t("overview.emptyAttachments")}
            </p>
          )}
        </section>
      </div>
    </Card>
  );
}
