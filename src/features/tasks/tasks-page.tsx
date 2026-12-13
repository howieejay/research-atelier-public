import { WorkspaceTrashButton } from "@/components/feature/record-trash";
import { calendarTaskQuery, groupCalendarTasks } from "@/features/calendar/calendar-tasks";
import { useLocalDay } from "@/lib/use-local-day";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths
} from "date-fns";
import {
  CalendarDays,
  Check,
  Columns3,
  LayoutList,
  Plus,
  Trash2
} from "lucide-react";
import {
  useDeferredValue,
  useEffect,
  useMemo,
  useState
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { AppToast as toast } from "@/components/ui/toast";
import { ArchivedBadge, PriorityBadge, TaskStatusBadge } from "@/components/feature/status";
import { Button } from "@/components/ui/button";
import { AppSegmentedControl } from "@/components/ui/button-group";
import { DateNavigation } from "@/components/ui/date-navigation";
import { Card } from "@/components/ui/card";
import { AppCheckbox } from "@/components/ui/checkbox";
import { AppCombobox } from "@/components/ui/combobox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { AppSearchInput } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { AppSelect } from "@/components/ui/select";
import { formatMinutes } from "@/features/planner/planner-shared";
import { TaskOrderHandle } from "@/features/tasks/task-order";
import { useTaskOrder } from "@/features/tasks/use-task-order";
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
import type { Task, TaskPriority, TaskStatus, TaskStatusFilter } from "@/lib/types";
import { cn, formatLocalDate, toIsoDate } from "@/lib/utils";
import { useUiStore } from "@/stores/ui-store";

const columns: Array<{ status: TaskStatus; labelKey: string; dot: string }> = [
  { status: "todo", labelKey: "columns.todo", dot: "bg-muted" },
  { status: "in_progress", labelKey: "columns.in_progress", dot: "bg-primary" },
  { status: "completed", labelKey: "columns.completed", dot: "bg-mint" },
  { status: "cancelled", labelKey: "columns.cancelled", dot: "bg-danger" }
];

function TaskSchedule({ task }: { task: Task }) {
  const start = task.start_date;
  const due = task.due_date;
  const sameDay = !start || !due || start === due;
  return (
    <span className="inline-flex flex-wrap items-baseline gap-1 tabular-nums">
      {start && <time dateTime={start}>{formatLocalDate(start, undefined, "short")}</time>}
      {!start && due && <time dateTime={due}>{formatLocalDate(due, undefined, "short")}</time>}
      {task.start_time}
      {(!sameDay || (task.start_time && task.end_time)) && "–"}
      {!sameDay && <time dateTime={due}>{formatLocalDate(due, undefined, "short")}</time>}
      {task.end_time}
    </span>
  );
}

function TaskCompletion({ task, className }: { task: Task; className?: string }) {
  const { t, i18n } = useTranslation(["tasks", "planner"]);
  if (task.status !== "completed") return null;

  const locale = i18n.resolvedLanguage;
  const completed = task.completed_at ? new Date(task.completed_at) : null;
  const completedLabel = completed
    ? `${formatLocalDate(completed, locale, "current-year")} ${new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(completed)}`
    : null;
  return (
    <div className={cn("flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm leading-5 text-secondary", className)}>
      {completedLabel && <time dateTime={task.completed_at ?? undefined}>{t("planner:daily.completedAt", { time: completedLabel })}</time>}
      <span>{t("tasks:page.totalDuration", { duration: formatMinutes(task.actual_minutes, t("planner:common.notRecorded")) })}</span>
    </div>
  );
}

function TaskCard({
  task,
  actions,
  orderHandle
}: {
  task: Task;
  actions: TaskMenuActions;
  orderHandle: React.ReactNode;
}) {
  const { t } = useTranslation(["tasks", "common"]);
  const description = task.description?.trim();
  return (
    <Card
      draggable={!task.archived_at}
      className={cn(
        "group grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1 p-3 transition hover:border-primary/25 hover:shadow-card-hover",
        !task.archived_at && "cursor-grab active:cursor-grabbing"
      )}
    >
      <AppCheckbox
        checked={task.status === "completed"}
        onCheckedChange={() => actions.onToggleComplete(task)}
        size="sm"
        className="mt-2 shrink-0"
        ariaLabel={
          task.status === "completed"
            ? t("tasks:page.reopenTask", { title: task.title })
            : t("tasks:page.completeTask", { title: task.title })
        }
      />
      <button
        type="button"
        onClick={() => actions.onEdit(task)}
        className="min-w-0 pt-1 text-left"
      >
        <p
          className={cn(
            "break-words text-base font-semibold leading-6 text-ink",
            task.status === "completed" && "text-secondary line-through decoration-muted/60"
          )}
        >
          {task.title}
        </p>
        {description && description !== task.title.trim() ? (
          <p className="mt-0.5 line-clamp-2 break-words text-sm leading-5 text-secondary">
            {description}
          </p>
        ) : null}
      </button>
      <div className="opacity-60 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
        <TaskActionMenu task={task} {...actions} />
      </div>
      <div className="col-start-2 flex min-h-8 min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-sm leading-5 text-secondary">
        <PriorityBadge priority={task.priority} className="h-6 text-[13px]" />
        {task.archived_at && <ArchivedBadge className="h-6" />}
        {task.project_name && (
          <span className="inline-flex min-w-0 items-center gap-1 rounded-md bg-subtle px-2 py-1">
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: task.project_color ?? "rgb(var(--primary))" }}
              aria-hidden="true"
            />
            <span className="min-w-0 break-words">{task.project_name}</span>
          </span>
        )}
        <TaskSchedule task={task} />
      </div>
      {orderHandle}
      <TaskCompletion task={task} className="col-span-2 col-start-2" />
    </Card>
  );
}

