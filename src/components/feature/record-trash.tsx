import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { AppSelect } from "@/components/ui/select";
import { useLocalDay } from "@/lib/use-local-day";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { AppToast as toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api";
import type { TrashFilter, TrashItem, TrashResource } from "@/lib/types";
import { useNavigate } from "react-router-dom";
import { useUiStore } from "@/stores/ui-store";
import { relativeTime } from "@/lib/utils";

type RecordTarget = Pick<TrashItem, "id" | "title">;
const affectedQueries: Record<TrashResource, string[]> = {
  projects: ["projects", "tasks", "demo-data", "venues"],
  "weekly-goals": ["weekly-goals", "work-reports"],
  "work-logs": ["work-logs", "work-reports", "work-report", "research-heatmap"]
};
const pageSize = 25;

function useTrashInvalidation(resource: TrashResource) {
  const queryClient = useQueryClient();
  return (id?: string, refetchProject = true) => {
    const projectQueries = resource === "projects"
      ? ["project", "project-venues"].map((key) => queryClient.invalidateQueries({
          queryKey: id ? [key, id] : [key],
          refetchType: id && refetchProject ? "active" : "none"
        }))
      : [];
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: ["record-trash"] }),
      ...projectQueries,
      ...[
        ...affectedQueries[resource],
        "planner", "dashboard", "attachments", "search", "operation-logs"
      ].map((key) => queryClient.invalidateQueries({ queryKey: [key] }))
    ]);
  };
}

export function MoveRecordToTrashDialog({
  resource,
  target,
  onClose,
  onMoved
}: {
  resource: TrashResource;
  target: RecordTarget | null;
  onClose: () => void;
  onMoved?: () => void;
}) {
  const { t } = useTranslation();
  const invalidate = useTrashInvalidation(resource);
  const mutation = useMutation({
    mutationFn: (id: string) => api.trashRecord(resource, id),
    onSuccess: async (_, id) => {
      onClose();
      onMoved?.();
      await invalidate(id, false);
      toast.success(t("recordTrash.success.trash"));
    },
    onError: () => toast.error(t("recordTrash.failed"))
  });
  return (
    <ConfirmDialog
      open={Boolean(target)}
      onOpenChange={(open) => !open && !mutation.isPending && onClose()}
      title={t("recordTrash.moveTitle")}
      description={t("recordTrash.moveDescription", { title: target?.title })}
      confirmLabel={t("actions.delete")}
      destructive
      loading={mutation.isPending}
      onConfirm={() => target && mutation.mutate(target.id)}
    />
  );
}

let trashTrigger: HTMLButtonElement | null = null;

export function WorkspaceTrashButton({ sidebar, compact, onOpen }: {
  sidebar?: boolean;
  compact?: boolean;
  onOpen?: () => void;
}) {
  const { t } = useTranslation();
  const openTrash = useUiStore((state) => state.setTrashOpen);
  return (
    <Button
      variant={sidebar ? "ghost" : "secondary"}
      className={sidebar ? `h-11 w-full gap-2.5 px-2.5 lg:h-9 ${compact ? "justify-center px-0" : "justify-start"}` : undefined}
      aria-haspopup="dialog"
      aria-label={t("recordTrash.title")}
      title={compact ? t("recordTrash.title") : undefined}
      icon={<Trash2 className="size-4 shrink-0" aria-hidden="true" />}
      onClick={(event) => {
        trashTrigger = event.currentTarget;
        onOpen?.();
        openTrash(true);
      }}
    >
      <span className={compact ? "sr-only" : undefined}>{t("recordTrash.title")}</span>
    </Button>
  );
}

export function LegacyTrashEntry() {
  const navigate = useNavigate();
  const setOpen = useUiStore((state) => state.setTrashOpen);
  useEffect(() => {
    setOpen(true);
    void navigate("/", { replace: true });
  }, [navigate, setOpen]);
  return null;
}

type WorkspaceTrashItem = Awaited<ReturnType<typeof api.workspaceTrash>>["items"][number];
const trashCategories = [
  "all", "projects", "tasks", "today-tasks", "weekly-goals", "work-logs", "notes",
  "reports", "attachments", "conferences", "journals", "evaluations", "issues", "storage", "interpreters"
] as const;
type Category = typeof trashCategories[number];
type Confirmation = { kind: "purge"; item: WorkspaceTrashItem } |
  { kind: "empty" | "restore"; count: number; through: string; filter: TrashFilter; label: string };

