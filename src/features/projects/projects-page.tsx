import { useDeferredValue, useEffect, useState, type CSSProperties } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ExternalLink,
  FolderKanban,
  Grid2X2,
  LayoutList,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AppToast as toast } from "@/components/ui/toast";
import { MoveRecordToTrashDialog, WorkspaceTrashButton } from "@/components/feature/record-trash";
import { ProjectStatusBadge } from "@/components/feature/status";
import { Button } from "@/components/ui/button";
import { AppSegmentedControl } from "@/components/ui/button-group";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { AppSearchInput } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { AppSelect } from "@/components/ui/select";
import { ProjectModal } from "@/features/projects/project-modal";
import { ProjectArchiveRestoreDialog } from "@/features/projects/project-archive-restore";
import { projectDotColor } from "@/features/projects/project-colors";
import { api } from "@/lib/api";
import type { Project, ProjectStatus } from "@/lib/types";
import { cn, formatLocalDate, relativeTime } from "@/lib/utils";
import { useUiStore } from "@/stores/ui-store";

const PAGE_SIZE = 24;

function ProjectColorDot({ color }: { color: string }) {
  return (
    <span
      data-project-color-dot
      className="mt-1.5 h-3 w-3 shrink-0 self-start rounded-full bg-[color:var(--project-dot-light)] dark:bg-[color:var(--project-dot-dark)]"
      style={{
        "--project-dot-light": projectDotColor(color, "light"),
        "--project-dot-dark": projectDotColor(color, "dark")
      } as CSSProperties}
      aria-hidden="true"
    />
  );
}

