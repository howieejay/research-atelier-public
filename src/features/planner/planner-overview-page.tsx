import { addDays, parseISO } from "date-fns";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  FileText,
  Paperclip,
  Plus,
  Target
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { PriorityBadge } from "@/components/feature/status";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, Skeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import {
  formatMinutes,
  PlannerStat,
  workLogsHref,
  WorkTypeBadge
} from "@/features/planner/planner-shared";
import { WorkLogFormDialog } from "@/features/planner/work-log-form";
import { TaskModal } from "@/features/tasks/task-modal";
import { api } from "@/lib/api";
import { formatLocalDate, relativeTime, toIsoDate } from "@/lib/utils";

function RecentEmptyState({ icon, title }: { icon: ReactNode; title: string }) {
  return (
    <div className="mt-1 flex items-center gap-2.5 rounded-lg border border-dashed border-line bg-sidebar/50 px-3 py-2">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">{icon}</span>
      <p className="min-w-0 break-words text-sm font-medium text-secondary">{title}</p>
    </div>
  );
}

export function PlannerOverviewPage() {
  const { t, i18n } = useTranslation(["planner", "common"]);
  const navigate = useNavigate();
  const [taskOpen, setTaskOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const overviewQuery = useQuery({
    queryKey: ["planner", "overview", toIsoDate(new Date())],
    refetchInterval: 15_000,
    queryFn: () => api.plannerOverview(toIsoDate(new Date()))
  });
  const projectsQuery = useQuery({
    queryKey: ["projects", "planner-options"],
    queryFn: () =>
      api.listProjects({
        status: "all",
        limit: 200,
        sort: "name",
        order: "asc"
      })
  });
  const tasksQuery = useQuery({
    queryKey: ["tasks", "planner-options"],
    queryFn: () => api.listTasks({ scope: "active", limit: 500 })
  });
  const overview = overviewQuery.data;
  const projects = projectsQuery.data?.items ?? [];
  const tasks = tasksQuery.data?.items ?? [];

  if (overviewQuery.isError) {
    return (
      <ErrorState
        description={t("common:errors.loadPlanner")}
        onRetry={() => overviewQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("overview.title")}
        actions={
          <>
            <Button
              variant="secondary"
              icon={<Clock3 className="h-4 w-4" aria-hidden="true" />}
              onClick={() => setLogOpen(true)}
            >
              {t("overview.newLog")}
            </Button>
            <Button
              variant="primary"
              icon={<Plus className="h-4 w-4" aria-hidden="true" />}
              onClick={() => setTaskOpen(true)}
            >
              {t("overview.newTask")}
            </Button>
          </>
        }
      />

      {overviewQuery.isLoading || !overview ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : (
        <>
          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink">
                {t("overview.today")}
              </h2>
              <Button
                variant="ghost"
                className="h-8 gap-1 px-2 text-primary hover:text-primary"
                onClick={() => navigate("/planner/daily")}
              >
                {t("overview.openDaily")}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <PlannerStat
                label={t("overview.todayTasks")}
                action={{ href: "/planner/daily?details=tasks" }}
                value={overview.today_summary.total_tasks}
                detail={t("overview.inProgress") + ` ${overview.today_summary.in_progress_tasks}`}
              />
              <PlannerStat
                label={t("overview.completed")}
                action={{ href: "/planner/daily?details=completed" }}
                value={overview.today_summary.completed_tasks}
                icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
              />
              <PlannerStat
                label={t("overview.completionRate")}
                action={{ href: "/planner/daily?details=completion" }}
                value={`${overview.today_summary.completion_rate}%`}
              />
              <PlannerStat
                label={t("overview.recordedTime")}
                action={{ href: workLogsHref(overview.date) }}
                value={formatMinutes(overview.today_summary.recorded_minutes)}
                icon={<Clock3 className="h-4 w-4" aria-hidden="true" />}
              />
            </div>
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink">
                {t("overview.week")}
              </h2>
              <Button
                variant="ghost"
                className="h-8 gap-1 px-2 text-primary hover:text-primary"
                onClick={() => navigate("/planner/weekly")}
              >
                {t("overview.openWeekly")}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <PlannerStat
                label={t("overview.plannedGoals")}
                action={{ href: "/planner/weekly?details=goals" }}
                value={overview.week_summary.planned_goals}
                icon={<Target className="h-4 w-4" aria-hidden="true" />}
              />
              <PlannerStat
                label={t("overview.completedGoals")}
                action={{ href: "/planner/weekly?details=completed" }}
                value={overview.week_summary.completed_goals}
              />
              <PlannerStat
                label={t("weekly.weeklyCompletionRate")}
                action={{ href: "/planner/weekly?details=completion" }}
                value={`${overview.week_summary.completion_rate}%`}
              />
              <PlannerStat
                label={t("overview.weekLogs")}
                action={{ href: workLogsHref(overview.week_start, toIsoDate(addDays(parseISO(overview.week_start), 6))) }}
                value={overview.week_summary.work_logs}
              />
              <PlannerStat
                label={t("overview.activeProjects")}
                action={{ href: "/planner/weekly?details=projects" }}
                value={overview.week_summary.projects}
              />
            </div>
          </section>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card data-planner-focus className="min-w-0 p-4">
              <h2 className="text-base font-semibold text-ink">
                {t("overview.focusTitle")}
              </h2>
              {overview.focus_tasks.length ? (
                <div className="mt-3 divide-y divide-line">
                  {overview.focus_tasks.map((task) => (
                    <button
                      type="button"
                      key={task.id}
                      onClick={() => navigate("/planner/daily")}
                      className="flex w-full items-center gap-3 py-2.5 text-left transition hover:text-primary"
                    >
                      <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                          <span className="min-w-0 break-words text-base font-medium text-ink">{task.title}</span>
                          <PriorityBadge priority={task.priority} className="h-5 shrink-0 px-1.5 text-xs" />
                        </span>
                        <span className="mt-0.5 block break-words text-sm text-secondary">
                          {task.project_name || t("common:common.noProject")} ·{" "}
                          {task.start_time
                            ? `${task.start_time}${task.end_time ? `–${task.end_time}` : ""}`
                            : t("daily.unscheduled")}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="mt-3 flex min-h-9 flex-wrap items-center justify-between gap-2">
                  <p className="text-base leading-6 text-secondary">{t("overview.emptyTasks")}</p>
                  <Button onClick={() => setTaskOpen(true)}>
                    {t("overview.newTask")}
                  </Button>
                </div>
              )}
            </Card>

            <Card data-planner-upcoming className="min-w-0 p-4">
              <h2 className="text-base font-semibold text-ink">
                {t("overview.upcomingTitle")}
              </h2>
              {overview.upcoming_tasks.length ? (
                <div className="mt-3 divide-y divide-line">
                  {overview.upcoming_tasks.slice(0, 6).map((task) => (
                    <div key={task.id} className="flex items-center gap-2 py-2">
                      {task.due_date && (
                        <time dateTime={task.due_date} className="shrink-0 whitespace-nowrap rounded-md bg-subtle px-2 py-1 text-sm tabular-nums text-secondary">
                          {formatLocalDate(task.due_date, i18n.resolvedLanguage, "short")}
                        </time>
                      )}
                      <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
                        <span className="min-w-0 break-words text-base font-medium text-ink">{task.title}</span>
                        <PriorityBadge priority={task.priority} className="h-5 shrink-0 px-1.5 text-xs" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-3 flex min-h-9 items-center text-base leading-6 text-secondary">
                  {t("overview.emptyUpcoming")}
                </p>
              )}
            </Card>
          </div>

          <div className="grid items-start gap-3 xl:grid-cols-3">
            <Card className="min-w-0 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-ink">
                  {t("overview.recentLogs")}
                </h2>
                <Button variant="ghost" className="h-8 px-2 text-primary hover:text-primary" onClick={() => navigate("/planner/logs")}>
                  {t("overview.openLogs")}
                </Button>
              </div>
              {overview.recent_logs.length ? (
                <div className="mt-1 divide-y divide-line">
                  {overview.recent_logs.slice(0, 4).map((log) => (
                    <button
                      type="button"
                      key={log.id}
                      className="w-full py-2.5 text-left"
                      onClick={() => navigate("/planner/logs")}
                    >
                      <div className="flex items-center gap-2">
                        <WorkTypeBadge workType={log.work_type} />
                        <span className="text-xs text-secondary">
                          {formatLocalDate(
                            log.log_date,
                            i18n.resolvedLanguage,
                            "short"
                          )}
                        </span>
                      </div>
                      <p className="mt-1 break-words text-sm font-medium text-ink">
                        {log.title}
                      </p>
                    </button>
                  ))}
                </div>
              ) : (
                <RecentEmptyState
                  icon={<Clock3 className="h-4 w-4" aria-hidden="true" />}
                  title={t("overview.emptyLogs")}
                />
              )}
            </Card>

            <Card className="min-w-0 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-ink">
                  {t("overview.recentReports")}
                </h2>
                <Button variant="ghost" className="h-8 px-2 text-primary hover:text-primary" onClick={() => navigate("/planner/reports")}>
                  {t("overview.openReports")}
                </Button>
              </div>
              {overview.recent_reports.length ? (
                <div className="mt-1 divide-y divide-line">
                  {overview.recent_reports.map((report) => (
                    <button
                      type="button"
                      key={report.id}
                      className="w-full py-2.5 text-left"
                      onClick={() => navigate("/planner/reports")}
                    >
                      <div className="flex items-center gap-2">
                        <FileText className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                        <p className="min-w-0 flex-1 break-words text-sm font-medium text-ink">
                          {report.title}
                        </p>
                      </div>
                      <p className="mt-1 text-xs text-secondary">
                        {t(`reports.status.${report.status}`)} ·{" "}
                        {relativeTime(report.updated_at)}
                      </p>
                    </button>
                  ))}
                </div>
              ) : (
                <RecentEmptyState
                  icon={<FileText className="h-4 w-4" aria-hidden="true" />}
                  title={t("overview.emptyReports")}
                />
              )}
            </Card>

            <Card className="min-w-0 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-ink">
                  {t("overview.recentAttachments")}
                </h2>
                <Button
                  variant="ghost"
                  className="h-8 px-2 text-primary hover:text-primary"
                  onClick={() => navigate("/attachments")}
                >
                  {t("overview.openAttachments")}
                </Button>
              </div>
              {overview.recent_attachments.length ? (
                <div className="mt-1 divide-y divide-line">
                  {overview.recent_attachments.slice(0, 4).map((attachment) => (
                    <button
                      type="button"
                      key={attachment.id}
                      className="flex w-full items-center gap-2 py-2.5 text-left"
                      onClick={() => navigate("/attachments")}
                    >
                      <Paperclip className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                      <span className="min-w-0 flex-1 break-words text-sm font-medium text-ink">
                        {attachment.display_name}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <RecentEmptyState
                  icon={<Paperclip className="h-4 w-4" aria-hidden="true" />}
                  title={t("overview.emptyAttachments")}
                />
              )}
            </Card>
          </div>
        </>
      )}

      <TaskModal
        open={taskOpen}
        onOpenChange={setTaskOpen}
        projects={projects}
        defaultDueDate={toIsoDate(new Date())}
      />
      <WorkLogFormDialog
        open={logOpen}
        onOpenChange={setLogOpen}
        projects={projects}
        tasks={tasks}
        defaultDate={toIsoDate(new Date())}
      />
    </div>
  );
}
