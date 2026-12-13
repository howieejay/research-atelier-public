import { useLocalDay } from "@/lib/use-local-day";
import { addDays, parseISO } from "date-fns";
import {
  ArchiveRestore,
  CalendarClock,
  CheckCircle2,
  Clock3,
  List,
  Plus,
  Trash2,
  Timer
} from "lucide-react";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { AppToast as toast } from "@/components/ui/toast";
import { ArchivedBadge, TaskStatusBadge, PriorityBadge } from "@/components/feature/status";
import { Button } from "@/components/ui/button";
import { AppSegmentedControl } from "@/components/ui/button-group";
import { Card } from "@/components/ui/card";
import { AppCheckbox } from "@/components/ui/checkbox";
import { AppDatePicker } from "@/components/ui/date-picker";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Field } from "@/components/ui/form";
import { Textarea } from "@/components/ui/input";
import { MetricDetailsDialog } from "@/components/ui/metric-details-dialog";
import { PageHeader } from "@/components/ui/page-header";
import { Tooltip } from "@/components/ui/tooltip";
import { useRestoreArchivedTask, useTrashTask } from "@/features/tasks/task-action-hooks";
import { WorkspaceTrashButton } from "@/components/feature/record-trash";
import { TaskDeleteDialog } from "@/features/tasks/task-actions";
import { TaskOrderHandle } from "@/features/tasks/task-order";
import { useTaskOrder } from "@/features/tasks/use-task-order";
import { TaskModal } from "@/features/tasks/task-modal";
import {
  formatMinutes,
  PlannerDateNavigator,
  PlannerStat,
  taskMetricRow,
  usePlannerMetricDetails,
  workLogsHref,
  WorkTypeBadge
} from "@/features/planner/planner-shared";
import { WorkLogFormDialog } from "@/features/planner/work-log-form";
import { api } from "@/lib/api";
import type { Task } from "@/lib/types";
import { cn, toIsoDate } from "@/lib/utils";

