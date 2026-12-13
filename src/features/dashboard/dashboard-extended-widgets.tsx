import { lazy, Suspense, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Database,
  FlaskConical,
  FolderKanban,
  ListTodo,
  NotebookPen
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PriorityBadge } from "@/components/feature/status";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import type {
  ActivityPoint,
  OperationLog,
  RecentDataset,
  RecentExperiment,
  RecentLiterature,
  Task
} from "@/lib/types";
import { formatLocalDate, relativeTime } from "@/lib/utils";

const ActivityChart = lazy(() => import("@/components/charts/activity-chart"));

const actionKeys: Record<string, string> = {
  "project.create": "activity.events.projectCreated",
  "project.update": "activity.events.projectUpdated",
  "project.archive": "activity.events.projectArchived",
  "task.create": "activity.events.taskCreated",
  "task.update": "activity.events.taskUpdated",
  "task.archive": "activity.events.taskArchived",
  "task.restore_archive": "activity.events.taskRestored",
  "task.trash": "activity.events.taskTrashed",
  "task.restore": "activity.events.taskRestored",
  "task.purge": "activity.events.taskPurged",
  "literature.create": "activity.events.literatureAdded",
  "dataset.create": "activity.events.datasetAdded",
  "experiment.create": "activity.events.experimentStarted",
  "note.update": "activity.events.noteUpdated"
};

const entityIcons: Record<string, LucideIcon> = {
  project: FolderKanban,
  task: ListTodo,
  literature: BookOpen,
  dataset: Database,
  experiment: FlaskConical,
  note: NotebookPen
};

const entityHrefs: Record<string, string> = {
  project: "/projects",
  task: "/tasks",
  literature: "/literature",
  dataset: "/data-library",
  experiment: "/ai-lab",
  note: "/notes"
};

function activityDetail(log: OperationLog) {
  const separator = log.summary.indexOf(": ");
  return separator >= 0 ? log.summary.slice(separator + 2) : log.summary;
}

