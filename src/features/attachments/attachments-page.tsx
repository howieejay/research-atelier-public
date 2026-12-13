import {
  Download,
  FilePlus2,
  Grid2X2,
  Link2,
  List,
  Paperclip,
  Plus,
  Trash2,
  Upload
} from "lucide-react";
import {
  useDeferredValue,
  useEffect,
  useState
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { AppToast as toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { AppSegmentedControl } from "@/components/ui/button-group";
import { Card } from "@/components/ui/card";
import { AppCombobox } from "@/components/ui/combobox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Field } from "@/components/ui/form";
import { AppSearchInput, Input, Textarea } from "@/components/ui/input";
import { MetricDetailsDialog } from "@/components/ui/metric-details-dialog";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { AppSelect } from "@/components/ui/select";
import { AttachmentDropZone } from "@/features/attachments/attachment-drop-zone";
import {
  attachmentCategories,
  attachmentStages,
  fileTypeIcon,
  formatFileSize
} from "@/features/attachments/attachment-utils";
import { PlannerStat } from "@/features/planner/planner-shared";
import { api, ApiError } from "@/lib/api";
import type {
  Attachment,
  AttachmentCategory,
  AttachmentResourceType,
  AttachmentStage
} from "@/lib/types";
import { formatLocalDate, relativeTime } from "@/lib/utils";

type UploadItem = {
  file: File;
  progress: number;
  status: "queued" | "uploading" | "done" | "error";
  error?: string;
};

function UploadDialog({
  open,
  onOpenChange
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation(["planner", "common"]);
  const queryClient = useQueryClient();
  const [items, setItems] = useState<UploadItem[]>([]);
  const [category, setCategory] = useState<AttachmentCategory>("research_materials");
  const [stage, setStage] = useState<AttachmentStage>("in_progress");
  const [projectId, setProjectId] = useState("");
  const projectsQuery = useQuery({
    queryKey: ["projects", "attachment-options"],
    queryFn: () =>
      api.listProjects({
        status: "all",
        limit: 200,
        sort: "name",
        order: "asc"
      })
  });
  const projects = projectsQuery.data?.items ?? [];
  const uploadMutation = useMutation({
    mutationFn: async () => {
      let failures = 0;
      const selected = items.filter((item) => item.status !== "done");
      for (const item of selected) {
        setItems((current) =>
          current.map((entry) =>
            entry.file === item.file
              ? { ...entry, status: "uploading", progress: 0 }
              : entry
          )
        );
        try {
          await api.uploadAttachment(
            item.file,
            {
              category,
              stage,
              project_id: projectId || undefined
            },
            (progress) =>
              setItems((current) =>
                current.map((entry) =>
                  entry.file === item.file
                    ? { ...entry, progress, status: "uploading" }
                    : entry
                )
              )
          );
          setItems((current) =>
            current.map((entry) =>
              entry.file === item.file
                ? { ...entry, progress: 100, status: "done" }
                : entry
            )
          );
        } catch (error) {
          failures += 1;
          setItems((current) =>
            current.map((entry) =>
              entry.file === item.file
                ? {
                    ...entry,
                    status: "error",
                    error:
                      error instanceof ApiError ? error.message : t("attachments.uploadFailed")
                  }
                : entry
            )
          );
        }
      }
      return { failures };
    },
    onSuccess: async ({ failures }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["attachments"] }),
        queryClient.invalidateQueries({ queryKey: ["planner"] })
      ]);
      if (failures === 0) {
        toast.success(t("attachments.uploadSuccess"));
        setItems([]);
        onOpenChange(false);
      } else {
        toast.warning(t("attachments.uploadFailed"));
      }
    }
  });

  const addFiles = (files: File[]) => {
    setItems((current) => [
      ...current,
      ...files.map((file) => ({
        file,
        progress: 0,
        status: "queued" as const
      }))
    ]);
  };
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("attachments.upload")}
      className="sm:w-[min(94vw,700px)]"
      footer={
        <>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={uploadMutation.isPending}
          >
            {t("common:actions.cancel")}
          </Button>
          <Button
            variant="primary"
            icon={<Upload className="h-4 w-4" aria-hidden="true" />}
            loading={uploadMutation.isPending}
            disabled={!items.some((item) => item.status !== "done")}
            onClick={() => uploadMutation.mutate()}
          >
            {t("attachments.upload")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t("attachments.category")}>
            <AppSelect
              value={category}
              onValueChange={(value) =>
                setCategory(value as AttachmentCategory)
              }
              options={attachmentCategories.map((value) => ({
                value,
                label: t(`attachments.categories.${value}`)
              }))}
            />
          </Field>
          <Field label={t("attachments.stage")}>
            <AppSelect
              value={stage}
              onValueChange={(value) => setStage(value as AttachmentStage)}
              options={attachmentStages.map((value) => ({
                value,
                label: t(`attachments.stages.${value}`)
              }))}
            />
          </Field>
          <Field label={t("attachments.project")}>
            <AppCombobox
              value={projectId || "__none__"}
              onValueChange={(value) =>
                setProjectId(value === "__none__" ? "" : value)
              }
              options={[
                {
                  value: "__none__",
                  label: t("attachments.projectUnassigned")
                },
                ...projects.map((project) => ({
                  value: project.id,
                  label: project.name
                }))
              ]}
            />
          </Field>
        </div>
        <AttachmentDropZone onFiles={addFiles} />
        {items.length ? (
          <div className="space-y-2">
            {items.map((item, index) => {
              const Icon = fileTypeIcon(item.file.name.split(".").pop() ?? "");
              return (
                <div
                  key={`${item.file.name}:${item.file.lastModified}:${index}`}
                  className="rounded-lg border border-line bg-surface p-2.5"
                >
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-secondary" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-ink">
                      {item.file.name}
                    </span>
                    <span className="text-[10px] text-muted">
                      {formatFileSize(item.file.size)}
                    </span>
                    <Button
                      size="sm"
                      variant="icon"
                      className="h-7 w-7"
                      aria-label={t("common.removeSelection", {
                        name: item.file.name
                      })}
                      disabled={item.status === "uploading"}
                      onClick={() =>
                        setItems((current) =>
                          current.filter((entry) => entry !== item)
                        )
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                  {item.status !== "queued" ? (
                    <div className="mt-2">
                      <Progress value={item.progress} />
                    </div>
                  ) : null}
                  {item.error ? (
                    <p className="mt-1 text-[10px] text-danger">{item.error}</p>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}

function AttachmentDetailDialog({
  attachment,
  open,
  onOpenChange,
  projects
}: {
  attachment: Attachment | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projects: Array<{ id: string; name: string }>;
}) {
  const { t, i18n } = useTranslation(["planner", "common"]);
  const queryClient = useQueryClient();
  const [displayName, setDisplayName] = useState("");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [category, setCategory] = useState<AttachmentCategory>("research_materials");
  const [stage, setStage] = useState<AttachmentStage>("in_progress");
  const [projectId, setProjectId] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [versionNote, setVersionNote] = useState("");
  const [versionProgress, setVersionProgress] = useState(0);
  const [linkType, setLinkType] = useState<AttachmentResourceType>("task");
  const [linkId, setLinkId] = useState("");
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);

  const detailQuery = useQuery({
    queryKey: ["attachments", attachment?.id],
    queryFn: () => api.getAttachment(attachment!.id),
    enabled: Boolean(open && attachment?.id)
  });
  const tasksQuery = useQuery({
    queryKey: ["tasks", "attachment-link-options"],
    queryFn: () => api.listTasks({ scope: "active", limit: 500 }),
    enabled: linkDialogOpen
  });
  const goalsQuery = useQuery({
    queryKey: ["weekly-goals", "attachment-link-options"],
    queryFn: () => api.listWeeklyGoals({ status: "all" }),
    enabled: linkDialogOpen
  });
  const logsQuery = useQuery({
    queryKey: ["work-logs", "attachment-link-options"],
    queryFn: () => api.listWorkLogs({ limit: 500 }),
    enabled: linkDialogOpen
  });

  const current = detailQuery.data ?? attachment;
  useEffect(() => {
    if (!current) return;
    setDisplayName(current.display_name);
    setDescription(current.description);
    setNotes(current.notes);
    setCategory(current.category);
    setStage(current.stage);
    setProjectId(current.project_id ?? "");
  }, [current]);

  const saveMutation = useMutation({
    mutationFn: () =>
      api.updateAttachment(current!.id, {
        display_name: displayName,
        description,
        notes,
        category,
        stage,
        project_id: projectId || null
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["attachments"] });
      toast.success(t("attachments.updateSuccess"));
    },
    onError: () => toast.error(t("attachments.updateFailed"))
  });
  const versionMutation = useMutation({
    mutationFn: (file: File) =>
      api.addAttachmentVersion(
        current!.id,
        file,
        versionNote,
        setVersionProgress
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["attachments"] });
      setVersionNote("");
      setVersionProgress(0);
      toast.success(t("attachments.versionSuccess"));
    },
    onError: () => toast.error(t("attachments.uploadFailed"))
  });
  const deleteMutation = useMutation({
    mutationFn: () =>
      api.deleteAttachment(current!.id, Boolean(current!.links.length)),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["attachments"] });
      toast.success(t("attachments.deleteSuccess"));
      setDeleteOpen(false);
      onOpenChange(false);
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : t("attachments.deleteFailed")
      );
    }
  });
  const unlinkMutation = useMutation({
    mutationFn: (linkIdValue: string) =>
      api.removeAttachmentLink(current!.id, linkIdValue),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["attachments"] });
      toast.success(t("attachments.updateSuccess"));
    }
  });
  const linkMutation = useMutation({
    mutationFn: () =>
      api.addAttachmentLink(current!.id, linkType, linkId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["attachments"] });
      setLinkDialogOpen(false);
      setLinkId("");
    },
    onError: () => toast.error(t("attachments.updateFailed"))
  });

  if (!current) return null;

  const linkOptions =
    linkType === "task"
      ? (tasksQuery.data?.items ?? []).map((item) => ({
          value: item.id,
          label: item.title
        }))
      : linkType === "weekly_goal"
        ? (goalsQuery.data ?? []).map((item) => ({
            value: item.id,
            label: item.title
          }))
        : (logsQuery.data?.items ?? []).map((item) => ({
            value: item.id,
            label: item.title
          }));

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        title={t("attachments.details")}
        description={current.original_filename}
        className="sm:w-[min(96vw,900px)]"
        footer={
          <>
            <Button
              variant="destructive"
              icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
              onClick={() => setDeleteOpen(true)}
            >
              {t("attachments.delete")}
            </Button>
            <Button
              variant="secondary"
              loading={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              {t("common:actions.saveChanges")}
            </Button>
          </>
        }
      >
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("attachments.name")}>
                <Input
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                />
              </Field>
              <Field label={t("attachments.category")}>
                <AppSelect
                  value={category}
                  onValueChange={(value) =>
                    setCategory(value as AttachmentCategory)
                  }
                  options={attachmentCategories.map((value) => ({
                    value,
                    label: t(`attachments.categories.${value}`)
                  }))}
                />
              </Field>
              <Field label={t("attachments.stage")}>
                <AppSelect
                  value={stage}
                  onValueChange={(value) => setStage(value as AttachmentStage)}
                  options={attachmentStages.map((value) => ({
                    value,
                    label: t(`attachments.stages.${value}`)
                  }))}
                />
              </Field>
              <Field label={t("attachments.project")}>
                <AppCombobox
                  value={projectId || "__none__"}
                  onValueChange={(value) =>
                    setProjectId(value === "__none__" ? "" : value)
                  }
                  options={[
                    {
                      value: "__none__",
                      label: t("attachments.projectUnassigned")
                    },
                    ...projects.map((project) => ({
                      value: project.id,
                      label: project.name
                    }))
                  ]}
                />
              </Field>
            </div>
            <Field label={t("attachments.description")}>
              <Textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </Field>
            <Field label={t("attachments.notes")}>
              <Textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </Field>

            <section className="rounded-xl border border-line bg-sidebar/35 p-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[12px] font-semibold text-ink">
                  {t("attachments.versions")}
                </h3>
                <span className="text-[10px] text-muted">
                  {formatFileSize(current.size_bytes)}
                </span>
              </div>
              <div className="mt-2 space-y-1.5">
                {current.versions.map((version) => (
                  <div
                    key={version.id}
                    className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-2"
                  >
                    <FilePlus2 className="h-4 w-4 text-secondary" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[10px] font-medium text-ink">
                        v{version.version_number} · {version.original_filename}
                      </p>
                      <p className="mt-0.5 text-[9px] text-muted">
                        {formatLocalDate(
                          version.uploaded_at.slice(0, 10),
                          i18n.resolvedLanguage,
                          "short"
                        )}{" "}
                        · {version.version_note || "—"}
                      </p>
                    </div>
                    {version.is_current ? (
                      <span className="text-[9px] text-mint-strong">
                        {t("attachments.current")}
                      </span>
                    ) : null}
                    <a
                      href={api.attachmentDownloadUrl(
                        current.id,
                        version.id
                      )}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-surface-hover hover:text-primary"
                      aria-label={t("attachments.download")}
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                ))}
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
                <Input
                  value={versionNote}
                  onChange={(event) => setVersionNote(event.target.value)}
                  placeholder={t("attachments.versionNote")}
                />
                <label>
                  <span className="inline-flex h-control cursor-pointer items-center rounded-control border border-line bg-surface px-3 text-[11px] font-medium text-ink hover:bg-surface-hover">
                    {t("attachments.addVersion")}
                  </span>
                  <input
                    type="file"
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) versionMutation.mutate(file);
                      event.target.value = "";
                    }}
                  />
                </label>
              </div>
              {versionMutation.isPending || versionProgress > 0 ? (
                <div className="mt-2">
                  <Progress value={versionProgress} />
                </div>
              ) : null}
            </section>
          </div>

          <aside className="space-y-4">
            <a
              href={api.attachmentDownloadUrl(current.id)}
              className="flex h-control items-center justify-center gap-2 rounded-control border border-line bg-surface text-[12px] font-medium text-ink hover:bg-surface-hover"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {t("attachments.download")}
            </a>
            <dl className="space-y-2 rounded-xl border border-line bg-sidebar/35 p-3 text-[10px]">
              <div className="flex justify-between gap-2">
                <dt className="text-muted">{t("attachments.type")}</dt>
                <dd className="text-ink">
                  {current.extension || t("attachments.unknownType")}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">{t("attachments.size")}</dt>
                <dd className="text-ink">{formatFileSize(current.size_bytes)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">{t("attachments.updated")}</dt>
                <dd className="text-ink">{relativeTime(current.updated_at)}</dd>
              </div>
            </dl>
            <section className="rounded-xl border border-line bg-sidebar/35 p-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[12px] font-semibold text-ink">
                  {t("attachments.links")}
                </h3>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Link2 className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => setLinkDialogOpen(true)}
                >
                  {t("common:actions.add")}
                </Button>
              </div>
              {current.links.length ? (
                <div className="mt-2 space-y-1">
                  {current.links.map((link) => (
                    <div
                      key={link.id}
                      className="rounded-md border border-line bg-surface px-2 py-1.5"
                    >
                      <p className="text-[9px] uppercase tracking-[0.08em] text-muted">
                        {t(`attachments.resourceTypes.${link.resource_type}`)}
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-[10px] text-ink">
                          {link.title}
                        </span>
                        <Button
                          size="sm"
                          variant="icon"
                          className="h-7 w-7"
                          aria-label={t("attachments.detach")}
                          onClick={() => unlinkMutation.mutate(link.id)}
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-[10px] text-muted">
                  {t("attachments.noLinks")}
                </p>
              )}
            </section>
          </aside>
        </div>
      </Dialog>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={t("attachments.deleteTitle")}
        description={t("attachments.deleteDescription")}
        confirmLabel={t("attachments.delete")}
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
      >
        {current.links.length ? (
          <p className="rounded-lg border border-danger/20 bg-danger-soft p-3 text-[11px] leading-5 text-danger">
            {t("attachments.deleteLinked")}
          </p>
        ) : null}
      </ConfirmDialog>

      <Dialog
        open={linkDialogOpen}
        onOpenChange={setLinkDialogOpen}
        title={t("attachments.attachExisting")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setLinkDialogOpen(false)}>
              {t("common:actions.cancel")}
            </Button>
            <Button
              variant="primary"
              disabled={!linkId}
              loading={linkMutation.isPending}
              onClick={() => linkMutation.mutate()}
            >
              {t("common:actions.add")}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label={t("attachments.links")}>
            <AppSelect
              value={linkType}
              onValueChange={(value) => {
                setLinkType(value as AttachmentResourceType);
                setLinkId("");
              }}
              options={(["task", "weekly_goal", "work_log"] as const).map(
                (value) => ({
                  value,
                  label: t(`attachments.resourceTypes.${value}`)
                })
              )}
            />
          </Field>
          <Field label={t("attachments.name")}>
            <AppCombobox
              value={linkId || "__none__"}
              onValueChange={(value) =>
                setLinkId(value === "__none__" ? "" : value)
              }
              options={[
                { value: "__none__", label: t("common:controls.noResults") },
                ...linkOptions
              ]}
            />
          </Field>
        </div>
      </Dialog>
    </>
  );
}

export function AttachmentsPage() {
  const { t, i18n } = useTranslation(["planner", "common"]);
  const [view, setView] = useState<"list" | "grid">("list");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [projectId, setProjectId] = useState("");
  const [category, setCategory] = useState("all");
  const [stage, setStage] = useState("all");
  const [extension, setExtension] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [recentOpen, setRecentOpen] = useState(false);
  const [selected, setSelected] = useState<Attachment | null>(null);
  const projectsQuery = useQuery({
    queryKey: ["projects", "attachment-options"],
    queryFn: () =>
      api.listProjects({
        status: "all",
        limit: 200,
        sort: "name",
        order: "asc"
      })
  });
  const statisticsQuery = useQuery({
    queryKey: ["attachments", "statistics"],
    queryFn: api.attachmentStatistics
  });
  const attachmentsQuery = useQuery({
    queryKey: [
      "attachments",
      "list",
      deferredSearch,
      projectId,
      category,
      stage,
      extension
    ],
    queryFn: () =>
      api.listAttachments({
        q: deferredSearch,
        project_id: projectId,
        category,
        stage,
        extension,
        limit: 500
      })
  });
  const projects = projectsQuery.data?.items ?? [];
  const items = attachmentsQuery.data?.items ?? [];
  const statistics = statisticsQuery.data;
  const recentItems = items.filter((item) => Date.now() - Date.parse(item.created_at) < 7 * 86400000);
  const openCatalog = () => {
    setSearch("");
    setProjectId("");
    setCategory("all");
    setStage("all");
    setExtension("");
    const catalog = document.getElementById("attachment-catalog");
    catalog?.focus({ preventScroll: true });
    catalog?.scrollIntoView({ block: "start" });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("attachments.title")}
        actions={
          <Button
            variant="primary"
            icon={<Plus className="h-4 w-4" aria-hidden="true" />}
            onClick={() => setUploadOpen(true)}
          >
            {t("attachments.upload")}
          </Button>
        }
      />

      {statistics ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <PlannerStat
            label={t("attachments.totalFiles")}
            value={statistics.total_count}
            action={{ onClick: openCatalog }}
            icon={<Paperclip className="h-4 w-4" aria-hidden="true" />}
          />
          <PlannerStat
            label={t("attachments.totalSize")}
            value={formatFileSize(statistics.total_size_bytes)}
            action={{ onClick: openCatalog }}
          />
          <PlannerStat
            label={t("attachments.recentUpload")}
            value={recentItems.length}
            action={{ onClick: () => setRecentOpen(true), dialog: true }}
          />
          <PlannerStat
            label={t("attachments.storageStatus")}
            action={{ href: "/settings/storage" }}
            value={
              statistics.storage_available
                ? t("attachments.storageAvailable")
                : t("attachments.storageUnavailable")
            }
          />
        </div>
      ) : null}

      <Card
        id="attachment-catalog"
        tabIndex={-1}
        className="grid scroll-mt-4 gap-2 p-3 lg:grid-cols-[minmax(200px,1fr)_180px_170px_150px_120px_auto]"
      >
        <AppSearchInput
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onClear={() => setSearch("")}
          placeholder={t("attachments.searchPlaceholder")}
        />
        <AppCombobox
          value={projectId || "__all__"}
          placeholder={t("attachments.selectProject")}
          onValueChange={(value) =>
            setProjectId(value === "__all__" ? "" : value)
          }
          options={[
            { value: "__all__", label: t("attachments.allProjects") },
            ...projects.map((project) => ({
              value: project.id,
              label: project.name
            }))
          ]}
        />
        <AppSelect
          value={category}
          placeholder={t("attachments.selectCategory")}
          placeholderValue="all"
          onValueChange={setCategory}
          options={[
            { value: "all", label: t("attachments.allCategories") },
            ...attachmentCategories.map((value) => ({
              value,
              label: t(`attachments.categories.${value}`)
            }))
          ]}
        />
        <AppSelect
          value={stage}
          placeholder={t("attachments.selectStage")}
          placeholderValue="all"
          onValueChange={setStage}
          options={[
            { value: "all", label: t("attachments.allStages") },
            ...attachmentStages.map((value) => ({
              value,
              label: t(`attachments.stages.${value}`)
            }))
          ]}
        />
        <Input
          value={extension}
          onChange={(event) => setExtension(event.target.value)}
          placeholder={t("attachments.allTypes")}
        />
        <AppSegmentedControl
          value={view}
          onValueChange={setView}
          compact
          options={[
            {
              value: "list",
              label: t("attachments.listView"),
              icon: List
            },
            {
              value: "grid",
              label: t("attachments.gridView"),
              icon: Grid2X2
            }
          ]}
        />
      </Card>

      {attachmentsQuery.isError ? (
        <ErrorState
          description={t("common:errors.loadAttachments")}
          onRetry={() => attachmentsQuery.refetch()}
        />
      ) : attachmentsQuery.isLoading ? (
        <Skeleton className="h-72" />
      ) : items.length ? (
        view === "list" ? (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-sidebar/60 text-[15px] text-ink">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      {t("attachments.name")}
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      {t("attachments.category")}
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      {t("attachments.stage")}
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      {t("attachments.project")}
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      {t("attachments.size")}
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      {t("attachments.updated")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((attachment) => {
                    const Icon = fileTypeIcon(attachment.extension);
                    return (
                      <tr
                        key={attachment.id}
                        className="cursor-pointer border-t border-line hover:bg-surface-hover"
                        onClick={() => setSelected(attachment)}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <Icon className="h-4 w-4 text-secondary" aria-hidden="true" />
                            <span className="max-w-[330px] truncate font-medium text-ink">
                              {attachment.display_name}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-secondary">
                          {t(`attachments.categories.${attachment.category}`)}
                        </td>
                        <td className="px-4 py-3 text-secondary">
                          {t(`attachments.stages.${attachment.stage}`)}
                        </td>
                        <td className="px-4 py-3 text-secondary">
                          {attachment.project_name || "—"}
                        </td>
                        <td className="px-4 py-3 text-secondary">
                          {formatFileSize(attachment.size_bytes)}
                        </td>
                        <td className="px-4 py-3 text-secondary">
                          {relativeTime(attachment.updated_at)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {items.map((attachment) => {
              const Icon = fileTypeIcon(attachment.extension);
              return (
                <button
                  type="button"
                  key={attachment.id}
                  className="rounded-card border border-line bg-surface p-4 text-left shadow-card transition hover:border-primary/25"
                  onClick={() => setSelected(attachment)}
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <p className="mt-3 truncate text-[12px] font-semibold text-ink">
                    {attachment.display_name}
                  </p>
                  <p className="mt-1 truncate text-[10px] text-muted">
                    {attachment.project_name || "—"} ·{" "}
                    {formatFileSize(attachment.size_bytes)}
                  </p>
                  <div className="mt-3 border-t border-line pt-2 text-[9px] text-muted">
                    {t(`attachments.categories.${attachment.category}`)} ·{" "}
                    {formatLocalDate(
                      attachment.created_at.slice(0, 10),
                      i18n.resolvedLanguage,
                      "short"
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )
      ) : (
        <EmptyState
          icon={<Paperclip className="h-5 w-5" aria-hidden="true" />}
          title={t("attachments.empty")}
        />
      )}

      {recentOpen && (
        <MetricDetailsDialog
          details={{
            title: t("attachments.recentUpload"),
            rows: attachmentsQuery.isLoading ? undefined : recentItems.map((item) => ({
              id: item.id,
              title: item.display_name,
              detail: formatFileSize(item.size_bytes)
            }))
          }}
          failed={attachmentsQuery.isError}
          onRetry={() => void attachmentsQuery.refetch()}
          onClose={() => setRecentOpen(false)}
        />
      )}
      <UploadDialog open={uploadOpen} onOpenChange={setUploadOpen} />
      <AttachmentDetailDialog
        attachment={selected}
        open={Boolean(selected)}
        onOpenChange={(open) => !open && setSelected(null)}
        projects={projects}
      />
    </div>
  );
}
