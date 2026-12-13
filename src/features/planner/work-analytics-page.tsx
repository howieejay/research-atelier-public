import { addDays } from "date-fns";
import { BarChart3, Clock3, FileStack, ListTodo } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Card } from "@/components/ui/card";
import {
  PlannerDistributionChart,
  PlannerTrendsChart
} from "@/components/charts/planner-analytics-chart";
import { AppSegmentedControl } from "@/components/ui/button-group";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { MetricDetailsDialog } from "@/components/ui/metric-details-dialog";
import { PageHeader } from "@/components/ui/page-header";
import {
  formatMinutes,
  PlannerStat,
  taskMetricRow,
  workLogsHref
} from "@/features/planner/planner-shared";
import { ResearchHeatmap } from "@/features/planner/research-heatmap";
import { api } from "@/lib/api";
import type { AnalyticsTaskGroup } from "@/lib/types";
import { toIsoDate } from "@/lib/utils";

type Range = "7" | "30" | "90";

export function WorkAnalyticsPage() {
  const { t } = useTranslation(["planner", "common"]);
  const [taskGroup, setTaskGroup] = useState<AnalyticsTaskGroup | null>(null);
  const [range, setRange] = useState<Range>("30");
  const end = toIsoDate(new Date());
  const start = toIsoDate(addDays(new Date(), -(Number(range) - 1)));
  const overviewQuery = useQuery({
    queryKey: ["planner", "analytics", "overview", start, end],
    queryFn: () => api.workAnalyticsOverview(start, end)
  });
  const taskMetrics = {
    all: t("analytics.taskTotal"),
    completed: t("analytics.completed"),
    incomplete: t("analytics.incomplete"),
    overdue: t("analytics.overdue")
  };
  const taskMetric = (group: AnalyticsTaskGroup) => ({ onClick: () => setTaskGroup(group), dialog: true });
  const metricTasksQuery = useQuery({
    queryKey: ["planner", "analytics", "tasks", start, end, taskGroup],
    queryFn: () => api.workAnalyticsTasks(start, end, taskGroup ?? "all"),
    enabled: taskGroup !== null
  });
  const trendsQuery = useQuery({
    queryKey: ["planner", "analytics", "trends", start, end],
    queryFn: () =>
      api.workAnalyticsTrends(start, end, Number(range) > 30 ? "week" : "day")
  });
  const projectsQuery = useQuery({
    queryKey: ["planner", "analytics", "projects", start, end],
    queryFn: () => api.workAnalyticsProjects(start, end)
  });
  const attachmentsQuery = useQuery({
    queryKey: ["planner", "analytics", "attachments"],
    queryFn: api.workAnalyticsAttachments
  });
  const overview = overviewQuery.data;
  const trends = trendsQuery.data ?? [];
  const projects = projectsQuery.data ?? [];
  const attachments = attachmentsQuery.data;
  const loading =
    overviewQuery.isLoading ||
    trendsQuery.isLoading ||
    projectsQuery.isLoading ||
    attachmentsQuery.isLoading;
  const hasData =
    Boolean(overview?.task_total) ||
    Boolean(overview?.work_log_count) ||
    Boolean(attachments?.total_count);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("analytics.title")}
        actions={
          <AppSegmentedControl
            value={range}
            onValueChange={setRange}
            options={[
              { value: "7", label: t("analytics.last7") },
              { value: "30", label: t("analytics.last30") },
              { value: "90", label: t("analytics.last90") }
            ]}
          />
        }
      />

      <ResearchHeatmap />
      {taskGroup && (
        <MetricDetailsDialog
          details={{
            title: taskMetrics[taskGroup],
            rows: metricTasksQuery.data?.map((task) => {
              const row = taskMetricRow(task);
              return { ...row, detail: [row.detail, task.due_date].filter(Boolean).join(" · ") };
            })
          }}
          failed={metricTasksQuery.isError}
          onRetry={() => void metricTasksQuery.refetch()}
          onClose={() => setTaskGroup(null)}
        />
      )}

      {overviewQuery.isError ||
      trendsQuery.isError ||
      projectsQuery.isError ||
      attachmentsQuery.isError ? (
        <ErrorState
          description={t("common:errors.loadPlanner")}
          onRetry={() => {
            void overviewQuery.refetch();
            void trendsQuery.refetch();
            void projectsQuery.refetch();
            void attachmentsQuery.refetch();
          }}
        />
      ) : loading || !overview || !attachments ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : !hasData ? (
        <EmptyState
          compact
          icon={<BarChart3 className="h-5 w-5" aria-hidden="true" />}
          title={t("analytics.noData")}
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
            <PlannerStat
              label={taskMetrics.all}
              action={taskMetric("all")}
              value={overview.task_total}
              icon={<ListTodo className="h-4 w-4" aria-hidden="true" />}
            />
            <PlannerStat
              label={taskMetrics.completed}
              action={taskMetric("completed")}
              value={overview.task_completed}
            />
            <PlannerStat
              label={taskMetrics.incomplete}
              action={taskMetric("incomplete")}
              value={overview.task_incomplete}
            />
            <PlannerStat
              label={taskMetrics.overdue}
              action={taskMetric("overdue")}
              value={overview.task_overdue}
            />
            <PlannerStat
              label={t("analytics.workLogs")}
              action={{ href: workLogsHref(start, end) }}
              value={overview.work_log_count}
            />
            <PlannerStat
              label={t("analytics.recordedTime")}
              action={{ href: workLogsHref(start, end) }}
              value={formatMinutes(overview.recorded_minutes)}
              icon={<Clock3 className="h-4 w-4" aria-hidden="true" />}
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(320px,0.75fr)]">
            <Card className="p-4">
              <h2 className="text-[14px] font-semibold text-ink">
                {t("analytics.taskTrend")}
              </h2>
              <div className="mt-2">
                <PlannerTrendsChart points={trends} />
              </div>
            </Card>
            <Card className="p-4">
              <h2 className="text-[14px] font-semibold text-ink">
                {t("analytics.priorityDistribution")}
              </h2>
              <dl className="mt-4 space-y-3">
                {(["urgent", "high", "medium", "low"] as const).map((priority) => {
                  const count = overview.priority_distribution[priority] ?? 0;
                  return (
                    <div key={priority}>
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <dt className="text-secondary">{t("common:status.priority." + priority)}</dt>
                        <dd className="font-semibold tabular-nums text-ink">{count}</dd>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-subtle" aria-hidden="true">
                        <div className="h-full rounded-full bg-primary"
                          style={{ width: ((count / Math.max(overview.task_total, 1)) * 100) + "%" }} />
                      </div>
                    </div>
                  );
                })}
              </dl>
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card className="p-4">
              <div className="flex items-center gap-2">
                <FileStack className="h-4 w-4 text-muted" aria-hidden="true" />
                <h2 className="text-[14px] font-semibold text-ink">
                  {t("analytics.attachmentStages")}
                </h2>
              </div>
              <div className="mt-2">
                <PlannerDistributionChart
                  values={attachments.by_stage}
                  labelResolver={(key) =>
                    t(
                      `attachments.stages.${
                        key as "initial" | "in_progress" | "final"
                      }`
                    )
                  }
                />
              </div>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-muted" aria-hidden="true" />
                <h2 className="text-[14px] font-semibold text-ink">
                  {t("analytics.attachmentTypes")}
                </h2>
              </div>
              <div className="mt-2">
                <PlannerDistributionChart
                  values={attachments.by_extension}
                  labelResolver={(key) => key || t("attachments.unknownType")}
                />
              </div>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-[14px] font-semibold text-ink">
                {t("analytics.projectWorkload")}
              </h2>
            </div>
            {projects.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-sidebar/60 text-[15px] text-ink">
                    <tr>
                      <th scope="col" className="px-4 py-2.5 font-semibold">
                        {t("analytics.project")}
                      </th>
                      <th scope="col" className="px-4 py-2.5 font-semibold">
                        {t("analytics.taskTotal")}
                      </th>
                      <th scope="col" className="px-4 py-2.5 font-semibold">
                        {t("analytics.completed")}
                      </th>
                      <th scope="col" className="px-4 py-2.5 font-semibold">
                        {t("analytics.workLogs")}
                      </th>
                      <th scope="col" className="px-4 py-2.5 font-semibold">
                        {t("analytics.recordedTime")}
                      </th>
                      <th scope="col" className="px-4 py-2.5 font-semibold">
                        {t("analytics.attachmentCount")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {projects.map((project) => (
                      <tr
                        key={project.project_id ?? "unassigned"}
                        className="border-t border-line"
                      >
                        <td className="px-4 py-3 font-medium text-ink">
                          {project.project_id
                            ? project.project_name
                            : t("attachments.projectUnassigned")}
                        </td>
                        <td className="px-4 py-3 text-secondary">
                          {project.task_count}
                        </td>
                        <td className="px-4 py-3 text-secondary">
                          {project.completed_task_count}
                        </td>
                        <td className="px-4 py-3 text-secondary">
                          {project.work_log_count}
                        </td>
                        <td className="px-4 py-3 text-secondary">
                          {formatMinutes(project.recorded_minutes, "—")}
                        </td>
                        <td className="px-4 py-3 text-secondary">
                          {project.attachment_count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-4">
                <EmptyState
                  compact
                  title={t("analytics.noData")}
                />
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
