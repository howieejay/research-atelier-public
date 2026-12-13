import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  CalendarDays,
  Database,
  FileText,
  FlaskConical,
  FolderKanban,
  ListTodo,
  NotebookPen,
  Pencil,
  Plus,
  RotateCcw,
  Target
} from "lucide-react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AppToast as toast } from "@/components/ui/toast";
import { MoveRecordToTrashDialog } from "@/components/feature/record-trash";
import { ArchivedBadge, PriorityBadge, ProjectStatusBadge } from "@/components/feature/status";
import { Button } from "@/components/ui/button";
import { AppCheckbox } from "@/components/ui/checkbox";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { ProjectModal } from "@/features/projects/project-modal";
import { ProjectArchiveRestoreDialog } from "@/features/projects/project-archive-restore";
import { AttachmentComposer } from "@/features/attachments/attachment-composer";
import { TaskModal } from "@/features/tasks/task-modal";
import {
  TaskActionMenu,
  TaskDeleteDialog,
  type TaskMenuActions
} from "@/features/tasks/task-actions";
import {
  useArchiveTask,
  useRestoreArchivedTask,
  useTrashTask
} from "@/features/tasks/task-action-hooks";
import { api } from "@/lib/api";
import type { Task } from "@/lib/types";
import { cn, formatLocalDate, relativeTime } from "@/lib/utils";

type Tab =
  | "overview"
  | "tasks"
  | "planner"
  | "venues"
  | "literature"
  | "datasets"
  | "experiments"
  | "notes"
  | "files";

const tabs: Array<{ id: Tab; labelKey: string; icon: typeof FolderKanban }> = [
  { id: "overview", labelKey: "detail.tabs.overview", icon: FolderKanban },
  { id: "tasks", labelKey: "detail.tabs.tasks", icon: ListTodo },
  { id: "planner", labelKey: "detail.tabs.planner", icon: Target },
  { id: "venues", labelKey: "detail.tabs.venues", icon: Target },
  { id: "literature", labelKey: "detail.tabs.literature", icon: BookOpen },
  { id: "datasets", labelKey: "detail.tabs.datasets", icon: Database },
  { id: "experiments", labelKey: "detail.tabs.experiments", icon: FlaskConical },
  { id: "notes", labelKey: "detail.tabs.notes", icon: NotebookPen },
  { id: "files", labelKey: "detail.tabs.files", icon: FileText }
];

function ProjectTaskRow({
  task,
  actions
}: {
  task: Task;
  actions: TaskMenuActions;
}) {
  const { t } = useTranslation(["projects", "common"]);
  return (
    <div className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
      <AppCheckbox
        checked={task.status === "completed"}
        onCheckedChange={() => actions.onToggleComplete(task)}
        ariaLabel={
          task.status === "completed"
            ? t("projects:detail.reopenTask", { title: task.title })
            : t("projects:detail.completeTask", { title: task.title })
        }
        className="shrink-0"
      />
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "truncate text-sm font-medium",
            task.status === "completed" ? "text-muted line-through" : "text-ink"
          )}
        >
          {task.title}
        </p>
        <p className="mt-1 text-[13px] text-muted">
          {task.due_date
            ? t("projects:detail.due", {
                date: formatLocalDate(task.due_date, undefined, "short")
              })
            : t("common:time.noDueDate")}
        </p>
      </div>
      {task.archived_at && <ArchivedBadge />}
      <PriorityBadge priority={task.priority} />
      <TaskActionMenu task={task} {...actions} />
    </div>
  );
}