function KanbanView({
  tasks,
  actions
}: {
  tasks: Task[];
  actions: TaskMenuActions;
}) {
  const { t } = useTranslation("tasks");
  const ordering = useTaskOrder();

  return (
    <div className="grid min-w-0 items-start gap-3 lg:grid-cols-2 xl:grid-cols-4">
      {columns.map((column) => {
        const columnTasks = tasks.filter((task) => task.status === column.status);
        const reorderable = columnTasks.filter((task) => !task.archived_at);
        return (
          <section
            key={column.status}
            className="min-w-0 rounded-card border border-line bg-sidebar/45 p-2.5"
            onDragOver={(event) => {
              if (ordering.canDrop(event)) {
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
              }
            }}
            onDrop={(event) => ordering.drop(event, {
              target_id: reorderable.at(-1)?.id ?? null,
              placement: "after",
              status: column.status
            })}
            aria-label={t(column.labelKey)}
          >
            <div className="mb-2 flex items-center gap-2 px-1">
              <span className={cn("h-2 w-2 rounded-full", column.dot)} aria-hidden="true" />
              <h2 className="text-base font-semibold text-ink">
                {t(column.labelKey)}
              </h2>
              <span className="ml-auto rounded-md bg-surface px-1.5 py-0.5 text-[13px] leading-5 tabular-nums text-secondary">
                {columnTasks.length}
              </span>
            </div>
            <div className="space-y-2.5">
              {columnTasks.map((task) => (
                <div
                  key={task.id}
                  {...(!task.archived_at && ordering.row(task.id, column.status))}
                >
                  <TaskCard
                    task={task}
                    actions={actions}
                    orderHandle={!task.archived_at && <TaskOrderHandle task={task} tasks={reorderable} ordering={ordering} />}
                  />
                </div>
              ))}
              {columnTasks.length === 0 ? (
                <div className="flex min-h-12 items-center justify-center rounded-xl border border-dashed border-line px-3 text-center text-sm text-secondary">
                  {t("page.emptyColumn")}
                </div>
              ) : null}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function TaskListView({
  tasks,
  actions
}: {
  tasks: Task[];
  actions: TaskMenuActions;
}) {
  const { t } = useTranslation(["tasks", "common"]);
  const ordering = useTaskOrder();
  const reorderable = tasks.filter((task) => !task.archived_at);
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line bg-sidebar/60 text-[15px] text-ink">
              <th scope="col" className="px-4 py-3 font-semibold">{t("tasks:page.taskColumn")}</th>
              <th scope="col" className="px-4 py-3 font-semibold">{t("tasks:page.projectColumn")}</th>
              <th scope="col" className="px-4 py-3 font-semibold">{t("tasks:page.scheduleColumn")}</th>
              <th scope="col" className="px-4 py-3 font-semibold">{t("tasks:page.statusColumn")}</th>
              <th scope="col" className="px-4 py-3 font-semibold">{t("tasks:page.priorityColumn")}</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">{t("tasks:page.actionsColumn")}</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => (
              <tr
                key={task.id}
                className="border-b border-line last:border-b-0 hover:bg-surface-hover"
                {...(actions.scope === "active" && !task.archived_at ? ordering.row(task.id) : {})}
              >
                <td className="max-w-[340px] px-4 py-3">
                  {actions.scope === "active" ? (
                    <button
                      type="button"
                      onClick={() => actions.onEdit(task)}
                      className="break-words text-left text-base font-semibold text-ink"
                    >
                      {task.title}
                    </button>
                  ) : (
                    <span className="block break-words text-base font-semibold text-ink">{task.title}</span>
                  )}
                  {!!task.tags.length && <p className="mt-0.5 break-words text-[13px] text-secondary">{task.tags.join(" · ")}</p>}
                  <TaskCompletion task={task} className="mt-1" />
                </td>
                <td className="px-4 py-3 text-secondary">
                  {task.project_name ?? t("common:common.noProject")}
                </td>
                <td className="px-4 py-3 text-secondary"><TaskSchedule task={task} /></td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <TaskStatusBadge status={task.status} className="h-7 text-[13px]" />
                    {task.archived_at && <ArchivedBadge />}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <PriorityBadge priority={task.priority} className="h-7 text-[13px]" />
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex justify-end gap-1">
                    {actions.scope === "active" && !task.archived_at && <TaskOrderHandle task={task} tasks={reorderable} ordering={ordering} />}
                    <TaskActionMenu task={task} {...actions} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function CalendarView({
  tasks,
  month,
  setMonth,
  onCreate
}: {
  tasks: Task[];
  month: Date;
  setMonth: (date: Date) => void;
  onCreate: (date: string) => void;
}) {
  const { t, i18n } = useTranslation(["tasks", "common"]);
  const locale = i18n.resolvedLanguage ?? "zh-CN";
  const weekdayLabels = eachDayOfInterval({
    start: new Date(2024, 0, 1),
    end: new Date(2024, 0, 7)
  }).map((day) => new Intl.DateTimeFormat(locale, { weekday: "short" }).format(day));
  const gridStart = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
  const gridEnd = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });
  const tasksByDate = useMemo(() => groupCalendarTasks(tasks), [tasks]);

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 className="text-base font-semibold text-ink">
          {new Intl.DateTimeFormat(locale, {
            year: "numeric",
            month: "long"
          }).format(month)}
        </h2>
        <DateNavigation
          previousLabel={t("tasks:calendar.previousMonth")}
          nextLabel={t("tasks:calendar.nextMonth")}
          resetLabel={t(isSameMonth(month, new Date()) ? "common:actions.today" : "common:actions.backToToday")}
          onPrevious={() => setMonth(subMonths(month, 1))}
          onNext={() => setMonth(addMonths(month, 1))}
          onReset={() => setMonth(new Date())}
        />
      </div>
      <div role="region" aria-label={t("tasks:page.calendar")} tabIndex={0} className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
        <div className="min-w-[700px]">
          <div className="grid grid-cols-7 border-b border-line bg-sidebar/60">
            {weekdayLabels.map((day) => (
              <div
                key={day}
                className="px-1 py-2 text-center text-sm font-medium text-secondary sm:px-2"
              >
                {day}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((day) => {
              const dateKey = toIsoDate(day);
              const dayTasks = tasksByDate.get(dateKey) ?? [];
              const isToday = isSameDay(day, new Date());
              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => onCreate(dateKey)}
                  className={cn(
                    "group flex min-h-[110px] min-w-0 flex-col items-start border-b border-r border-line px-2 py-2 text-left transition hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
                    !dayTasks.length && "justify-center",
                    !isSameMonth(day, month) && "bg-sidebar/35 text-muted"
                  )}
                  aria-label={t("tasks:page.createForDate", {
                    date: new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(day)
                  })}
                >
                  <span
                    className={cn(
                      "inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-base font-medium tabular-nums",
                      isToday ? "bg-primary text-on-primary" : "text-secondary",
                      isSameMonth(day, month) && !isToday && "group-hover:bg-subtle"
                    )}
                  >
                    {format(day, "d")}
                  </span>
                  <div className="mt-1.5 w-full space-y-1">
                    {dayTasks.slice(0, 3).map((task) => (
                      <div
                        key={task.id}
                        className={cn(
                          "rounded-md border-l-2 bg-primary-soft/70 px-1.5 py-1 text-sm leading-[18px] text-ink",
                          task.status === "completed" && "bg-sidebar text-secondary line-through decoration-muted/65"
                        )}
                        title={task.title}
                        style={{
                          borderLeftColor: task.project_color ?? "rgb(var(--primary))"
                        }}
                      >
                        <span className="line-clamp-2 break-words">{task.title}</span>
                      </div>
                    ))}
                    {dayTasks.length > 3 ? (
                      <p className="px-1 text-[13px] text-secondary">
                        {t("tasks:calendar.more", { count: dayTasks.length - 3 })}
                      </p>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Card>
  );
}

export function TasksPage() {
  const { t } = useTranslation(["tasks", "common"]);
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const preferredView = useUiStore((state) => state.taskView);
  const setPreferredView = useUiStore((state) => state.setTaskView);
  const view = searchParams.get("view") === "list" ? "list" : preferredView;
  const setView = (value: typeof preferredView) => {
    setPreferredView(value);
    if (searchParams.has("view")) {
      const next = new URLSearchParams(searchParams);
      next.delete("view");
      setSearchParams(next, { replace: true });
    }
  };
  const [scope, setScope] = useState<TaskMenuActions["scope"]>("active");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const statusParam = searchParams.get("status");
  const status: TaskStatusFilter = statusParam === "pending"
    ? "pending"
    : columns.find((column) => column.status === statusParam)?.status ?? "all";
  const setStatus = (value: TaskStatusFilter) => {
    const next = new URLSearchParams(searchParams);
    if (value === "all") next.delete("status");
    else next.set("status", value);
    if (next.toString() !== searchParams.toString()) setSearchParams(next, { replace: true });
  };
  const [priority, setPriority] = useState<TaskPriority | "all">("all");
  const [projectFilter, setProjectFilter] = useState("");
  const [month, setMonth] = useState(new Date());
  const defaultProject = searchParams.get("project") ?? "";
  const today = useLocalDay();
  const dueParam = searchParams.get("due");
  const defaultDueDate =
    dueParam === "today" ? today : dueParam ?? "";
  const [modalOpen, setModalOpen] = useState(searchParams.get("new") === "1");
  const [editing, setEditing] = useState<Task | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Task | null>(null);
  const [archiveBatch, setArchiveBatch] = useState<Awaited<ReturnType<typeof api.archivedTaskSnapshot>> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);
  const [calendarDueDate, setCalendarDueDate] = useState(defaultDueDate);

  useEffect(() => {
    if (searchParams.get("new") === "1") setModalOpen(true);
  }, [searchParams]);

  const calendarMode = scope === "active" && view === "calendar";
  const calendarQuery = useQuery({
    ...calendarTaskQuery(toIsoDate(startOfWeek(startOfMonth(month), { weekStartsOn: 1 })), toIsoDate(endOfWeek(endOfMonth(month), { weekStartsOn: 1 }))),
    enabled: calendarMode
  });
  const tasksQuery = useQuery({
    enabled: !calendarMode,
    queryKey: [
      "tasks",
      deferredSearch,
      status,
      priority,
      projectFilter,
      scope, view, today
    ],
    refetchInterval: scope === "active" ? 15_000 : false,
    queryFn: () =>
      api.listTasks({
        q: deferredSearch,
        status,
        priority,
        project_id: projectFilter,
        scope: scope === "active" ? "board" : scope,
        limit: 500
      })
  });
  const projectsQuery = useQuery({
    queryKey: ["projects", "task-options"],
    queryFn: () =>
      api.listProjects({
        status: "all",
        limit: 200,
        sort: "name",
        order: "asc"
      })
  });

  const archivedSnapshot = useQuery({
    queryKey: ["record-trash", "archived-tasks"],
    queryFn: api.archivedTaskSnapshot,
    enabled: scope === "archived"
  });
  const deleteArchived = useMutation({
    mutationFn: api.trashArchivedTasks,
    onSuccess: async ({ moved_count }) => {
      setArchiveBatch(null);
      await queryClient.invalidateQueries();
      toast.success(t("tasks:archiveList.movedCount", { count: moved_count }));
    },
    onError: () => toast.error(t("common:recordTrash.failed"))
  });

  const completeMutation = useMutation({
    mutationFn: (task: Task) =>
      api.updateTask(task.id, {
        status: task.status === "completed" ? "todo" : "completed"
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["tasks"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
        queryClient.invalidateQueries({ queryKey: ["project"] }),
        queryClient.invalidateQueries({ queryKey: ["search"] }),
        queryClient.invalidateQueries({ queryKey: ["operation-logs"] })
      ]);
    },
    onError: () => toast.error(t("tasks:toast.moveFailed"))
  });
  const archiveMutation = useArchiveTask(() => setArchiveTarget(null));
  const trashMutation = useTrashTask(() => setDeleteTarget(null));
  const restoreArchivedMutation = useRestoreArchivedTask();

  const closeModal = (open: boolean) => {
    setModalOpen(open);
    if (!open) {
      setEditing(null);
      setCalendarDueDate(defaultDueDate);
      if (searchParams.has("new")) {
        const next = new URLSearchParams(searchParams);
        next.delete("new");
        next.delete("due");
        next.delete("project");
        setSearchParams(next, { replace: true });
      }
    }
  };

  const openCreate = (dueDate = defaultDueDate) => {
    setEditing(null);
    setCalendarDueDate(dueDate);
    setModalOpen(true);
  };

  const tasks = calendarMode ? (calendarQuery.data ?? []).filter((task) =>
    (status === "all" || (status === "pending" ? ["todo", "in_progress"].includes(task.status) : task.status === status)) &&
    (priority === "all" || priority === task.priority) && (!projectFilter || projectFilter === task.project_id) &&
    (task.title + " " + task.description).toLowerCase().includes(deferredSearch.trim().toLowerCase())
  ) : tasksQuery.data?.items ?? [];
  const currentQuery = calendarMode ? calendarQuery : tasksQuery;
  const projects = projectsQuery.data?.items ?? [];
  const hasFilters = Boolean(
    search || status !== "all" || priority !== "all" || projectFilter
  );
  const actions: TaskMenuActions = {
    scope,
    onEdit: (task) => {
      setEditing(task);
      setModalOpen(true);
    },
    onToggleComplete: (task) => completeMutation.mutate(task),
    onArchive: setArchiveTarget,
    onDelete: setDeleteTarget,
    onRestoreArchive: (task) => restoreArchivedMutation.mutate(task.id)
  };
  const emptyTitle = hasFilters
    ? t("tasks:page.noMatchTitle")
    : scope === "archived"
      ? t("tasks:archiveList.emptyTitle")
      : t("tasks:page.emptyTitle");
  const emptyDescription = hasFilters
    ? t("tasks:page.noMatchDescription")
    : scope === "archived"
      ? t("tasks:archiveList.emptyDescription")
      : t("tasks:page.emptyDescription");

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("tasks:page.title")}
        actions={
          <>
            <AppSegmentedControl
              value={scope}
              onValueChange={(value) => {
                setScope(value);
                setStatus("all");
                setPriority("all");
                setProjectFilter("");
              }}
              options={[
                { value: "active", label: t("tasks:scope.active") },
                { value: "archived", label: t("tasks:scope.archived") }
              ]}
            />
            <WorkspaceTrashButton />
            {scope === "active" ? (
              <Button
                variant="primary"
                icon={<Plus className="h-4 w-4" aria-hidden="true" />}
                onClick={() => openCreate()}
              >
                {t("tasks:page.newTask")}
              </Button>
            ) : (
              <Button variant="destructive"
                icon={<Trash2 className="size-4" aria-hidden="true" />}
                disabled={archivedSnapshot.isFetching || !archivedSnapshot.data?.total}
                onClick={() => archivedSnapshot.data && setArchiveBatch(archivedSnapshot.data)}
              >
                {t("tasks:archiveList.deleteAll")}
              </Button>
            )}
          </>
        }
      />

      <Card className="flex flex-col gap-3 p-3 xl:flex-row xl:items-center">
        <div className="min-w-0 flex-1">
          <AppSearchInput
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onClear={() => setSearch("")}
            placeholder={t("tasks:page.searchPlaceholder")}
            aria-label={t("tasks:page.searchLabel")}
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:ml-auto xl:flex">
          <AppCombobox
            value={projectFilter || "__all__"}
            onValueChange={(value) =>
              setProjectFilter(value === "__all__" ? "" : value)
            }
            placeholder={t("tasks:page.allProjects")}
            className="min-w-0 w-full xl:w-40"
            aria-label={t("tasks:page.filterProject")}
            options={[
              { value: "__all__", label: t("tasks:page.allProjects") },
              ...projects.map((project) => ({
                value: project.id,
                label: project.name
              }))
            ]}
          />
          <AppSelect
            value={status}
            placeholderValue="all"
            onValueChange={(value) => setStatus(value as TaskStatusFilter)}
            className="min-w-0 w-full xl:w-32"
            aria-label={t("tasks:page.filterStatus")}
            options={[
              { value: "all", label: t("tasks:page.allStatus") },
              { value: "pending", label: t("tasks:page.pendingStatus") },
              { value: "todo", label: t("common:status.task.todo") },
              { value: "in_progress", label: t("common:status.task.in_progress") },
              { value: "completed", label: t("common:status.task.completed") },
              { value: "cancelled", label: t("common:status.task.cancelled") }
            ]}
          />
          <AppSelect
            value={priority}
            placeholderValue="all"
            onValueChange={(value) => setPriority(value as TaskPriority | "all")}
            className="min-w-0 w-full xl:w-28"
            aria-label={t("tasks:page.filterPriority")}
            options={[
              { value: "all", label: t("tasks:page.priority") },
              { value: "urgent", label: t("common:status.priority.urgent") },
              { value: "high", label: t("common:status.priority.high") },
              { value: "medium", label: t("common:status.priority.medium") },
              { value: "low", label: t("common:status.priority.low") }
            ]}
          />
          {scope === "active" ? (
            <AppSegmentedControl
              value={view}
              onValueChange={setView}
              compact
              className="col-span-2 sm:col-span-1"
              options={[
                {
                  value: "kanban",
                  label: t("tasks:page.board"),
                  ariaLabel: t("tasks:page.switchBoard"),
                  icon: Columns3
                },
                {
                  value: "list",
                  label: t("tasks:page.list"),
                  ariaLabel: t("tasks:page.switchList"),
                  icon: LayoutList
                },
                {
                  value: "calendar",
                  label: t("tasks:page.calendar"),
                  ariaLabel: t("tasks:page.switchCalendar"),
                  icon: CalendarDays
                }
              ]}
            />
          ) : null}
        </div>
      </Card>

      {currentQuery.isError ? (
        <ErrorState
          description={
            t("common:errors.loadTasks")
          }
          onRetry={() => currentQuery.refetch()}
        />
      ) : currentQuery.isLoading ? (
        <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-[370px]" />
          ))}
        </div>
      ) : tasks.length || calendarMode ? (
        scope !== "active" ? (
          <TaskListView tasks={tasks} actions={actions} />
        ) : view === "kanban" ? (
          <KanbanView tasks={tasks} actions={actions} />
        ) : view === "list" ? (
          <TaskListView tasks={tasks} actions={actions} />
        ) : (
          <CalendarView
            tasks={tasks}
            month={month}
            setMonth={setMonth}
            onCreate={(date) => openCreate(date)}
          />
        )
      ) : (
        <Card className="p-6">
          <EmptyState
            compact
            icon={<Check className="h-5 w-5" aria-hidden="true" />}
            title={emptyTitle}
            description={emptyDescription}
          />
        </Card>
      )}

      <TaskModal
        open={modalOpen}
        onOpenChange={closeModal}
        task={editing}
        projects={projects}
        defaultProjectId={defaultProject}
        defaultDueDate={calendarDueDate}
      />
      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => !open && setArchiveTarget(null)}
        title={t("tasks:archive.title")}
        description={t("tasks:archive.description", {
          title: archiveTarget?.title ?? t("tasks:page.taskColumn")
        })}
        confirmLabel={t("tasks:archive.confirm")}
        destructive
        loading={archiveMutation.isPending}
        onConfirm={() => archiveTarget && archiveMutation.mutate(archiveTarget.id)}
      />
      <ConfirmDialog
        open={Boolean(archiveBatch)}
        onOpenChange={(open) => !open && !deleteArchived.isPending && setArchiveBatch(null)}
        title={t("tasks:archiveList.deleteAllTitle")}
        description={t("tasks:archiveList.deleteAllDescription", { count: archiveBatch?.total })}
        confirmLabel={t("tasks:archiveList.moveToTrash")}
        destructive
        loading={deleteArchived.isPending}
        onConfirm={() => archiveBatch && deleteArchived.mutate(archiveBatch.snapshot_at)}
      />
      <TaskDeleteDialog
        task={deleteTarget}
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        loading={trashMutation.isPending}
        onConfirm={() => deleteTarget && trashMutation.mutate(deleteTarget.id)}
      />
    </div>
  );
}