export function WorkspaceTrashDialog() {
  const { t } = useTranslation();
  const client = useQueryClient();
  const open = useUiStore((state) => state.trashOpen);
  const setOpen = useUiStore((state) => state.setTrashOpen);
  const today = useLocalDay();
  const [category, setCategory] = useState<Category>("all");
  const [page, setPage] = useState(0);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const filter: TrashFilter = category === "today-tasks" ? { resource: "tasks", task_date: today }
    : category === "all" ? {} : { resource: category };
  const categoryLabel = (value: Category) => t(value === "all" || value === "today-tasks"
    ? `recordTrash.category.${value}` : `recordTrash.types.${value}`);
  const items = useQuery({
    queryKey: ["record-trash", "all", filter, page],
    queryFn: () => api.workspaceTrash(pageSize, page * pageSize, filter),
    enabled: open
  });

  const onError = (error: unknown) => {
    const messages: Record<string, string> = {
      RECOVERY_DUPLICATE: "duplicate",
      WORK_LOG_REPORT_LINKED: "reportLinked",
      ATTACHMENT_REPORT_REFERENCE: "attachmentReportLinked",
      JOURNAL_HAS_RECORDS: "journalHasRecords",
      STORAGE_HAS_ATTACHMENTS: "storageHasAttachments",
      TRASH_RECORD_CHANGED: "recordChanged"
    };
    toast.error(t(`recordTrash.${error instanceof ApiError ? messages[error.code ?? ""] ?? "failed" : "failed"}`));
    void client.invalidateQueries({ queryKey: ["record-trash"] });
  };
  const refresh = async (resetPage = false) => {
    if (resetPage || (page > 0 && items.data?.items.length === 1)) setPage(resetPage ? 0 : page - 1);
    await client.invalidateQueries();
  };
  const restore = useMutation({
    mutationFn: ({ resource, id }: WorkspaceTrashItem) => api.recoverRecord(resource, id),
    onSuccess: async () => {
      await refresh();
      toast.success(t("recordTrash.success.restore"));
    },
    onError
  });
  const batch = useMutation({
    mutationFn: async (target: Confirmation) => {
      if (target.kind === "purge") {
        const { resource, id, changed_at } = target.item;
        await api.purgeRecoveredRecord(resource, id, changed_at);
        return { kind: target.kind };
      }
      if (target.kind === "empty") {
        const result = await api.emptyWorkspaceTrash(target.through, target.filter);
        return { kind: target.kind, ...result };
      }
      const result = await api.restoreWorkspaceTrash(target.through, target.filter);
      return { kind: "restore" as const, ...result };
    },
    onSuccess: async (result) => {
      setConfirmation(null);
      await refresh(result.kind !== "purge");
      if (result.kind === "restore") {
        const { restored_count: count, skipped_count: skipped } = result;
        if (skipped) toast.warning(t("recordTrash.restoreSkipped", { count, skipped }));
        else toast.success(t("recordTrash.restoreSuccess", { count }));
      } else if (result.kind === "empty") {
        const { deleted_count: count, protected_count: protectedCount } = result;
        if (protectedCount) toast.warning(t("recordTrash.clearProtected", { deleted: count, protected: protectedCount }));
        else toast.success(t("recordTrash.clearSuccess", { count }));
      } else {
        toast.success(t("recordTrash.success.purge"));
      }
    },
    onError: (error) => {
      setConfirmation(null);
      onError(error);
    }
  });
  const busy = restore.isPending || batch.isPending;
  const data = items.data;
  const bulk = confirmation && confirmation.kind !== "purge" ? confirmation : null;
  const target = confirmation?.kind === "purge" ? confirmation.item : null;
  const confirmBatch = (kind: "restore" | "empty") => {
    if (!data) return;
    setConfirmation({ kind, count: data.total, through: data.snapshot_at, filter, label: categoryLabel(category) });
  };
  const operation = bulk?.kind === "restore" ? "restoreAll" : bulk ? "clear" : "purge";
  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (busy || confirmation) return;
          setOpen(nextOpen);
          if (!nextOpen) { setPage(0); setCategory("all"); }
        }}
        onCloseAutoFocus={(event) => {
          if (!trashTrigger?.isConnected) return;
          event.preventDefault();
          const { left, right } = trashTrigger.getBoundingClientRect();
          const trigger = right > 0 && left < window.innerWidth
            ? trashTrigger
            : document.querySelector<HTMLButtonElement>("[data-mobile-nav-trigger]");
          trigger?.focus();
          trashTrigger = null;
        }}
        title={t("recordTrash.title")}
        description={t("recordTrash.description")}
        headerClassName="px-4 py-3"
        bodyClassName="px-4 py-2"
        footerClassName="flex-wrap justify-between px-4 py-2.5"
        footer={data && data.total > 0 && (
          <>
            <Button variant="secondary" size="sm" className="text-[13px]" disabled={busy || items.isFetching}
              onClick={() => confirmBatch("restore")}>{t("recordTrash.restoreAll")}</Button>
            <Button variant="destructive" size="sm" className="text-[13px]" disabled={busy || items.isFetching}
              onClick={() => confirmBatch("empty")}>{t(category === "all" ? "recordTrash.clear" : "recordTrash.clearCategory")}</Button>
          </>
        )}
      >
        <div className="mb-2 flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <AppSelect value={category} className="h-8 w-40" aria-label={t("recordTrash.filter")}
            options={trashCategories.map((value) => ({ value, label: categoryLabel(value) }))}
            onValueChange={(value) => {
              setCategory(value as Category);
              setPage(0);
            }} />
          {data && !items.isError && (
            <span aria-live="polite" className="shrink-0 text-[13px] tabular-nums text-secondary">
              {t("recordTrash.recordCount", { count: data.total })}
            </span>
          )}
        </div>
        {items.isError ? <ErrorState description={t("recordTrash.failed")} onRetry={() => items.refetch()} /> :
          !data ? <Skeleton className="h-20" /> :
            data.items.length ? (
              <ul className="divide-y divide-line">
                {data.items.map((item) => (
                  <li key={item.resource + item.id} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-[15px] font-medium leading-5">{item.title}</p>
                      <p className="mt-0.5 text-[13px] leading-[18px] text-secondary">{t("recordTrash.types." + item.resource)} · {relativeTime(item.changed_at)}</p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <Button variant="secondary" size="sm" className="text-[13px]" disabled={busy} onClick={() => restore.mutate(item)}>{t("actions.restore")}</Button>
                      <Button variant="ghost" size="sm" className="text-[13px] text-danger" disabled={busy} onClick={() => setConfirmation({ kind: "purge", item })}>{t("recordTrash.purge")}</Button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : <EmptyState compact title={t("recordTrash.empty")} icon={<Trash2 className="size-5" aria-hidden="true" />} />}
        <TrashPagination page={page} total={data?.total ?? 0} setPage={setPage} />
      </Dialog>
      <ConfirmDialog
        open={Boolean(confirmation)}
        onOpenChange={(nextOpen) => !nextOpen && !batch.isPending && setConfirmation(null)}
        title={t(`recordTrash.${operation}Title`)}
        description={bulk
          ? t(`recordTrash.${operation}Description`, { count: bulk.count, category: bulk.label })
          : t("recordTrash.purgeDescription", { title: target?.title })}
        confirmLabel={t(`recordTrash.${operation}`)}
        destructive={operation !== "restoreAll"}
        loading={batch.isPending}
        onConfirm={() => confirmation && batch.mutate(confirmation)}
      />
    </>
  );
}

function TrashPagination({ page, total, setPage }: { page: number; total: number; setPage: (page: number) => void }) {
  const { t } = useTranslation();
  if (!page && total <= pageSize) return null;
  return (
    <div className="mt-3 flex justify-end gap-2">
      <Button variant="secondary" disabled={!page} onClick={() => setPage(page - 1)}>{t("actions.previous")}</Button>
      <Button variant="secondary" disabled={(page + 1) * pageSize >= total} onClick={() => setPage(page + 1)}>{t("actions.next")}</Button>
    </div>
  );
}

export function PlannerArchiveButton({ resource }: { resource: "weekly-goals" }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [target, setTarget] = useState<TrashItem | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const items = useQuery({
    queryKey: ["record-trash", resource, "archived", page],
    queryFn: () => api.listRecordTrash(resource, "archived", pageSize, page * pageSize),
    enabled: open
  });
  return (
    <>
      <Button ref={trigger} aria-haspopup="dialog" variant="secondary" onClick={() => { setPage(0); setOpen(true); }}
        icon={<Archive className="size-4" aria-hidden="true" />}>{t("recordTrash.archiveTab")}</Button>
      <Dialog open={open} onOpenChange={setOpen} title={t("recordTrash.archiveTab")}
        onCloseAutoFocus={(event) => { event.preventDefault(); trigger.current?.focus(); }}>
        {items.isError ? <ErrorState description={t("recordTrash.failed")} onRetry={() => items.refetch()} /> :
          !items.data ? <Skeleton className="h-20" /> :
            items.data.items.length ? <ul className="divide-y divide-line">
              {items.data.items.map((item) => <li key={item.id} className="flex flex-wrap items-center gap-2 py-3 first:pt-0">
                <p className="min-w-[7rem] flex-1 break-words text-sm font-medium">{item.title}</p>
                <Button variant="ghost" className="text-danger" onClick={() => setTarget(item)}>{t("actions.delete")}</Button>
              </li>)}
            </ul> : <EmptyState compact title={t("recordTrash.archivedEmpty")} icon={<Archive className="size-5" aria-hidden="true" />} />}
        <TrashPagination page={page} total={items.data?.total ?? 0} setPage={setPage} />
      </Dialog>
      <MoveRecordToTrashDialog resource={resource} target={target} onClose={() => setTarget(null)}
        onMoved={() => { if (page > 0 && items.data?.items.length === 1) setPage(page - 1); }} />
    </>
  );
}
