import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Database,
  FlaskConical,
  FolderKanban,
  FolderPlus,
  ListTodo
} from "lucide-react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { AppToast as toast } from "@/components/ui/toast";
import { PriorityBadge, ProjectStatusBadge } from "@/components/feature/status";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AppCheckbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/feedback";
import { MetricCard, type MetricAction } from "@/components/ui/metric-card";
import { MetricDetailsDialog } from "@/components/ui/metric-details-dialog";
import { api } from "@/lib/api";
import type { Dashboard, Project, Task } from "@/lib/types";
import { cn, formatLocalDate, relativeTime } from "@/lib/utils";

export function WelcomeBanner({ language, date }: { language: string; date: string }) {
  const { t } = useTranslation("dashboard");
  const formatted = new Intl.DateTimeFormat(language, {
    month: "long",
    day: "numeric",
    weekday: "short"
  }).format(new Date(date + "T12:00:00"));

  return (
    <section className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-card border border-line bg-surface px-4 py-3 shadow-card">
      <h1 className="text-[22px] font-semibold tracking-[-0.03em] text-ink">
        {t("welcome.title")}
      </h1>
      <time dateTime={date} className="text-xs text-muted">{formatted}</time>
    </section>
  );
}

export function QuickActions() {
  const { t } = useTranslation(["dashboard", "common"]);
  const navigate = useNavigate();
  const actions = [
    {
      label: t("dashboard:quick.newProject"),
      icon: FolderPlus,
      href: "/projects?new=1",
      tone: "text-primary bg-primary-soft"
    },
    {
      label: t("dashboard:quick.newTask"),
      icon: ListTodo,
      href: "/tasks?new=1",
      tone: "text-secondary bg-subtle"
    },
    {
      label: t("dashboard:quick.calendar"),
      icon: CalendarDays,
      href: "/calendar",
      tone: "text-secondary bg-subtle"
    },
    {
      label: t("dashboard:quick.projects"),
      icon: FolderKanban,
      href: "/projects",
      tone: "text-secondary bg-subtle"
    },
    {
      label: t("dashboard:quick.taskBoard"),
      icon: ListTodo,
      href: "/tasks",
      tone: "text-secondary bg-subtle"
    }
  ];

  return (
    <Card data-dashboard-shortcuts className="grid grid-cols-2 gap-px overflow-hidden bg-line p-px sm:grid-cols-3 xl:grid-cols-5">
      {actions.map((action, index) => {
        const Icon = action.icon;
        return (
          <button
            key={action.label}
            type="button"
            onClick={() => navigate(action.href)}
            className={cn(
              "group flex h-[42px] items-center gap-2.5 bg-surface px-3 text-left text-[12px] font-medium text-ink transition-colors duration-150 hover:bg-surface-hover focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring",
              index === actions.length - 1 && "col-span-2 xl:col-span-1"
            )}
          >
            <span
              className={cn(
                "flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors group-hover:text-primary",
                action.tone
              )}
            >
              <Icon className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            </span>
            <span className="truncate">{action.label}</span>
          </button>
        );
      })}
    </Card>
  );
}

interface StatDefinition {
  label: string;
  value: number | undefined;
  detail?: string;
  icon: typeof FolderKanban;
  tone: string;
  action: MetricAction;
}

