import { zodResolver } from "@hookform/resolvers/zod";
import { addDays, startOfWeek } from "date-fns";
import { Plus, Target } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { AppToast as toast } from "@/components/ui/toast";
import { MoveRecordToTrashDialog, PlannerArchiveButton, WorkspaceTrashButton } from "@/components/feature/record-trash";
import { PriorityBadge, TaskStatusBadge } from "@/components/feature/status";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AppCheckbox } from "@/components/ui/checkbox";
import { AppCombobox } from "@/components/ui/combobox";
import { AppDatePicker } from "@/components/ui/date-picker";
import { Dialog } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Field } from "@/components/ui/form";
import { Input, Textarea } from "@/components/ui/input";
import { MetricDetailsDialog } from "@/components/ui/metric-details-dialog";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { AppSelect } from "@/components/ui/select";
import {
  AttachmentComposer
} from "@/features/attachments/attachment-composer";
import { uploadPendingAttachments } from "@/features/attachments/attachment-upload";
import {
  PlannerDateNavigator,
  PlannerStat,
  taskMetricRow,
  usePlannerMetricDetails,
  WorkTypeBadge
} from "@/features/planner/planner-shared";
import { api } from "@/lib/api";
import type {
  Project,
  Task,
  WeeklyGoal
} from "@/lib/types";
import { cn, formatLocalDate, toIsoDate } from "@/lib/utils";

function schema(t: (key: string) => string) {
  return z.object({
    title: z.string().trim().min(1, t("goalTitleRequired")).max(200),
    description: z.string(),
    project_id: z.string(),
    priority: z.enum(["low", "medium", "high", "urgent"]),
    status: z.enum(["todo", "in_progress", "completed", "cancelled"]),
    due_date: z.string(),
    completion_note: z.string()
  });
}

type GoalValues = z.infer<ReturnType<typeof schema>>;

