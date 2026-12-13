import { isValid, parseISO } from "date-fns";
import { Archive, BookOpen, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { AppToast as toast } from "@/components/ui/toast";
import { MoveRecordToTrashDialog, WorkspaceTrashButton } from "@/components/feature/record-trash";
import { AppSegmentedControl } from "@/components/ui/button-group";
import { Button } from "@/components/ui/button";
import { AppCombobox } from "@/components/ui/combobox";
import { AppDatePicker } from "@/components/ui/date-picker";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { AppSearchInput } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { AppSelect } from "@/components/ui/select";
import { workTypes } from "@/features/attachments/attachment-utils";
import {
  formatMinutes,
  WorkTypeBadge
} from "@/features/planner/planner-shared";
import { WorkLogFormDialog } from "@/features/planner/work-log-form";
import { api } from "@/lib/api";
import type { WorkLog } from "@/lib/types";
import { formatLocalDate, relativeTime, toIsoDate } from "@/lib/utils";

function dateFilter(value: string | null) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && isValid(parseISO(value)) ? value : "";
}

const pageSize = 100;

export function WorkLogPage() {
  const { t, i18n } = useTranslation(["planner", "common"]);
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [projectId, setProjectId] = useState("");
  const [workType, setWorkType] = useState("all");
  const [searchParams, setSearchParams] = useSearchParams();
  const scope = searchParams.get("scope") === "archived" ? "archived" : "active";
  const archived = scope === "archived";
  const [page, setPage] = useState(0);
  const dateFrom = dateFilter(searchParams.get("date_from"));
  const dateTo = dateFilter(searchParams.get("date_to"));
  const setFilterParam = (key: "date_from" | "date_to" | "scope", value: string) => {
    setPage(0);
    setSearchParams((current) => {
      const params = new URLSearchParams(current);
      if (value) params.set(key, value);
      else params.delete(key);
      return params;
    }, { replace: true });
  };
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<WorkLog | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<WorkLog | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkLog | null>(null);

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
  const counts = useQuery({ queryKey: ["work-logs", "counts"], queryFn: api.workLogCounts });
  const logsQuery = useQuery({
    queryKey: [
      "work-logs",
      deferredSearch,
      projectId,
      workType,
      dateFrom,
      dateTo,
      scope,
      page
    ],
    queryFn: () =>
      api.listWorkLogs({
        q: deferredSearch,
        project_id: projectId,
        work_type: workType,
        date_from: dateFrom,
        date_to: dateTo,
        scope,
        limit: pageSize,
        offset: page * pageSize
      })
  });
  const archiveMutation = useMutation({
    mutationFn: (id: string) => api.archiveWorkLog(id),
    onSuccess: async () => {
      backUpPage();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["work-logs"] }),
        queryClient.invalidateQueries({ queryKey: ["planner"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] })
      ]);
      toast.success(t("logs.archived"));
      setArchiveTarget(null);
    },
    onError: () => toast.error(t("logs.saveFailed"))
  });

  const projects = projectsQuery.data?.items ?? [];
  const tasks = tasksQuery.data?.items ?? [];
  const logs = logsQuery.data?.items ?? [];
  const total = logsQuery.data?.total ?? 0;
  const LogSummary = archived ? "div" : "button";
  const backUpPage = () => { if (page > 0 && logs.length === 1) setPage(page - 1); };

  return (
    <div className="space-y-5">
      <div>
        <PageHeader title={t("logs.title")} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <AppSegmentedControl
            className="[&_button]:text-[13px]"
            value={scope}
            onValueChange={(value) => {
              if (value !== scope) setFilterParam("scope", value === "archived" ? value : "");
            }}
            options={[
              { value: "active", label: counts.data ? t("logs.listTabCount", { count: counts.data.active }) : t("logs.listTab") },
              { value: "archived", label: counts.data ? t("logs.archiveTabCount", { count: counts.data.archived }) : t("common:recordTrash.archiveTab") }
            ]}
          />
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <WorkspaceTrashButton />
            <Button
              variant="primary"
              className="min-h-11 text-sm"
              icon={<Plus className="size-4" aria-hidden="true" />}
              onClick={() => {
                if (archived) setFilterParam("scope", "");
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              {t("logs.newLog")}
            </Button>
          </div>
        </div>
      </div>

      <div className="grid gap-2 rounded-card border border-line bg-surface p-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_180px_170px_310px]">
        <AppSearchInput
          containerClassName="sm:col-span-2 xl:col-span-1"
          value={search}
          onChange={(event) => { setPage(0); setSearch(event.target.value); }}
          onClear={() => { setPage(0); setSearch(""); }}
          placeholder={t("logs.searchPlaceholder")}
        />
        <AppCombobox
          value={projectId || "__all__"}
          onValueChange={(value) => {
            setPage(0);
            setProjectId(value === "__all__" ? "" : value);
          }}
          options={[
            { value: "__all__", label: t("logs.allProjects") },
            ...projects.map((project) => ({
              value: project.id,
              label: project.name
            }))
          ]}
        />
        <AppSelect
          value={workType}
          placeholderValue="all"
          onValueChange={(value) => { setPage(0); setWorkType(value); }}
          options={[
            { value: "all", label: t("logs.allTypes") },
            ...workTypes.map((type) => ({
              value: type,
              label: t(`workTypes.${type}`)
            }))
          ]}
        />
        <div className="grid min-w-0 gap-2 min-[380px]:grid-cols-2 sm:col-span-2 xl:col-span-1">
          <AppDatePicker
            value={dateFrom}
            onChange={(date) => setFilterParam("date_from", date)}
            placeholder={t("logs.dateFrom")}
            aria-label={dateFrom ? `${t("logs.dateFrom")} ${formatLocalDate(dateFrom)}` : t("logs.dateFrom")}
            className="min-w-0"
          />
          <AppDatePicker
            value={dateTo}
            onChange={(date) => setFilterParam("date_to", date)}
            placeholder={t("logs.dateTo")}
            aria-label={dateTo ? `${t("logs.dateTo")} ${formatLocalDate(dateTo)}` : t("logs.dateTo")}
            className="min-w-0"
          />
        </div>
      </div>

      {logsQuery.isError ? (
        <ErrorState
          description={t("common:errors.loadPlanner")}
          onRetry={() => logsQuery.refetch()}
        />
      ) : logsQuery.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : logs.length ? (
        <div className="space-y-3">
          {logs.map((log) => (
            <article
              key={log.id}
              className="rounded-card border border-line bg-surface p-4 shadow-card"
            >
              <div className="flex flex-wrap items-start gap-3">
                <LogSummary
                  className="min-w-0 flex-1 text-left"
                  {...(!archived && {
                    type: "button" as const,
                    onClick: () => { setEditing(log); setDialogOpen(true); }
                  })}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="min-w-0 break-words text-base font-semibold leading-6 text-ink">
                      {log.title}
                    </h2>
                    <WorkTypeBadge workType={log.work_type} />
                    {log.project_name ? (
                      <span className="text-sm text-secondary">
                        {log.project_name}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm text-secondary">
                    {formatLocalDate(
                      log.log_date,
                      i18n.resolvedLanguage,
                      "long"
                    )}{" "}
                    · {formatMinutes(log.duration_minutes, t("logs.durationUnavailable"))}
                  </p>
                  {log.content ? (
                    <p className="mt-2 line-clamp-3 whitespace-pre-wrap break-words text-base leading-6 text-secondary">
                      {log.content}
                    </p>
                  ) : null}
                </LogSummary>
                <div className="flex items-center gap-1">
                  <span className="mr-2 text-[13px] text-secondary">
                    {relativeTime(log.updated_at)}
                  </span>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="icon" size="sm" aria-label={t("logs.actions", { title: log.title })}>
                        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {!archived && (
                        <DropdownMenuItem onSelect={() => setArchiveTarget(log)}>
                          <Archive className="h-4 w-4" aria-hidden="true" />
                          {t("common:actions.archive")}
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem destructive onSelect={() => setDeleteTarget(log)}>
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        {t("common:actions.delete")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
              <div className="mt-3 grid gap-2 border-t border-line pt-3 text-sm leading-5 text-secondary sm:grid-cols-[minmax(0,2fr)_minmax(7rem,1fr)_minmax(7rem,1fr)]">
                <span>
                  {t("logs.achievements")}:{" "}
                  {log.achievements || t("logs.achievementsEmpty")}
                </span>
                <span>
                  {t("logs.linkedTasks")}: {log.tasks.length}
                </span>
                <span>
                  {t("attachments.links")}: {log.attachments.length}
                </span>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
          compact
          title={t(archived ? "logs.noArchivedLogs" : "logs.noLogs")}
        />
      )}

      {(page > 0 || total > pageSize) && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="secondary" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>{t("common:actions.previous")}</Button>
          <Button variant="secondary" size="sm" disabled={(page + 1) * pageSize >= total} onClick={() => setPage(page + 1)}>{t("common:actions.next")}</Button>
        </div>
      )}

      <WorkLogFormDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditing(null);
        }}
        log={editing}
        projects={projects}
        tasks={tasks}
        defaultDate={toIsoDate(new Date())}
      />
      <MoveRecordToTrashDialog
        resource="work-logs"
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onMoved={backUpPage}
      />
      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => !open && setArchiveTarget(null)}
        title={t("logs.archiveTitle")}
        description={t("logs.archiveDescription")}
        confirmLabel={t("common:actions.archive")}
        destructive
        loading={archiveMutation.isPending}
        onConfirm={() =>
          archiveTarget && archiveMutation.mutate(archiveTarget.id)
        }
      />
    </div>
  );
}