export function StatsCards({ dashboard }: { dashboard?: Dashboard }) {
  const { t, i18n } = useTranslation("dashboard");
  const [record, setRecord] = useState<"literature" | "experiments" | null>(null);
  const summary = dashboard?.summary;
  const cards: StatDefinition[] = [
    {
      label: t("stats.activeProjects"),
      value: summary?.active_projects,
      action: { href: "/projects?status=active" },
      icon: FolderKanban,
      tone: "bg-primary-soft text-primary"
    },
    {
      label: t("stats.pendingTasks"),
      value: summary?.pending_tasks,
      action: { href: "/tasks?status=pending&view=list" },
      detail: t("stats.pendingTasksHint", { count: summary?.due_today_count ?? 0 }),
      icon: ListTodo,
      tone: "bg-mint-soft text-mint-strong"
    },
    {
      label: t("stats.literature"),
      value: summary?.literature_count,
      action: { onClick: () => setRecord("literature"), dialog: true },
      detail: t("stats.literatureHint", { count: summary?.recent_literature_count ?? 0 }),
      icon: BookOpen,
      tone: "bg-purple-soft text-purple-strong"
    },
    {
      label: t("stats.experiments"),
      value: summary?.experiment_count,
      action: { onClick: () => setRecord("experiments"), dialog: true },
      detail: t("stats.experimentsHint", {
        count: summary?.running_experiment_count ?? 0
      }),
      icon: FlaskConical,
      tone: "bg-cream-soft text-cream-strong"
    }
  ];

  return (
    <section data-dashboard-stats className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <MetricCard key={card.label} label={card.label} action={card.action} className="min-h-[94px] p-3.5">
            <div className="relative z-10 flex items-start justify-between gap-2">
              <div>
                <p className="text-[13px] font-medium leading-5 text-secondary">{card.label}</p>
                {card.value === undefined ? (
                  <Skeleton className="mt-2 h-8 w-12" />
                ) : (
                  <p className="mt-1.5 text-[30px] font-semibold leading-none tracking-[-0.04em] text-ink tabular-nums">
                    {new Intl.NumberFormat(i18n.resolvedLanguage).format(card.value)}
                  </p>
                )}
              </div>
              <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg sm:h-9 sm:w-9", card.tone)}>
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
            </div>
            {card.detail && <p className="mt-2 pr-5 text-xs text-secondary">{card.detail}</p>}
          </MetricCard>
        );
      })}
      {record && (
        <MetricDetailsDialog
          details={{
            title: t(`records.${record}`),
            empty: t(`records.${record}Empty`),
            rows: record === "literature"
              ? dashboard?.recent_literature.map((item) => ({
                  id: item.id,
                  title: item.title,
                  detail: [item.journal, item.year].filter(Boolean).join(" · ")
                }))
              : dashboard?.recent_experiments.map((item) => ({
                  id: item.id,
                  title: item.name,
                  detail: item.project_name
                }))
          }}
          onClose={() => setRecord(null)}
        />
      )}
    </section>
  );
}

function PreviewPager({ page, total, label, busy, onPage }: {
  page: number;
  total: number;
  label: string;
  busy?: boolean;
  onPage: (page: number) => void;
}) {
  const { t } = useTranslation("common");
  if (total < 2) return null;
  return (
    <nav className="relative z-10 flex shrink-0 items-center gap-0.5 text-[13px] tabular-nums text-secondary" aria-label={label}>
      <Button variant="icon" className="size-8" disabled={page === 0 || busy}
        aria-label={t("actions.previous")} onClick={() => onPage(page - 1)}>
        <ChevronLeft className="size-4" aria-hidden="true" />
      </Button>
      <span aria-live="polite">{page + 1} / {total}</span>
      <Button variant="icon" className="size-8" disabled={page + 1 >= total || busy}
        aria-label={t("actions.next")} onClick={() => onPage(page + 1)}>
        <ChevronRight className="size-4" aria-hidden="true" />
      </Button>
    </nav>
  );
}

function ProjectPendingTasks({ project }: { project: Project }) {
  const { t } = useTranslation("dashboard");
  const [page, setPage] = useState(0);
  const hasUnfinishedTasks = project.task_count > project.completed_task_count;
  const tasks = useQuery({
    queryKey: ["tasks", "dashboard-project-preview", project.id, page],
    queryFn: ({ signal }) => api.listTasks({
      project_id: project.id, scope: "active", status: "pending",
      limit: 1, offset: page
    }, signal),
    enabled: hasUnfinishedTasks,
    placeholderData: keepPreviousData
  });
  const totalPages = Math.max(1, tasks.data?.total ?? 0);
  useEffect(() => {
    if (tasks.data && !tasks.isPlaceholderData && page >= totalPages) setPage(totalPages - 1);
  }, [page, tasks.data, tasks.isPlaceholderData, totalPages]);
  const task = tasks.data?.items[0];
  if (!hasUnfinishedTasks || !task) return null;

  return (
    <div className="flex min-h-9 items-center gap-1.5 rounded-lg bg-surface px-2.5 text-sm">
      <ListTodo className="size-4 shrink-0 text-primary" aria-hidden="true" />
      <span className="shrink-0 text-secondary">{t("projects.pendingTask")}</span>
      <span className="min-w-0 flex-1 truncate font-medium text-ink" title={task.title}>
        {task.title}
      </span>
      <PreviewPager page={page} total={totalPages} busy={tasks.isFetching}
        label={t("projects.taskPages", { project: project.name })} onPage={setPage} />
    </div>
  );
}