function GoalDialog({
  open,
  onOpenChange,
  goal,
  weekStart,
  projects,
  tasks
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal?: WeeklyGoal | null;
  weekStart: string;
  projects: Project[];
  tasks: Task[];
}) {
  const { t } = useTranslation(["planner", "common"]);
  const queryClient = useQueryClient();
  const [taskIds, setTaskIds] = useState<string[]>([]);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [pendingAttachmentIds, setPendingAttachmentIds] = useState<string[]>([]);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [carryOpen, setCarryOpen] = useState(false);
  const formSchema = useMemo(() => schema(t), [t]);
  const form = useForm<GoalValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      description: "",
      project_id: "",
      priority: "medium",
      status: "todo",
      due_date: addDays(new Date(`${weekStart}T12:00:00`), 6)
        .toISOString()
        .slice(0, 10),
      completion_note: ""
    }
  });
  const projectId = form.watch("project_id");
  const priority = form.watch("priority");
  const status = form.watch("status");
  const dueDate = form.watch("due_date");

  useEffect(() => {
    if (!open) return;
    form.reset(
      goal
        ? {
            title: goal.title,
            description: goal.description,
            project_id: goal.project_id ?? "",
            priority: goal.priority,
            status: goal.status,
            due_date: goal.due_date ?? "",
            completion_note: goal.completion_note
          }
        : {
            title: "",
            description: "",
            project_id: "",
            priority: "medium",
            status: "todo",
            due_date: toIsoDate(
              addDays(new Date(`${weekStart}T12:00:00`), 6)
            ),
            completion_note: ""
          }
    );
    setTaskIds(goal?.task_ids ?? []);
    setPendingFiles([]);
    setPendingAttachmentIds([]);
  }, [form, goal, open, weekStart]);

  const mutation = useMutation({
    mutationFn: async (values: GoalValues) => {
      const payload = {
        ...values,
        project_id: values.project_id || null,
        week_start: weekStart,
        due_date: values.due_date || null,
        task_ids: taskIds
      };
      const saved = goal
        ? await api.updateWeeklyGoal(goal.id, payload)
        : await api.createWeeklyGoal(payload);
      try {
        await uploadPendingAttachments(pendingFiles, {
          resourceType: "weekly_goal",
          resourceId: saved.id,
          projectId: saved.project_id,
          category: "research_materials",
          stage: "in_progress"
        });
        for (const attachmentId of pendingAttachmentIds) {
          await api.addAttachmentLink(
            attachmentId,
            "weekly_goal",
            saved.id
          );
        }
        return { saved, attachmentError: false };
      } catch {
        return { saved, attachmentError: true };
      }
    },
    onSuccess: async ({ attachmentError }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["planner"] }),
        queryClient.invalidateQueries({ queryKey: ["attachments"] })
      ]);
      toast.success(goal ? t("weekly.goalUpdated") : t("weekly.goalCreated"));
      if (attachmentError) toast.warning(t("attachments.uploadFailed"));
      onOpenChange(false);
    },
    onError: () => toast.error(t("weekly.goalSaveFailed"))
  });
  const archiveMutation = useMutation({
    mutationFn: () => api.archiveWeeklyGoal(goal!.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["planner"] });
      toast.success(t("weekly.goalArchived"));
      setArchiveOpen(false);
      onOpenChange(false);
    },
    onError: () => toast.error(t("weekly.goalSaveFailed"))
  });
  const carryMutation = useMutation({
    mutationFn: () => {
      const nextWeek = toIsoDate(
        addDays(new Date(`${weekStart}T12:00:00`), 7)
      );
      const nextDue = dueDate
        ? toIsoDate(addDays(new Date(`${dueDate}T12:00:00`), 7))
        : null;
      return api.updateWeeklyGoal(goal!.id, {
        week_start: nextWeek,
        due_date: nextDue
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["planner"] });
      toast.success(t("weekly.carriedNextWeek"));
      setCarryOpen(false);
      onOpenChange(false);
    },
    onError: () => toast.error(t("weekly.goalSaveFailed"))
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={goal ? t("weekly.editGoal") : t("weekly.newGoal")}
      className="sm:w-[min(94vw,760px)]"
      footerClassName="flex-wrap"
      footer={
        <>
          {goal ? (
            <>
              {goal.status !== "completed" ? (
                <Button
                  variant="secondary"
                  onClick={() => setCarryOpen(true)}
                  disabled={mutation.isPending}
                >
                  {t("weekly.carryNextWeek")}
                </Button>
              ) : null}
              <Button
                variant="secondary"
                onClick={() => setArchiveOpen(true)}
                disabled={mutation.isPending}
              >
                {t("weekly.archiveGoal")}
              </Button>
              <Button
                variant="ghost"
                className="text-danger"
                onClick={() => setDeleteOpen(true)}
                disabled={mutation.isPending}
              >
                {t("common:actions.delete")}
              </Button>
            </>
          ) : null}
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={mutation.isPending}
          >
            {t("common:actions.cancel")}
          </Button>
          <Button
            type="submit"
            form="weekly-goal-form"
            variant="primary"
            loading={mutation.isPending}
          >
            {t("common:actions.save")}
          </Button>
        </>
      }
    >
      <form
        id="weekly-goal-form"
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
      >
        <Field
          label={t("weekly.goalTitle")}
          htmlFor="weekly-goal-title"
          required
          error={form.formState.errors.title?.message}
          className="sm:col-span-2"
        >
          <Input
            id="weekly-goal-title"
            autoFocus
            placeholder={t("weekly.goalTitlePlaceholder")}
            {...form.register("title")}
          />
        </Field>
        <Field
          label={t("weekly.goalDescription")}
          htmlFor="weekly-goal-description"
          className="sm:col-span-2"
        >
          <Textarea
            id="weekly-goal-description"
            {...form.register("description")}
          />
        </Field>
        <Field label={t("weekly.goalProject")}>
          <AppCombobox
            value={projectId || "__none__"}
            onValueChange={(value) =>
              form.setValue("project_id", value === "__none__" ? "" : value)
            }
            options={[
              { value: "__none__", label: t("common:common.noProject") },
              ...projects.map((project) => ({
                value: project.id,
                label: project.name
              }))
            ]}
          />
        </Field>
        <Field label={t("weekly.goalPriority")}>
          <AppSelect
            value={priority}
            onValueChange={(value) =>
              form.setValue("priority", value as GoalValues["priority"])
            }
            options={(["low", "medium", "high", "urgent"] as const).map(
              (value) => ({
                value,
                label: t(`common:status.priority.${value}`)
              })
            )}
          />
        </Field>
        <Field label={t("weekly.goalStatus")}>
          <AppSelect
            value={status}
            onValueChange={(value) =>
              form.setValue("status", value as GoalValues["status"])
            }
            options={(["todo", "in_progress", "completed", "cancelled"] as const).map(
              (value) => ({
                value,
                label: t(`goalStatus.${value}`)
              })
            )}
          />
        </Field>
        <Field label={t("weekly.goalDue")}>
          <AppDatePicker
            value={dueDate}
            min={weekStart}
            onChange={(value) =>
              form.setValue("due_date", value, { shouldDirty: true })
            }
          />
        </Field>
        <Field
          label={t("weekly.completionNote")}
          htmlFor="weekly-goal-note"
          className="sm:col-span-2"
        >
          <Textarea
            id="weekly-goal-note"
            className="min-h-20"
            {...form.register("completion_note")}
          />
        </Field>
        <div className="sm:col-span-2">
          <h3 className="mb-1 text-sm font-semibold text-ink">
            {t("weekly.linkedTasks")}
          </h3>
          {tasks.length ? (
            <div className="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-line bg-sidebar/35 p-2">
              {tasks.map((task) => (
                <label
                  key={task.id}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13px] text-ink hover:bg-surface-hover"
                >
                  <AppCheckbox
                    checked={taskIds.includes(task.id)}
                    onCheckedChange={(checked) =>
                      setTaskIds((current) =>
                        checked
                          ? [...current, task.id]
                          : current.filter((id) => id !== task.id)
                      )
                    }
                    ariaLabel={task.title}
                  />
                  <span className="min-w-0 flex-1 break-words">{task.title}</span>
                  <span className="shrink-0 text-xs text-secondary">
                    {task.due_date ?? "—"}
                  </span>
                </label>
              ))}
            </div>
          ) : (
            <p className="text-[13px] leading-5 text-secondary">
              {t("weekly.noTasksToLink")}
            </p>
          )}
        </div>
        <div className="sm:col-span-2">
          <AttachmentComposer
            resourceType="weekly_goal"
            resourceId={goal?.id}
            projectId={projectId}
            pendingFiles={goal ? undefined : pendingFiles}
            onPendingFilesChange={goal ? undefined : setPendingFiles}
            pendingAttachmentIds={goal ? undefined : pendingAttachmentIds}
            onPendingAttachmentIdsChange={
              goal ? undefined : setPendingAttachmentIds
            }
          />
        </div>
      </form>
      <MoveRecordToTrashDialog
        resource="weekly-goals"
        target={goal && deleteOpen ? goal : null}
        onClose={() => setDeleteOpen(false)}
        onMoved={() => onOpenChange(false)}
      />
      <ConfirmDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title={t("weekly.archiveGoal")}
        description={t("weekly.archiveGoalDescription")}
        confirmLabel={t("weekly.archiveGoal")}
        destructive
        loading={archiveMutation.isPending}
        onConfirm={() => archiveMutation.mutate()}
      />
      <ConfirmDialog
        open={carryOpen}
        onOpenChange={setCarryOpen}
        title={t("weekly.carryNextWeek")}
        description={t("weekly.carryNextWeekDescription")}
        confirmLabel={t("weekly.carryNextWeek")}
        loading={carryMutation.isPending}
        onConfirm={() => carryMutation.mutate()}
      />
    </Dialog>
  );
}