export function ResearchActivityCard({
  activity,
  hasActivity,
  logs,
  loading,
  error = false
}: {
  activity: ActivityPoint[];
  hasActivity: boolean;
  logs: OperationLog[];
  loading: boolean;
  error?: boolean;
}) {
  const { t } = useTranslation("dashboard");
  const navigate = useNavigate();
  const visibleLogs = logs.slice(0, 2);

  return (
    <Card
      className="flex h-full min-w-0 flex-col gap-3 p-4"
      data-dashboard-activity
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2">
        <h2 className="text-base font-semibold text-ink">{t("activity.title")}</h2>
        <Button
          variant="ghost"
          className="h-8 gap-1 px-2 text-primary hover:text-primary"
          onClick={() => navigate("/settings/logs")}
        >
          {t("activity.viewHistory")}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
        <p className="col-span-2 break-words text-[13px] leading-5 text-secondary">{t("activity.subtitle")}</p>
      </div>

      {loading ? (
        <Skeleton className="min-h-36 flex-1" />
      ) : hasActivity ? (
        <Suspense fallback={<Skeleton className="min-h-36 flex-1" />}>
          <ActivityChart activity={activity} />
        </Suspense>
      ) : (
        <div className="flex min-h-[72px] flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-line bg-sidebar/35 px-4 py-3 text-center">
          <Activity className="h-5 w-5 text-muted" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-ink">
            {t("activity.emptyTitle")}
          </p>
        </div>
      )}

      <div className="border-t border-line pt-2">
        <h3 className="mb-1 text-sm font-semibold text-ink">
          {t("activity.timeline")}
        </h3>
        {error ? (
          <p className="py-3 text-[13px] text-danger">{t("activity.timelineUnavailable")}</p>
        ) : visibleLogs.length ? (
          <div className="divide-y divide-line/75">
            {visibleLogs.map((log) => {
              const Icon = entityIcons[log.entity_type] ?? Activity;
              const href =
                log.entity_type === "project" && log.entity_id
                  ? `/projects/${log.entity_id}`
                  : entityHrefs[log.entity_type] ?? "/settings/logs";
              return (
                <button
                  key={log.id}
                  type="button"
                  onClick={() => navigate(href)}
                  className="flex w-full items-start gap-2.5 py-1.5 text-left transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-subtle text-secondary">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-medium text-ink">
                      {t(actionKeys[log.action] ?? "activity.events.generic", {
                        entity: t(`activity.entities.${log.entity_type}`)
                      })}
                    </span>
                    <span className="line-clamp-2 break-words text-[13px] leading-5 text-secondary">
                      {activityDetail(log)}
                    </span>
                  </span>
                  <time dateTime={log.created_at} className="mt-0.5 shrink-0 whitespace-nowrap text-xs text-muted">
                    {relativeTime(log.created_at)}
                  </time>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="py-3 text-[13px] text-secondary">{t("activity.timelineEmpty")}</p>
        )}
      </div>
    </Card>
  );
}

export function ResearchRecordsCard({
  literature,
  datasets,
  experiments
}: {
  literature: RecentLiterature[];
  datasets: RecentDataset[];
  experiments: RecentExperiment[];
}) {
  const { t, i18n } = useTranslation("dashboard");
  const locale = i18n.resolvedLanguage;
  const total = literature.length + datasets.length + experiments.length;

  return (
    <Card className="space-y-4 p-4">
      <h2 className="text-base font-semibold text-ink">{t("records.title")}</h2>
      {total ? (
        <div className="grid gap-4 lg:grid-cols-3 lg:divide-x lg:divide-line">
          <RecordColumn
            icon={BookOpen}
            title={t("records.literature")}
            empty={t("records.literatureEmpty")}
          >
            {literature.slice(0, 3).map((item) => (
              <RecordRow
                key={item.id}
                title={item.title}
                detail={[item.journal, item.year].filter(Boolean).join(" · ") || t("records.noMetadata")}
                meta={relativeTime(item.updated_at)}
              />
            ))}
          </RecordColumn>
          <RecordColumn
            icon={Database}
            title={t("records.datasets")}
            empty={t("records.datasetsEmpty")}
          >
            {datasets.slice(0, 3).map((item) => (
              <RecordRow
                key={item.id}
                title={item.name}
                detail={item.format.toUpperCase()}
                meta={relativeTime(item.updated_at)}
              />
            ))}
          </RecordColumn>
          <RecordColumn
            icon={FlaskConical}
            title={t("records.experiments")}
            empty={t("records.experimentsEmpty")}
          >
            {experiments.slice(0, 3).map((item) => (
              <RecordRow
                key={item.id}
                title={item.name}
                detail={item.project_name ?? t("records.noProject")}
                meta={
                  item.started_at
                    ? formatLocalDate(item.started_at.slice(0, 10), locale, "short")
                    : relativeTime(item.updated_at)
                }
              />
            ))}
          </RecordColumn>
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-line bg-sidebar/35 px-4 py-3 text-center text-sm font-medium text-secondary">{t("records.emptyTitle")}</p>
      )}
    </Card>
  );
}

function RecordColumn({
  icon: Icon,
  title,
  empty,
  children
}: {
  icon: LucideIcon;
  title: string;
  empty: string;
  children: ReactNode;
}) {
  const hasChildren = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return (
    <section className="min-w-0 lg:px-4 lg:first:pl-0 lg:last:pr-0">
      <div className="flex items-center gap-2">
        <Icon className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
      </div>
      <div className="mt-2">
        {hasChildren ? (
          children
        ) : (
          <p className="py-2 text-[13px] leading-5 text-secondary">{empty}</p>
        )}
      </div>
    </section>
  );
}

function RecordRow({
  title,
  detail,
  meta
}: {
  title: string;
  detail: string;
  meta: string;
}) {
  return (
    <div className="border-t border-line/70 py-2 first:border-t-0 first:pt-0">
      <p className="truncate text-sm font-medium text-ink">{title}</p>
      <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-secondary">
        <span className="truncate">{detail}</span>
        <span className="shrink-0">{meta}</span>
      </div>
    </div>
  );
}

export function UpcomingDeadlinesCard({
  tasks,
  failed,
  onRetry
}: {
  tasks?: Task[];
  failed: boolean;
  onRetry: () => void;
}) {
  const { t, i18n } = useTranslation(["dashboard", "common"]);
  const navigate = useNavigate();
  return (
    <Card data-dashboard-deadlines className="min-w-0 space-y-2 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="text-base font-semibold text-ink">{t("deadlines.title")}</h2>
        </div>
        <button
          type="button"
          onClick={() => navigate("/tasks")}
          className="min-h-8 shrink-0 rounded-control text-[13px] font-medium text-primary hover:text-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          {t("deadlines.viewAll")}
        </button>
      </div>
      {failed ? (
        <div className="space-y-2">
          <p role="alert" className="text-sm text-danger">{t("deadlines.loadFailed")}</p>
          <Button size="sm" variant="secondary" onClick={onRetry}>{t("common:actions.retry")}</Button>
        </div>
      ) : !tasks ? (
        <div className="space-y-2" aria-busy="true">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      ) : tasks.length ? (
        <div className="divide-y divide-line">
          {tasks.slice(0, 5).map((task) => (
            <button
              key={task.id}
              type="button"
              onClick={() => navigate("/tasks")}
              className="flex w-full items-start gap-2 rounded-md py-2.5 text-left transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            >
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-medium text-ink">
                  {task.title}
                </span>
                <span className="mt-0.5 block break-words text-sm text-secondary">
                  {task.project_name ?? t("deadlines.noProject")} ·{" "}
                  {task.due_date
                    ? formatLocalDate(task.due_date, i18n.resolvedLanguage, "short")
                    : t("deadlines.noDate")}
                </span>
              </span>
              <PriorityBadge priority={task.priority} className="h-6 shrink-0 px-1.5 text-xs" />
            </button>
          ))}
        </div>
      ) : (
        <p className="py-1 text-sm text-muted">{t("deadlines.emptyTitle")}</p>
      )}
    </Card>
  );
}