export function ProjectProgressCard({ projects, loading }: { projects: Project[]; loading: boolean }) {
  const { t } = useTranslation(["dashboard", "common"]);
  const [page, setPage] = useState(0);
  const currentPage = Math.min(page, Math.max(0, projects.length - 1));
  const project = projects[currentPage];
  return (
    <Card data-project-progress className="flex min-w-0 flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-ink">{t("dashboard:projects.title")}</h2>
        <div className="flex items-center gap-1">
          <PreviewPager page={currentPage} total={projects.length} label={t("dashboard:projects.projectPages")} onPage={setPage} />
          <Button asChild variant="ghost" className="h-8 gap-1 px-2 text-primary">
            <Link to="/projects">
              {t("common:actions.viewAll")}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
      {loading ? (
        <Skeleton className="min-h-24 flex-1" />
      ) : project ? (
        <article key={project.id}
          className="relative flex min-w-0 flex-col gap-2.5 rounded-xl border border-line bg-sidebar/45 p-3 transition hover:border-primary/35 hover:bg-surface-hover focus-within:ring-2 focus-within:ring-primary">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: project.color }} aria-hidden="true" />
            <Link to={`/projects/${project.id}`} aria-label={t("dashboard:projects.openProject", { name: project.name })}
              className="min-w-0 flex-1 break-words text-[15px] font-semibold leading-5 text-ink outline-none after:absolute after:inset-0 after:rounded-xl">
              {project.name}
            </Link>
            <ProjectStatusBadge project={project} />
          </div>
          {project.description.trim() && (
            <p className="truncate text-sm leading-5 text-secondary" title={project.description}>{project.description}</p>
          )}
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-line pt-3 text-[13px] text-secondary sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)]">
            <div>
              <dt>{t("dashboard:projects.completedTasks")}</dt>
              <dd className="mt-1 text-base font-semibold tabular-nums text-ink">
                {project.completed_task_count} / {project.task_count}
              </dd>
            </div>
            <div>
              <dt>{t("dashboard:projects.progress")}</dt>
              <dd className="mt-1 flex flex-col items-start gap-1.5 font-semibold text-ink">
                <span className="text-base tabular-nums">{project.progress}%</span>
                {project.progress > 0 && (
                  <progress max={100} value={project.progress} aria-label={t("dashboard:projects.progress")}
                    className="h-1.5 w-full overflow-hidden rounded-full bg-line [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-primary" />
                )}
              </dd>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <dt>{t(project.deadline ? "dashboard:projects.deadline" : "dashboard:projects.updated")}</dt>
              <dd className="mt-1 text-sm font-medium leading-6 text-ink">
                {project.deadline ? formatLocalDate(project.deadline, undefined, "current-year") : relativeTime(project.updated_at)}
              </dd>
            </div>
          </dl>
          <ProjectPendingTasks project={project} />
        </article>
      ) : (
        <div className="flex flex-1 flex-wrap items-center gap-x-3 gap-y-2">
          <p className="text-sm text-muted">{t("dashboard:projects.emptyTitle")}</p>
          <Button asChild size="sm" variant="secondary">
            <Link to="/projects?new=1">{t("dashboard:quick.newProject")}</Link>
          </Button>
        </div>
      )}
    </Card>
  );
}

function TodayTaskRow({
  task,
  date,
  onMoveFocus
}: {
  task: Task;
  date: string;
  onMoveFocus: (completed: boolean) => void;
}) {
  const { t } = useTranslation(["dashboard", "common"]);
  const queryClient = useQueryClient();
  const row = useRef<HTMLLIElement>(null);
  const mutation = useMutation({
    mutationFn: ({ checked }: { checked: boolean; hadFocus: boolean }) =>
      api.updateTask(task.id, { status: checked ? "completed" : "todo" }),
    onSuccess: async (_, { checked, hadFocus }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["planner"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["tasks"] }),
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
        queryClient.invalidateQueries({ queryKey: ["research-heatmap"] }),
        queryClient.invalidateQueries({ queryKey: ["operation-logs", "dashboard"] })
      ]);
      if (hadFocus) {
        requestAnimationFrame(() => {
          if (document.activeElement === document.body) onMoveFocus(checked);
        });
      }
      toast.success(t("dashboard:toast.taskUpdated"));
    },
    onError: (_, { hadFocus }) => {
      if (hadFocus) {
        requestAnimationFrame(() => {
          if (document.activeElement === document.body) {
            row.current?.querySelector("input")?.focus({ preventScroll: true });
          }
        });
      }
      toast.error(t("dashboard:toast.taskUpdateFailed"));
    }
  });

  const completed = task.status === "completed";
  const details = [
    task.project_name,
    task.start_time?.slice(0, 5),
    task.due_date === date ? t("dashboard:todayTasks.dueToday") : null
  ].filter(Boolean).join(" · ");

  return (
    <li ref={row} className="flex items-center gap-3 py-2.5">
      <AppCheckbox
        checked={completed}
        onCheckedChange={(checked) =>
          mutation.mutate({ checked, hadFocus: Boolean(row.current?.contains(document.activeElement)) })
        }
        label={
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <span className={cn("min-w-0 break-words", completed && "text-muted line-through")}>{task.title}</span>
            <PriorityBadge priority={task.priority} className="h-5 shrink-0 px-1.5 text-xs" />
          </span>
        }
        description={details || undefined}
        disabled={mutation.isPending}
        size="sm"
        className="min-h-8 min-w-0 flex-1"
      />
    </li>
  );
}