export function DailyPlannerPage() {
  const { t, i18n } = useTranslation(["planner", "common"]);
  const queryClient = useQueryClient();
  const ordering = useTaskOrder();
  const metric = usePlannerMetricDetails();
  const [pinnedDate, setPinnedDate] = useState<string | null>(null);
  const today = useLocalDay();
  const selectedDate = pinnedDate ?? today;
  const setSelectedDate = (value: string) => setPinnedDate(value && value !== today ? value : null);
  const [view, setView] = useState<"timeline" | "list">("timeline");
  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [logDialogOpen, setLogDialogOpen] = useState(false);
  const [rescheduleTask, setRescheduleTask] = useState<Task | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleReason, setRescheduleReason] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);

  const dailyQuery = useQuery({
    queryKey: ["planner", "daily", selectedDate],
    refetchInterval: 15_000,
    queryFn: () => api.dailyPlanner(selectedDate)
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
  const completeMutation = useMutation({
    mutationFn: (task: Task) =>
      api.updateTask(task.id, {
        status: task.status === "completed" ? "todo" : "completed"
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["planner"] }),
        queryClient.invalidateQueries({ queryKey: ["tasks"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["projects"] })
      ]);
      toast.success(t("daily.statusUpdated"));
    },
    onError: () => toast.error(t("daily.statusUpdateFailed"))
  });
  const rescheduleMutation = useMutation({
    mutationFn: () =>
      api.rescheduleTask(
        rescheduleTask!.id,
        rescheduleDate,
        rescheduleReason
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["planner"] }),
        queryClient.invalidateQueries({ queryKey: ["tasks"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] })
      ]);
      toast.success(t("daily.rescheduleSuccess"));
      setRescheduleTask(null);
      setRescheduleReason("");
    },
    onError: () => toast.error(t("daily.rescheduleFailed"))
  });
  const restoreArchivedTask = useRestoreArchivedTask();
  const deleteMutation = useTrashTask(() => setDeleteTarget(null));

  const data = dailyQuery.data;
  const tasks = useMemo(
    () => {
      const rows = data?.tasks ?? [];
      if (view === "list") return rows;
      return [...rows].sort((left, right) => {
        if (!left.start_time && !right.start_time) return 0;
        if (!left.start_time) return 1;
        if (!right.start_time) return -1;
        return left.start_time.localeCompare(right.start_time);
      });
    },
    [data?.tasks, view]
  );
  const projects = projectsQuery.data?.items ?? [];
  const allTasks = tasksQuery.data?.items ?? [];
  const reorderableTasks = tasks.filter((task) => !task.archived_at);
  const taskRows = tasks.map(taskMetricRow);
  const taskMetrics = {
    tasks: { title: t("overview.todayTasks"), rows: taskRows },
    completed: {
      title: t("overview.completed"),
      rows: tasks.filter((task) => task.status === "completed").map(taskMetricRow)
    },
    completion: { title: t("overview.completionRate"), rows: taskRows }
  };
  const details = Object.entries(taskMetrics).find(([key]) => key === metric.selected)?.[1];

  const openTask = (task?: Task) => {
    setEditingTask(task ?? null);
    setTaskDialogOpen(true);
  };
  const openReschedule = (task: Task) => {
    setRescheduleTask(task);
    setRescheduleDate(toIsoDate(addDays(parseISO(task.due_date ?? task.start_date ?? selectedDate), 1)));
  };

  const nextDate = toIsoDate(addDays(parseISO(rescheduleTask?.due_date ?? rescheduleTask?.start_date ?? selectedDate), 1));
  return (
    <div className="space-y-5">
      <PageHeader
        title={t("daily.title")}
        actions={
          <>
            <WorkspaceTrashButton />
            <Button
              variant="primary"
              icon={<Plus className="h-4 w-4" aria-hidden="true" />}
              onClick={() => openTask()}
            >
              {t("daily.addTask")}
            </Button>
          </>
        }
      />

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px]">
        <PlannerDateNavigator value={selectedDate} onChange={setSelectedDate} />
        <Card className="flex items-center gap-2 p-2.5">
          <span className="sr-only">{t("daily.selectDate")}</span>
          <AppDatePicker
            value={selectedDate}
            onChange={setSelectedDate}
            className="flex-1"
          />
        </Card>
      </div>

      {dailyQuery.isError ? (
        <ErrorState
          description={t("common:errors.loadPlanner")}
          onRetry={() => dailyQuery.refetch()}
        />
      ) : dailyQuery.isLoading || !data ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <PlannerStat
              label={t("overview.todayTasks")}
              value={data.summary.total_tasks}
              action={metric.open("tasks")}
            />
            <PlannerStat
              label={t("overview.completed")}
              value={data.summary.completed_tasks}
              action={metric.open("completed")}
              icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
            />
            <PlannerStat
              label={t("overview.completionRate")}
              value={`${data.summary.completion_rate}%`}
              action={metric.open("completion")}
            />
            <PlannerStat
              label={t("overview.recordedTime")}
              value={formatMinutes(data.summary.recorded_minutes)}
              action={{ href: workLogsHref(selectedDate) }}
              icon={<Timer className="h-4 w-4" aria-hidden="true" />}
            />
          </div>

          <section className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-[15px] font-semibold text-ink">
                  {t("daily.tasksTitle")}
                </h2>
              </div>
              <AppSegmentedControl
                value={view}
                onValueChange={setView}
                compact
                options={[
                  {
                    value: "timeline",
                    label: t("daily.timeline"),
                    icon: Clock3
                  },
                  { value: "list", label: t("daily.list"), icon: List }
                ]}
              />
            </div>

            {tasks.length ? (
              <Card className="overflow-hidden">
                {tasks.map((task) => (
                  <div
                    key={task.id}
                    {...(view === "list" && !task.archived_at ? ordering.row(task.id) : {})}
                    className={cn(
                      "group grid gap-x-3 gap-y-2 border-b border-line px-4 py-3 last:border-b-0",
                      view === "timeline"
                        ? "grid-cols-[5.5rem_minmax(0,1fr)] sm:grid-cols-[5.5rem_minmax(0,1fr)_auto]"
                        : "grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto]",
                      task.status === "completed" && "bg-mint/5"
                    )}
                  >
                    {view === "timeline" ? (
                      <div className="break-words pt-0.5 text-sm leading-6 tabular-nums text-secondary">
                        {task.start_time || task.end_time ? (
                          <>
                            {task.start_time && (
                              <time dateTime={task.start_time} className="block font-semibold text-ink">{task.start_time}</time>
                            )}
                            {task.end_time && (
                              <time dateTime={task.end_time} className="block">
                                {!task.start_time && <span className="sr-only">{t("common:controls.endTime")} </span>}
                                {task.end_time}
                              </time>
                            )}
                          </>
                        ) : (
                          <span>{t("daily.unscheduled")}</span>
                        )}
                      </div>
                    ) : null}
                    <div className="flex min-w-0 items-start gap-3">
                      <AppCheckbox
                        checked={task.status === "completed"}
                        onCheckedChange={() =>
                          completeMutation.mutate(task)
                        }
                        ariaLabel={task.title}
                        className="mt-[5px]"
                      />
                      <button
                        type="button"
                        className="min-w-0 flex-1 text-left"
                        onClick={() => openTask(task)}
                      >
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span
                            className={cn(
                              "min-w-0 break-words text-base font-semibold leading-6 text-ink",
                              task.status === "completed" && "text-muted line-through"
                            )}
                          >
                            {task.title}
                          </span>
                          <span className="flex flex-wrap items-center gap-1.5">
                            <TaskStatusBadge status={task.status} className="h-7 whitespace-nowrap text-[13px]" />
                            {task.archived_at && <ArchivedBadge />}
                            <PriorityBadge priority={task.priority} className="h-7 whitespace-nowrap text-[13px]" />
                          </span>
                        </span>
                        {task.description ? (
                          <span className="mt-0.5 line-clamp-2 break-words text-sm leading-5 text-secondary">
                            {task.description}
                          </span>
                        ) : null}
                        {task.project_name || task.planned_minutes !== null || task.completed_at ? (
                          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-secondary">
                            {task.project_name ? <span className="min-w-0 break-words">{task.project_name}</span> : null}
                            {task.completed_at && <time dateTime={task.completed_at}>{t("daily.completedAt", { time: new Date(task.completed_at).toLocaleString(i18n.resolvedLanguage, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) })}</time>}
                            {task.actual_minutes !== null && <span>{t("daily.actualDuration", { minutes: task.actual_minutes })}</span>}
                            {task.planned_minutes !== null ? (
                              <span>{t("daily.plannedDuration", { minutes: task.planned_minutes })}</span>
                            ) : null}
                          </span>
                        ) : null}
                      </button>
                    </div>
                    <div className={cn("flex items-center justify-end gap-1 self-center", view === "timeline" && "col-start-2 sm:col-start-auto")}>
                      {view === "list" && !task.archived_at && <TaskOrderHandle task={task} tasks={reorderableTasks} ordering={ordering} />}
                      {task.reschedule_count > 0 ? (
                        <span className="mr-1 text-xs text-cream-strong">
                          +{task.reschedule_count}
                        </span>
                      ) : null}
                      <Tooltip label={t("daily.reschedule")} side="top">
                        <Button
                          variant="icon"
                          className="size-11 sm:size-9"
                          aria-label={t("daily.reschedule")}
                          onClick={() => openReschedule(task)}
                        >
                          <CalendarClock className="size-[18px]" aria-hidden="true" />
                        </Button>
                      </Tooltip>
                      {task.archived_at && (
                        <Tooltip label={t("tasks:menu.restoreFromArchive")} side="top">
                          <Button variant="icon" className="size-11 sm:size-9"
                            aria-label={t("tasks:menu.restoreFromArchive")}
                            onClick={() => restoreArchivedTask.mutate(task.id)}>
                            <ArchiveRestore className="size-[18px]" aria-hidden="true" />
                          </Button>
                        </Tooltip>
                      )}
                      <Tooltip label={t("common:actions.delete")} side="top">
                        <Button
                          variant="icon"
                          className="size-11 hover:text-danger sm:size-9"
                          aria-label={t("common:actions.delete")}
                          onClick={() => setDeleteTarget(task)}
                        >
                          <Trash2 className="size-[18px]" aria-hidden="true" />
                        </Button>
                      </Tooltip>
                    </div>
                  </div>
                ))}
              </Card>
            ) : (
              <EmptyState
                compact
                icon={<CheckCircle2 className="h-5 w-5" aria-hidden="true" />}
                title={t("daily.noTasks")}
              />
            )}
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold text-ink">
                {t("daily.workLogTitle")}
              </h2>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setLogDialogOpen(true)}
              >
                {t("daily.addLog")}
              </Button>
            </div>
            {data.logs.length ? (
              <div className="grid gap-3 lg:grid-cols-2">
                {data.logs.map((log) => (
                  <Card key={log.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-[13px] font-semibold text-ink">
                            {log.title}
                          </h3>
                          <WorkTypeBadge workType={log.work_type} />
                        </div>
                        <p className="mt-1 text-xs text-secondary">
                          {formatMinutes(log.duration_minutes, t("common.notRecorded"))}
                        </p>
                      </div>
                    </div>
                    {log.content ? (
                      <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm leading-5 text-secondary">
                        {log.content}
                      </p>
                    ) : null}
                  </Card>
                ))}
              </div>
            ) : (
              <EmptyState
                compact
                icon={<Clock3 className="h-5 w-5" aria-hidden="true" />}
                title={t("daily.noLogs")}
              />
            )}
          </section>
        </>
      )}

      {data && details && <MetricDetailsDialog details={details} onClose={metric.close} />}
      <TaskModal
        open={taskDialogOpen}
        onOpenChange={(open) => {
          setTaskDialogOpen(open);
          if (!open) setEditingTask(null);
        }}
        task={editingTask}
        projects={projects}
        defaultDueDate={selectedDate}
      />
      <WorkLogFormDialog
        open={logDialogOpen}
        onOpenChange={setLogDialogOpen}
        projects={projects}
        tasks={allTasks}
        defaultDate={selectedDate}
      />
      <Dialog
        open={Boolean(rescheduleTask)}
        onOpenChange={(open) => !open && setRescheduleTask(null)}
        title={t("daily.rescheduleTitle")}
        size="sm"
        headerClassName="px-4 py-3"
        bodyClassName="px-4 py-3"
        footerClassName="px-4 py-2.5"
        description={t("daily.rescheduleDescription", {
          date: rescheduleDate
        })}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setRescheduleTask(null)}
              disabled={rescheduleMutation.isPending}
            >
              {t("common:actions.cancel")}
            </Button>
            <Button
              variant="primary"
              disabled={!rescheduleDate || rescheduleDate < nextDate}
              loading={rescheduleMutation.isPending}
              onClick={() => rescheduleMutation.mutate()}
            >
              {t("daily.reschedule")}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={t("common:controls.selectDate")} htmlFor="reschedule-date">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
              <AppDatePicker
                id="reschedule-date"
                value={rescheduleDate}
                onChange={setRescheduleDate}
                min={nextDate}
              />
              <Button type="button" variant="secondary" onClick={() => setRescheduleDate(nextDate)}>
                {t("daily.nextDay")}
              </Button>
            </div>
          </Field>
          <Field label={t("daily.rescheduleReason")} htmlFor="reschedule-reason">
            <Textarea
              id="reschedule-reason"
              className="min-h-20"
              value={rescheduleReason}
              onChange={(event) => setRescheduleReason(event.target.value)}
              placeholder={t("daily.rescheduleReasonPlaceholder")}
            />
          </Field>
        </div>
      </Dialog>
      <TaskDeleteDialog
        task={deleteTarget}
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        loading={deleteMutation.isPending}
        onConfirm={() =>
          deleteTarget && deleteMutation.mutate(deleteTarget.id)
        }
      />
    </div>
  );
}