function ProjectGridCard({
  project,
  onEdit,
  onArchive,
  onRestore,
  onDelete
}: {
  project: Project;
  onEdit: (project: Project) => void;
  onArchive: (project: Project) => void;
  onRestore: (project: Project) => void;
  onDelete: (project: Project) => void;
}) {
  const { t } = useTranslation(["projects", "common"]);
  const navigate = useNavigate();
  return (
    <Card
      interactive
      className="group relative flex cursor-pointer flex-col overflow-hidden p-4 transition hover:border-primary/25 hover:shadow-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      role="link"
      tabIndex={0}
      aria-label={t("projects:page.openProject", { name: project.name })}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("button,[role=menuitem]")) return;
        navigate(`/projects/${project.id}`);
      }}
      onKeyDown={(event) => {
        if (
          event.target === event.currentTarget &&
          (event.key === "Enter" || event.key === " ")
        ) {
          event.preventDefault();
          navigate(`/projects/${project.id}`);
        }
      }}
    >
      <div className="relative flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <ProjectColorDot color={project.color} />
          <div className="min-w-0">
            <h2 className="line-clamp-2 break-words text-base font-semibold text-ink">{project.name}</h2>
            <p className="mt-0.5 break-words text-[13px] text-secondary">
              {project.category || t("projects:page.uncategorized")}
            </p>
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="icon"
              className="relative z-10 -mr-1 -mt-1 h-7 w-7"
              aria-label={t("projects:page.projectActions", { name: project.name })}
              onClick={(event) => event.stopPropagation()}
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => navigate(`/projects/${project.id}`)}>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
                {t("common:actions.open")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onEdit(project)}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
                {t("common:actions.edit")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {project.status !== "archived" ? (
              <DropdownMenuItem onSelect={() => onArchive(project)}>
                <Archive className="h-4 w-4" aria-hidden="true" />
                {t("common:actions.archive")}
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={() => onRestore(project)}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {t("projects:restore.action")}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem destructive onSelect={() => onDelete(project)}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {t("common:actions.delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {project.description && (
        <p className="relative mt-2.5 line-clamp-3 break-words text-sm leading-5 text-secondary">{project.description}</p>
      )}

      <div className="relative mt-auto space-y-2.5 pt-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm text-secondary">
            <span className="font-medium">{t("projects:page.progress")}</span>
            <span>{t("projects:page.taskCount", { count: project.task_count })}</span>
          </div>
          <Progress value={project.progress} label={t("projects:page.progress")} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-line pt-2.5">
          <ProjectStatusBadge project={project} />
          <span className="text-[13px] text-secondary">
            {t("projects:page.updated", { time: relativeTime(project.updated_at) })}
          </span>
        </div>
      </div>
    </Card>
  );
}

function ProjectTable({
  projects,
  onEdit,
  onArchive,
  onRestore,
  onDelete
}: {
  projects: Project[];
  onEdit: (project: Project) => void;
  onArchive: (project: Project) => void;
  onRestore: (project: Project) => void;
  onDelete: (project: Project) => void;
}) {
  const { t } = useTranslation(["projects", "common"]);
  const navigate = useNavigate();
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] table-fixed border-collapse text-left text-sm">
          <colgroup>
            <col className="w-[31%]" />
            <col className="w-[14%]" />
            <col className="w-[184px] 2xl:w-[18%]" />
            <col className="w-[14%]" />
            <col />
            <col className="w-16" />
          </colgroup>
          <thead>
            <tr className="border-b border-line bg-sidebar/60 text-[15px] text-ink">
              <th scope="col" className="py-3 pl-10 pr-4 font-semibold">{t("projects:page.projectColumn")}</th>
              <th scope="col" className="px-4 py-3 font-semibold">{t("projects:page.statusColumn")}</th>
              <th scope="col" className="px-4 py-3 font-semibold">{t("projects:page.progressColumn")}</th>
              <th scope="col" className="px-4 py-3 font-semibold">{t("projects:page.startDateColumn")}</th>
              <th scope="col" className="px-4 py-3 font-semibold">{t("projects:page.updatedColumn")}</th>
              <th scope="col" className="px-1 py-3 text-center font-semibold">{t("projects:page.actionsColumn")}</th>
            </tr>
          </thead>
          <tbody>
            {projects.map((project) => (
              <tr
                key={project.id}
                className="border-b border-line align-middle last:border-b-0 hover:bg-surface-hover"
              >
                <td className="px-4 py-3">
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                    onClick={() => navigate(`/projects/${project.id}`)}
                  >
                    <ProjectColorDot color={project.color} />
                    <span className="min-w-0">
                      <span className="block break-words text-base font-semibold leading-6 text-ink">
                        {project.name}
                      </span>
                      <span className="mt-0.5 block break-words text-[13px] text-secondary">
                        {project.category || t("projects:page.uncategorized")} ·{" "}
                        {t("projects:page.taskCount", { count: project.task_count })}
                      </span>
                    </span>
                  </button>
                </td>
                <td className="px-4 py-3">
                  <ProjectStatusBadge project={project} />
                </td>
                <td className="px-4 py-3">
                  <Progress value={project.progress} label={t("projects:page.progress")} />
                </td>
                <td className="px-4 py-3 text-secondary">
                  {project.start_date
                    ? formatLocalDate(project.start_date, undefined, "current-year")
                    : t("common:time.notSet")}
                </td>
                <td className="px-4 py-3 text-secondary">
                  {relativeTime(project.updated_at)}
                </td>
                <td className="px-1 py-3 text-center">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="icon"
                        aria-label={t("projects:page.projectActions", {
                          name: project.name
                        })}
                      >
                        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => onEdit(project)}>
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                        {t("common:actions.edit")}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      {project.status !== "archived" ? (
                        <DropdownMenuItem onSelect={() => onArchive(project)}>
                          <Archive className="h-4 w-4" aria-hidden="true" />
                          {t("common:actions.archive")}
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem onSelect={() => onRestore(project)}>
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          {t("projects:restore.action")}
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem destructive onSelect={() => onDelete(project)}>
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        {t("common:actions.delete")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export function ProjectsPage() {
  const { t } = useTranslation(["projects", "common"]);
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const view = useUiStore((state) => state.projectView);
  const setView = useUiStore((state) => state.setProjectView);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const statuses: ProjectStatus[] = ["planning", "active", "on_hold", "completed", "archived"];
  const status = statuses.find((value) => value === searchParams.get("status")) ?? "all";
  const archivedView = status === "archived";
  const setStatus = (value: ProjectStatus | "all") => {
    const next = new URLSearchParams(searchParams);
    if (value === "all") next.delete("status");
    else next.set("status", value);
    setSearchParams(next, { replace: true });
    setPage(0);
  };
  const [sort, setSort] = useState("updated_at");
  const [page, setPage] = useState(0);
  const [modalOpen, setModalOpen] = useState(searchParams.get("new") === "1");
  const [editing, setEditing] = useState<Project | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Project | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<Project | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);

  useEffect(() => {
    if (searchParams.get("new") === "1") setModalOpen(true);
  }, [searchParams]);

  const projectsQuery = useQuery({
    queryKey: ["projects", deferredSearch, status, sort, page],
    queryFn: () =>
      api.listProjects({
        q: deferredSearch,
        status,
        sort,
        order: sort === "name" ? "asc" : "desc",
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE
      })
  });
  const countsQuery = useQuery({
    queryKey: ["projects", "counts"],
    queryFn: api.projectCounts
  });
  const backUpPage = () => {
    if (page > 0 && projectsQuery.data?.items.length === 1) setPage(page - 1);
  };

  const archiveMutation = useMutation({
    mutationFn: (project: Project) => api.archiveProject(project.id),
    onSuccess: async (_, project) => {
      if (status !== "completed" || project.status !== "completed") backUpPage();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["operation-logs"] })
      ]);
      toast.success(t("projects:toast.archived"));
      setArchiveTarget(null);
    },
    onError: () => {
      toast.error(t("projects:toast.archiveFailed"));
    }
  });

  const closeModal = (open: boolean) => {
    setModalOpen(open);
    if (!open) {
      setEditing(null);
      if (searchParams.has("new")) {
        const next = new URLSearchParams(searchParams);
        next.delete("new");
        setSearchParams(next, { replace: true });
      }
    }
  };

  const openCreate = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (project: Project) => {
    setEditing(project);
    setModalOpen(true);
  };

  const total = projectsQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = Boolean(deferredSearch) || (!archivedView && status !== "all");
  const archiveCount = countsQuery.data?.archived;
  const showArchivedLink = !archivedView && !hasFilters && Boolean(archiveCount);

  return (
    <div className="space-y-5">
      <div>
        <PageHeader title={t("projects:page.title")} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <AppSegmentedControl
            className="[&_button]:text-[13px]"
            value={archivedView ? "archived" : "unarchived"}
            onValueChange={(scope) => {
              if ((scope === "archived") !== archivedView) setStatus(scope === "archived" ? "archived" : "all");
            }}
            options={[
              {
                value: "unarchived",
                label: countsQuery.data
                  ? t("projects:page.unarchivedTabCount", { count: countsQuery.data.unarchived })
                  : t("projects:page.unarchivedTab")
              },
              {
                value: "archived",
                label: archiveCount === undefined
                  ? t("common:status.project.archived")
                  : t("projects:page.archivedTabCount", { count: archiveCount })
              }
            ]}
          />
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <WorkspaceTrashButton />
            <Button
              variant="primary"
              className="min-h-11 text-sm"
              icon={<Plus className="h-4 w-4" aria-hidden="true" />}
              onClick={openCreate}
            >
              {t("projects:page.newProject")}
            </Button>
          </div>
        </div>
      </div>

      <Card className="flex flex-col gap-3 p-3 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1">
          <AppSearchInput
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(0);
            }}
            onClear={() => {
              setSearch("");
              setPage(0);
            }}
            placeholder={t("projects:page.searchPlaceholder")}
            aria-label={t("projects:page.searchLabel")}
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          {!archivedView ? (
            <div className="flex min-w-0 items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
              <AppSelect
                value={status}
                placeholderValue="all"
                onValueChange={(value) => setStatus(value as ProjectStatus | "all")}
                className="min-w-0 flex-1 sm:w-32 sm:flex-none"
                aria-label={t("projects:page.filterStatus")}
                options={[
                  { value: "all", label: t("projects:page.allStatus") },
                  { value: "planning", label: t("common:status.project.planning") },
                  { value: "active", label: t("common:status.project.active") },
                  { value: "on_hold", label: t("common:status.project.on_hold") },
                  { value: "completed", label: t("common:status.project.completed") }
                ]}
              />
            </div>
          ) : null}
          <AppSelect
            value={sort}
            onValueChange={(value) => { setSort(value); setPage(0); }}
            className="min-w-0 sm:w-36"
            aria-label={t("projects:page.sortLabel")}
            options={[
              { value: "updated_at", label: t("projects:page.sortUpdated") },
              { value: "created_at", label: t("projects:page.sortCreated") },
              { value: "name", label: t("projects:page.sortName") },
              { value: "deadline", label: t("projects:page.sortDeadline") },
              { value: "progress", label: t("projects:page.sortProgress") }
            ]}
          />
          <AppSegmentedControl
            value={view}
            onValueChange={setView}
            className={cn("[&_button]:text-[13px]", !archivedView && "col-span-2 sm:col-span-1")}
            options={[
              {
                value: "grid",
                label: t("projects:page.grid"),
                icon: Grid2X2
              },
              {
                value: "list",
                label: t("projects:page.list"),
                icon: LayoutList
              }
            ]}
          />
        </div>
      </Card>

      {projectsQuery.isError ? (
        <ErrorState
          description={
            t("common:errors.loadProjects")
          }
          onRetry={() => projectsQuery.refetch()}
        />
      ) : projectsQuery.isLoading || (!archivedView && !hasFilters && total === 0 && countsQuery.isLoading) ? (
        <div
          className={cn(
            "grid gap-4",
            view === "grid" ? "sm:grid-cols-2 xl:grid-cols-3" : "grid-cols-1"
          )}
        >
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className={view === "grid" ? "h-56" : "h-16"} />
          ))}
        </div>
      ) : projectsQuery.data?.items.length ? (
        <>
          <div className="flex items-center justify-between gap-2 text-[13px] text-secondary">
            <span>{t("projects:page.count", { count: total })}</span>
              {totalPages > 1 && (
                <span>{t("projects:page.page", { current: page + 1, total: totalPages })}</span>
              )}
          </div>
          {view === "grid" ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {projectsQuery.data.items.map((project) => (
                <ProjectGridCard
                  key={project.id}
                  project={project}
                  onEdit={openEdit}
                  onArchive={setArchiveTarget}
                  onRestore={setRestoreTarget}
                  onDelete={setDeleteTarget}
                />
              ))}
            </div>
          ) : (
            <ProjectTable
              projects={projectsQuery.data.items}
              onEdit={openEdit}
              onArchive={setArchiveTarget}
              onRestore={setRestoreTarget}
              onDelete={setDeleteTarget}
            />
          )}
          {totalPages > 1 ? (
            <div className="flex items-center justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page === 0}
                onClick={() => setPage((current) => Math.max(0, current - 1))}
              >
                {t("common:actions.previous")}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                {t("common:actions.next")}
              </Button>
            </div>
          ) : null}
        </>
      ) : (
          <EmptyState
            icon={<FolderKanban className="h-5 w-5" aria-hidden="true" />}
            title={hasFilters
              ? t("projects:page.noMatchTitle")
              : archivedView
                ? t("projects:page.archivedEmpty")
                : showArchivedLink || countsQuery.isError
                  ? t("projects:page.unarchivedEmpty")
                  : t("projects:page.emptyTitle")}
            description={hasFilters ? t("projects:page.noMatchDescription") : undefined}
            action={
              showArchivedLink ? (
                <Button variant="secondary" onClick={() => setStatus("archived")}>
                  {t("projects:page.viewArchived")}
                </Button>
              ) : undefined
            }
          />
      )}

      <ProjectModal open={modalOpen} onOpenChange={closeModal} project={editing} />
      {restoreTarget ? (
        <ProjectArchiveRestoreDialog
          project={restoreTarget}
          onClose={() => setRestoreTarget(null)}
          onRestored={backUpPage}
        />
      ) : null}
      <MoveRecordToTrashDialog
        resource="projects"
        target={deleteTarget ? { id: deleteTarget.id, title: deleteTarget.name } : null}
        onClose={() => setDeleteTarget(null)}
        onMoved={backUpPage}
      />
      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => !open && setArchiveTarget(null)}
        title={t("projects:archive.title")}
        description={t("projects:archive.description", {
          name: archiveTarget?.name ?? t("projects:page.projectColumn")
        })}
        confirmLabel={t("projects:archive.confirm")}
        destructive
        loading={archiveMutation.isPending}
        onConfirm={() => archiveTarget && archiveMutation.mutate(archiveTarget)}
      />
    </div>
  );
}