export function TodayTasksCard({
  date,
  tasks,
  failed,
  onRetry
}: {
  date: string;
  tasks?: Task[];
  failed: boolean;
  onRetry: () => void;
}) {
  const { t } = useTranslation(["dashboard", "common", "planner"]);
  const dailyLink = useRef<HTMLAnchorElement>(null);
  const completedSummary = useRef<HTMLElement>(null);
  const pending = tasks?.filter((task) => task.status === "todo" || task.status === "in_progress") ?? [];
  const completed = tasks?.filter((task) => task.status === "completed") ?? [];
  const moveFocus = (checked: boolean) => {
    (checked ? completedSummary.current ?? dailyLink.current : dailyLink.current)?.focus({ preventScroll: true });
  };

  return (
    <Card data-dashboard-today className="min-w-0 space-y-2 p-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex items-center gap-2">
          <h2 className="text-[15px] font-semibold text-ink">{t("dashboard:todayTasks.title")}</h2>
          {tasks && (
            <span className="rounded-md bg-mint-soft px-2 py-0.5 text-xs font-medium text-mint-strong tabular-nums">
              {t("dashboard:todayTasks.pendingCount", { count: pending.length })}
            </span>
          )}
        </div>
        <Link
          ref={dailyLink}
          to="/planner/daily"
          className="inline-flex min-h-8 items-center gap-1 rounded-control text-[13px] font-medium text-primary hover:text-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          {t("planner:overview.openDaily")}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
      {failed ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="alert" className="text-xs text-danger">{t("dashboard:todayTasks.loadFailed")}</p>
          <Button size="sm" variant="secondary" onClick={onRetry}>{t("common:actions.retry")}</Button>
        </div>
      ) : !tasks ? (
        <div className="space-y-2" aria-busy="true">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      ) : (
        <div className="space-y-2">
          {pending.length ? (
            <ul className="divide-y divide-line">
              {pending.slice(0, 5).map((task) => (
                <TodayTaskRow key={task.id} task={task} date={date} onMoveFocus={moveFocus} />
              ))}
            </ul>
          ) : completed.length === 0 ? (
            <p className="py-1 text-sm text-muted">{t("dashboard:todayTasks.empty")}</p>
          ) : null}
          {completed.length > 0 && (
            <details className="group">
              <summary
                ref={completedSummary}
                className="flex min-h-8 cursor-pointer list-none items-center gap-2 rounded-control text-xs font-medium text-secondary hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring [&::-webkit-details-marker]:hidden"
              >
                <ChevronDown className="h-4 w-4 -rotate-90 transition-transform group-open:rotate-0 motion-reduce:transition-none" aria-hidden="true" />
                {t("dashboard:todayTasks.completed")}
                <span className="text-muted tabular-nums">{completed.length}</span>
              </summary>
              <ul className="max-h-72 divide-y divide-line overflow-y-auto">
                {completed.map((task) => (
                  <TodayTaskRow key={task.id} task={task} date={date} onMoveFocus={moveFocus} />
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </Card>
  );
}

export function DashboardError({ retry }: { retry: () => void }) {
  const { t } = useTranslation("common");
  return (
    <Card className="flex min-h-[360px] flex-col items-center justify-center p-8 text-center">
      <Database className="h-10 w-10 text-primary" aria-hidden="true" />
      <h2 className="mt-4 text-base font-semibold text-ink">{t("errors.loadDashboard")}</h2>
      <Button className="mt-4" variant="primary" onClick={retry}>
        {t("actions.retry")}
      </Button>
    </Card>
  );
}