export function ProjectDetailPage() {
  const { t } = useTranslation(["projects", "common", "venues"]);
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("overview");
  const [editOpen, setEditOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [taskArchiveTarget, setTaskArchiveTarget] = useState<Task | null>(null);
  const [taskDeleteTarget, setTaskDeleteTarget] = useState<Task | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [restoreArchiveOpen, setRestoreArchiveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const projectQuery = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => api.getProject(projectId!),
    enabled: Boolean(projectId)
  });
  const tasksQuery = useQuery({
    queryKey: ["tasks", "project-detail", projectId],
    queryFn: () => api.listTasks({ project_id: projectId, scope: "board", limit: 200 }),
    enabled: Boolean(projectId)
  });
  const venuesQuery = useQuery({
    queryKey: ["project-venues", projectId],
    queryFn: () => api.projectVenues(projectId!),
    enabled: Boolean(projectId)
  });
  const goalsQuery = useQuery({
    queryKey: ["weekly-goals", "project-detail", projectId],
    queryFn: () => api.listWeeklyGoals({ project_id: projectId }),
    enabled: Boolean(projectId)
  });
  const workLogsQuery = useQuery({
    queryKey: ["work-logs", "project-detail", projectId],
    queryFn: () =>
      api.listWorkLogs({ project_id: projectId, limit: 5 }),
    enabled: Boolean(projectId)
  });
  const reportsQuery = useQuery({
    queryKey: ["work-reports", "project-detail", projectId],
    queryFn: () =>
      api.listWorkReports({ project_id: projectId, limit: 5 }),
    enabled: Boolean(projectId)
  });

  useEffect(() => {
    if (projectQuery.data && searchParams.get("edit") === "1") {
      setEditOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("edit");
      setSearchParams(next, { replace: true });
    }
  }, [projectQuery.data, searchParams, setSearchParams]);

  const archiveMutation = useMutation({
    mutationFn: () => api.archiveProject(projectId!),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["operation-logs"] })
      ]);
      toast.success(t("projects:toast.archived"));
      navigate("/projects");
    },
    onError: () => {
      toast.error(t("projects:toast.archiveFailed"));
    }
  });
  const completeTaskMutation = useMutation({
    mutationFn: (task: Task) =>
      api.updateTask(task.id, {
        status: task.status === "completed" ? "todo" : "completed"
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["tasks"] }),
        queryClient.invalidateQueries({ queryKey: ["project"] }),
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["operation-logs"] })
      ]);
    },
    onError: () => toast.error(t("tasks:toast.moveFailed"))
  });
  const taskArchiveMutation = useArchiveTask(() => setTaskArchiveTarget(null));
  const taskRestoreMutation = useRestoreArchivedTask();
  const taskDeleteMutation = useTrashTask(() => setTaskDeleteTarget(null));

  if (projectQuery.isError) {
    return (
      <div className="space-y-5">
        <ErrorState
          title={t("common:states.notFound")}
          description={
            t("common:errors.loadProjects")
          }
          onRetry={() => projectQuery.refetch()}
        />
      </div>
    );
  }

  if (projectQuery.isLoading || !projectQuery.data) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  const project = projectQuery.data;
  const projectTasks = tasksQuery.data?.items ?? [];
  const taskActions: TaskMenuActions = {
    scope: "active",
    onEdit: (task) => {
      setEditingTask(task);
      setTaskOpen(true);
    },
    onToggleComplete: (task) => completeTaskMutation.mutate(task),
    onArchive: setTaskArchiveTarget,
    onDelete: setTaskDeleteTarget,
    onRestoreArchive: (task) => taskRestoreMutation.mutate(task.id)
  };
  const openCreateTask = () => {
    setEditingTask(null);
    setTaskOpen(true);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={project.category || undefined}
        title={project.name}
        description={project.description || t("projects:detail.overviewFallback")}
        actions={
          <>
            <Button
              variant="secondary"
              icon={<Plus className="h-4 w-4" aria-hidden="true" />}
              onClick={openCreateTask}
            >
          {t("projects:detail.newTask")}
            </Button>
            <Button
              variant="secondary"
              icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
              onClick={() => setEditOpen(true)}
            >
              {t("common:actions.edit")}
            </Button>
            {project.status !== "archived" ? (
              <Button
                variant="secondary"
                onClick={() => setArchiveOpen(true)}
                aria-label={t("projects:detail.archiveLabel")}
              >
                {t("common:actions.archive")}
              </Button>
            ) : (
              <Button
                variant="secondary"
                icon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setRestoreArchiveOpen(true)}
              >
                {t("projects:restore.action")}
              </Button>
            )}
            <Button
              variant="destructive"
              onClick={() => setDeleteOpen(true)}
              aria-label={t("projects:detail.deleteLabel")}
            >
              {t("common:actions.delete")}
            </Button>
          </>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex gap-1 overflow-x-auto border-b border-line px-2 pt-2">
          {tabs.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  "relative flex h-10 shrink-0 items-center gap-1.5 rounded-t-lg px-3 text-sm font-medium text-secondary transition hover:bg-surface-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  tab === item.id && "bg-sidebar text-primary"
                )}
                aria-current={tab === item.id ? "page" : undefined}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {t(`projects:${item.labelKey}`)}
                {tab === item.id ? (
                  <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-primary" />
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="p-5">
          {tab === "overview" ? (
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
              <section className="flex min-w-0 flex-col gap-4 rounded-xl border border-line bg-sidebar/45 p-4">
                <div>
                  <h2 className="text-base font-semibold text-ink">
                    {t("projects:detail.overview")}
                  </h2>
                  <p className="mt-1.5 break-words text-sm leading-6 text-secondary">
                    {project.description || t("projects:detail.overviewFallback")}
                  </p>
                </div>
                <dl className="mt-auto grid min-w-0 gap-2.5 sm:grid-cols-3">
                  <div className="min-w-0 rounded-lg border border-line bg-surface px-3 py-2.5">
                    <dt className="text-[15px] font-medium text-secondary">{t("projects:detail.progress")}</dt>
                    <dd className="mt-1 space-y-1.5">
                      <span className="block text-xl font-semibold tabular-nums text-ink">{project.progress}%</span>
                      <progress max={100} value={project.progress} aria-label={t("projects:detail.progress")}
                        className="block h-1.5 w-full overflow-hidden rounded-full bg-line [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-primary" />
                    </dd>
                  </div>
                  <div className="min-w-0 rounded-lg border border-line bg-surface px-3 py-2.5">
                    <dt className="text-[15px] font-medium text-secondary">{t("projects:detail.tasks")}</dt>
                    <dd className="mt-1 text-xl font-semibold tabular-nums text-ink">
                      {project.completed_task_count}/{project.task_count}
                    </dd>
                  </div>
                  <div className="min-w-0 rounded-lg border border-line bg-surface px-3 py-2.5">
                    <dt className="text-[15px] font-medium text-secondary">{t("projects:detail.deadline")}</dt>
                    <dd className="mt-1 text-xl font-semibold leading-snug text-ink">
                      {project.deadline
                        ? <time dateTime={project.deadline}>{formatLocalDate(project.deadline, undefined, "current-year")}</time>
                        : t("common:time.notSet")}
                    </dd>
                  </div>
                </dl>
              </section>
              <section className="min-w-0 rounded-xl border border-line bg-sidebar/45 p-4">
                <h2 className="text-base font-semibold text-ink">
                  {t("projects:detail.projectDetails")}
                </h2>
                <dl className="mt-3 space-y-2.5 text-sm">
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted">{t("projects:detail.status")}</dt>
                    <dd>
                      <ProjectStatusBadge project={project} />
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted">{t("projects:detail.startDate")}</dt>
                    <dd className="text-ink">
                      {project.start_date
                        ? formatLocalDate(project.start_date, undefined, "current-year")
                        : t("common:time.notSet")}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted">{t("projects:detail.lastUpdated")}</dt>
                    <dd className="text-ink">{relativeTime(project.updated_at)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted">{t("projects:detail.created")}</dt>
                    <dd className="text-ink">{relativeTime(project.created_at)}</dd>
                  </div>
                </dl>
              </section>
            </div>
          ) : tab === "tasks" ? (
            <div>
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-ink">
                    {t("projects:detail.projectTasks")}
                  </h2>
                  <p className="mt-0.5 text-sm text-muted">
                    {t("projects:detail.activeTaskCount", { count: projectTasks.length })}
                  </p>
                </div>
              </div>
              {tasksQuery.isLoading ? (
                <Skeleton className="h-48" />
              ) : projectTasks.length ? (
                <div className="overflow-hidden rounded-xl border border-line">
                  {projectTasks.map((task) => (
                    <ProjectTaskRow key={task.id} task={task} actions={taskActions} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  compact
                  icon={<ListTodo className="h-5 w-5" aria-hidden="true" />}
                  title={t("projects:detail.noTasks")}
                />
              )}
            </div>
          ) : tab === "planner" ? (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-line bg-sidebar/55 p-3">
                  <p className="text-[13px] uppercase tracking-[0.08em] text-muted">
                    {t("planner:analytics.project")}
                  </p>
                  <p className="mt-2 text-xl font-semibold text-ink">
                    {goalsQuery.data?.length ?? 0}
                  </p>
                </div>
                <div className="rounded-xl border border-line bg-sidebar/55 p-3">
                  <p className="text-[13px] uppercase tracking-[0.08em] text-muted">
                    {t("planner:weekly.goals")}
                  </p>
                  <p className="mt-2 text-xl font-semibold text-ink">
                    {goalsQuery.data?.filter((goal) => goal.status === "completed").length ?? 0}
                    /{goalsQuery.data?.length ?? 0}
                  </p>
                </div>
                <div className="rounded-xl border border-line bg-sidebar/55 p-3">
                  <p className="text-[13px] uppercase tracking-[0.08em] text-muted">
                    {t("planner:overview.weekLogs")}
                  </p>
                  <p className="mt-2 text-xl font-semibold text-ink">
                    {workLogsQuery.data?.total ?? 0}
                  </p>
                </div>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <section>
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-ink">
                      {t("planner:weekly.goals")}
                    </h2>
                    <Button variant="ghost" className="h-8 px-2 text-primary hover:text-primary" onClick={() => navigate("/planner/weekly")}>
                      {t("planner:overview.openWeekly")}
                    </Button>
                  </div>
                  {goalsQuery.data?.length ? (
                    <div className="space-y-2">
                      {goalsQuery.data.slice(0, 5).map((goal) => (
                        <div key={goal.id} className="rounded-lg border border-line p-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
                              {goal.title}
                            </p>
                            <PriorityBadge priority={goal.priority} />
                          </div>
                          <div className="mt-2">
                            <Progress value={goal.progress_percent} />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted">
                      {t("planner:weekly.noGoals")}
                    </p>
                  )}
                </section>
                <section>
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-ink">
                      {t("planner:overview.recentLogs")}
                    </h2>
                    <Button variant="ghost" className="h-8 px-2 text-primary hover:text-primary" onClick={() => navigate("/planner/logs")}>
                      {t("planner:overview.openLogs")}
                    </Button>
                  </div>
                  {workLogsQuery.data?.items.length ? (
                    <div className="space-y-2">
                      {workLogsQuery.data.items.map((log) => (
                        <div key={log.id} className="rounded-lg border border-line p-3">
                          <p className="truncate text-sm font-medium text-ink">
                            {log.title}
                          </p>
                          <p className="mt-1 text-[13px] text-muted">
                            {log.log_date} · {log.work_type}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted">
                      {t("planner:overview.emptyLogs")}
                    </p>
                  )}
                </section>
              </div>
              <section>
                <h2 className="text-sm font-semibold text-ink">
                  {t("planner:overview.recentReports")}
                </h2>
                {reportsQuery.data?.items.length ? (
                  <div className="mt-2 overflow-hidden rounded-xl border border-line">
                    {reportsQuery.data.items.map((report) => (
                      <button
                        key={report.id}
                        type="button"
                        className="flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-b-0"
                        onClick={() => navigate("/planner/reports")}
                      >
                        <FileText className="h-4 w-4 text-muted" aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate text-sm text-ink">
                          {report.title}
                        </span>
                        <span className="text-[13px] text-muted">
                          {t(`planner:reports.status.${report.status}`)}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-muted">
                    {t("planner:overview.emptyReports")}
                  </p>
                )}
              </section>
            </div>
          ) : tab === "venues" ? (
            <div>
              <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-ink">
                    {t("venues:project.title")}
                  </h2>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  className="shrink-0 self-start text-sm sm:self-center"
                  icon={<Target className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => navigate("/venues")}
                >
                  {t("venues:project.openVenues")}
                </Button>
              </div>
              {venuesQuery.isLoading ? (
                <Skeleton className="h-40" />
              ) : venuesQuery.data?.items.length ? (
                <div className="overflow-hidden rounded-xl border border-line">
                  {venuesQuery.data.items.map((item) => (
                    <div
                      key={`${item.entity_type}:${item.entity_id}`}
                      className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2.5 gap-y-1 border-b border-line px-3 py-2.5 last:border-b-0 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:items-center"
                    >
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-soft text-primary">
                        <Target className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 self-center">
                        <p className="break-words text-base font-semibold leading-6 text-ink">
                          {item.title}
                        </p>
                        {item.subtitle && item.subtitle !== item.title ? (
                          <p className="break-words text-sm leading-5 text-secondary">{item.subtitle}</p>
                        ) : null}
                      </div>
                      <span className="col-start-2 row-start-2 text-sm leading-5 text-secondary sm:col-start-auto sm:row-start-auto">
                        {item.deadline
                          ? formatLocalDate(item.deadline, undefined, "short")
                          : t("venues:deadline.unconfirmed")}
                      </span>
                      {item.source_url ? (
                        <a
                          href={item.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="col-start-3 row-start-1 inline-flex h-8 w-8 items-center justify-center rounded-md text-secondary transition hover:bg-surface-hover hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring sm:col-start-auto sm:row-start-auto"
                          aria-label={t("venues:actions.openSource")}
                        >
                          <CalendarDays
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        </a>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  compact
                  icon={<Target className="h-5 w-5" aria-hidden="true" />}
                  title={t("venues:project.emptyTitle")}
                  description={t("venues:project.emptyDescription")}
                />
              )}
            </div>
          ) : tab === "files" ? (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-ink">
                  {t("planner:attachments.title")}
                </h2>
              </div>
              <AttachmentComposer
                resourceType="project"
                resourceId={project.id}
                projectId={project.id}
              />
            </div>
          ) : (
            <EmptyState
              icon={<CalendarDays className="h-5 w-5" aria-hidden="true" />}
              title={t(`projects:detail.${tab}Later`)}
              description={t(`projects:detail.${tab}LaterHint`)}
            />
          )}
        </div>
      </Card>

      <ProjectModal open={editOpen} onOpenChange={setEditOpen} project={project} />
      <TaskModal
        open={taskOpen}
        onOpenChange={(open) => {
          setTaskOpen(open);
          if (!open) setEditingTask(null);
        }}
        task={editingTask}
        projects={[project]}
        defaultProjectId={project.id}
      />
      <ConfirmDialog
        open={Boolean(taskArchiveTarget)}
        onOpenChange={(open) => !open && setTaskArchiveTarget(null)}
        title={t("tasks:archive.title")}
        description={t("tasks:archive.description", {
          title: taskArchiveTarget?.title ?? t("tasks:page.taskColumn")
        })}
        confirmLabel={t("tasks:archive.confirm")}
        destructive
        loading={taskArchiveMutation.isPending}
        onConfirm={() =>
          taskArchiveTarget && taskArchiveMutation.mutate(taskArchiveTarget.id)
        }
      />
      <TaskDeleteDialog
        task={taskDeleteTarget}
        open={Boolean(taskDeleteTarget)}
        onOpenChange={(open) => !open && setTaskDeleteTarget(null)}
        loading={taskDeleteMutation.isPending}
        onConfirm={() =>
          taskDeleteTarget && taskDeleteMutation.mutate(taskDeleteTarget.id)
        }
      />
      <MoveRecordToTrashDialog
        resource="projects"
        target={deleteOpen ? { id: project.id, title: project.name } : null}
        onClose={() => setDeleteOpen(false)}
        onMoved={() => navigate("/projects")}
      />
      {restoreArchiveOpen ? (
        <ProjectArchiveRestoreDialog
          project={project}
          onClose={() => setRestoreArchiveOpen(false)}
        />
      ) : null}
      <ConfirmDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title={t("projects:archive.title")}
        description={t("projects:archive.description", { name: project.name })}
        confirmLabel={t("projects:archive.confirm")}
        destructive
        loading={archiveMutation.isPending}
        onConfirm={() => archiveMutation.mutate()}
      />
    </div>
  );
}