export function WeeklyPlannerPage() {
  const { t, i18n } = useTranslation(["planner", "common"]);
  const metric = usePlannerMetricDetails();
  const [weekStart, setWeekStart] = useState(
    toIsoDate(startOfWeek(new Date(), { weekStartsOn: 1 }))
  );
  const [goalOpen, setGoalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<WeeklyGoal | null>(null);

  const weeklyQuery = useQuery({
    queryKey: ["planner", "weekly", weekStart],
    queryFn: () => api.weeklyPlanner(weekStart)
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

  const data = weeklyQuery.data;
  const projects = projectsQuery.data?.items ?? [];
  const allTasks = tasksQuery.data?.items ?? [];
  const weekDays = Array.from({ length: 7 }, (_, index) =>
    toIsoDate(addDays(new Date(`${weekStart}T12:00:00`), index))
  );
  const calendarDays = weekDays.map((day) => ({
    day,
    tasks: data?.tasks.filter((task) => task.start_date === day || task.due_date === day) ?? []
  }));
  const hasCalendarTasks = calendarDays.some(({ tasks }) => tasks.length > 0);
  const weekdayFormatter = new Intl.DateTimeFormat(i18n.resolvedLanguage, { weekday: "short" });
  const today = toIsoDate(new Date());
  const completedTasks =
    data?.tasks.filter((task) => task.status === "completed").length ?? 0;
  const completedGoals = data?.goals.filter((goal) => goal.status === "completed") ?? [];
  const taskRows = data?.tasks.map(taskMetricRow) ?? [];
  const weekProjects = new Map<string, string>();
  for (const row of [...(data?.tasks ?? []), ...(data?.logs ?? [])]) {
    if (row.project_id) weekProjects.set(row.project_id, row.project_name || row.project_id);
  }
  const taskMetrics = {
    goals: { title: t("overview.plannedGoals"), rows: data?.goals ?? [] },
    completed: { title: t("overview.completedGoals"), rows: completedGoals },
    tasks: { title: t("weekly.weeklyTasks"), rows: taskRows },
    completion: { title: t("weekly.weeklyCompletionRate"), rows: taskRows },
    projects: {
      title: t("overview.activeProjects"),
      rows: Array.from(weekProjects, ([id, title]) => ({ id, title }))
    }
  };
  const details = Object.entries(taskMetrics).find(([key]) => key === metric.selected)?.[1];

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("weekly.title")}
        actions={
          <>
            <WorkspaceTrashButton />
            <PlannerArchiveButton resource="weekly-goals" />
            <Button
              variant="primary"
              icon={<Plus className="h-4 w-4" aria-hidden="true" />}
              onClick={() => {
                setEditingGoal(null);
                setGoalOpen(true);
              }}
            >
              {t("weekly.newGoal")}
            </Button>
          </>
        }
      />
      <PlannerDateNavigator
        value={weekStart}
        onChange={setWeekStart}
        mode="week"
      />

      {weeklyQuery.isError ? (
        <ErrorState
          description={t("common:errors.loadPlanner")}
          onRetry={() => weeklyQuery.refetch()}
        />
      ) : weeklyQuery.isLoading || !data ? (
        <Skeleton className="h-72" />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <PlannerStat
              label={t("overview.plannedGoals")}
              value={data.goals.length}
              action={metric.open("goals")}
              icon={<Target className="h-4 w-4" aria-hidden="true" />}
            />
            <PlannerStat
              label={t("overview.completedGoals")}
              value={completedGoals.length}
              action={metric.open("completed")}
            />
            <PlannerStat
              label={t("weekly.weeklyTasks")}
              value={data.tasks.length}
              action={metric.open("tasks")}
            />
            <PlannerStat
              label={t("weekly.weeklyCompletionRate")}
              action={metric.open("completion")}
              value={
                data.tasks.length
                  ? `${Math.round((completedTasks / data.tasks.length) * 100)}%`
                  : "0%"
              }
            />
          </div>

          <section className="space-y-3">
            <h2 className="text-[15px] font-semibold text-ink">{t("weekly.goals")}</h2>
            {data.goals.length ? (
              <div className="grid gap-3 lg:grid-cols-2">
                {data.goals.map((goal) => (
                  <button
                    type="button"
                    key={goal.id}
                    className="rounded-card border border-line bg-surface p-4 text-left shadow-card transition hover:border-primary/25"
                    onClick={() => {
                      setEditingGoal(goal);
                      setGoalOpen(true);
                    }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-ink">
                          {goal.title}
                        </p>
                        <p className="mt-1 text-xs text-secondary">
                          {goal.project_name || t("common:common.noProject")}
                        </p>
                      </div>
                      <PriorityBadge priority={goal.priority} />
                    </div>
                    {goal.description ? (
                      <p className="mt-2 line-clamp-2 text-sm leading-5 text-secondary">
                        {goal.description}
                      </p>
                    ) : null}
                    <div className="mt-3">
                      <Progress value={goal.progress_percent} />
                    </div>
                    <p className="mt-2 text-xs text-secondary">
                      {t("weekly.progress", {
                        completed: goal.completed_task_count,
                        total: goal.task_count
                      })}
                    </p>
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState
                compact
                icon={<Target className="h-5 w-5" aria-hidden="true" />}
                title={t("weekly.noGoals")}
              />
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-semibold text-ink">
              {t("weekly.calendar")}
            </h2>
            <Card className="overflow-hidden">
              <div
                className={hasCalendarTasks ? "overflow-x-auto" : undefined}
                role={hasCalendarTasks ? "region" : undefined}
                aria-label={hasCalendarTasks ? t("weekly.calendar") : undefined}
                tabIndex={hasCalendarTasks ? 0 : undefined}
              >
                <div className={cn("grid grid-cols-7 divide-x divide-line", hasCalendarTasks && "min-w-[910px]")}>
                  {calendarDays.map(({ day, tasks: dayTasks }) => {
                    const date = new Date(`${day}T12:00:00`);
                    return (
                      <div key={day} className={cn("min-w-0 px-1 py-2 sm:px-3", hasCalendarTasks && "px-3")}>
                        <div
                          className={cn(
                            "flex items-center gap-1.5",
                            hasCalendarTasks
                              ? "justify-between"
                              : "flex-col justify-center sm:flex-row sm:justify-between"
                          )}
                        >
                          <span className="text-sm font-semibold text-ink">{weekdayFormatter.format(date)}</span>
                          <time
                            dateTime={day}
                            aria-current={day === today ? "date" : undefined}
                            className={cn(
                              "flex size-7 items-center justify-center rounded-full text-sm font-medium tabular-nums",
                              day === today ? "bg-primary text-on-primary" : "text-secondary"
                            )}
                          >
                            {date.getDate()}
                          </time>
                        </div>
                        {dayTasks.length ? (
                          <div className="mt-1.5 space-y-1">
                            {dayTasks.map((task) => (
                              <div key={task.id} className="flex flex-wrap items-center gap-x-1.5 gap-y-1 rounded-md border border-line bg-sidebar/45 px-2 py-1.5">
                                <p className={cn(
                                  "min-w-0 flex-1 basis-10 break-words text-sm font-medium text-ink",
                                  task.status === "completed" && "text-secondary line-through"
                                )}>
                                  {task.title}
                                </p>
                                <TaskStatusBadge status={task.status} className="h-5 shrink-0 whitespace-nowrap px-1.5 text-xs" />
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
              {!hasCalendarTasks ? (
                <p className="border-t border-line px-3 py-4 text-center text-sm text-secondary">
                  {t("weekly.noCalendarTasks")}
                </p>
              ) : null}
            </Card>
          </section>

          {data.logs.length ? (
            <section className="space-y-3">
              <h2 className="text-base font-semibold text-ink">
                {t("weekly.logs")}
              </h2>
              <div className="grid gap-3 lg:grid-cols-2">
                {data.logs.map((log) => (
                  <Card key={log.id} className="p-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <WorkTypeBadge workType={log.work_type} className="h-7 text-sm" />
                      <time dateTime={log.log_date} className="text-sm text-secondary">
                        {formatLocalDate(
                          log.log_date,
                          i18n.resolvedLanguage,
                          "short"
                        )}
                      </time>
                    </div>
                    <h3 className="mt-2 break-words text-base font-semibold leading-6 text-ink">
                      {log.title}
                    </h3>
                  </Card>
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}

      {data && details && <MetricDetailsDialog details={details} onClose={metric.close} />}
      <GoalDialog
        open={goalOpen}
        onOpenChange={(open) => {
          setGoalOpen(open);
          if (!open) setEditingGoal(null);
        }}
        goal={editingGoal}
        weekStart={weekStart}
        projects={projects}
        tasks={allTasks}
      />
    </div>
  );
}
