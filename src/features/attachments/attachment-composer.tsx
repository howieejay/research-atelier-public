import {
  Check,
  FilePlus2,
  Link2,
  LoaderCircle,
  Paperclip,
  Trash2
} from "lucide-react";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { AppToast as toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/feedback";
import { Progress } from "@/components/ui/progress";
import { api } from "@/lib/api";
import type {
  Attachment,
  AttachmentResourceType
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { AttachmentDropZone } from "@/features/attachments/attachment-drop-zone";
import {
  fileTypeIcon,
  formatFileSize
} from "@/features/attachments/attachment-utils";

interface UploadState {
  name: string;
  progress: number;
  status: "uploading" | "failed";
}

export function AttachmentComposer({
  resourceType,
  resourceId,
  projectId,
  pendingFiles,
  onPendingFilesChange,
  pendingAttachmentIds,
  onPendingAttachmentIdsChange,
  compact = false
}: {
  resourceType: AttachmentResourceType;
  resourceId?: string | null;
  projectId?: string | null;
  pendingFiles?: File[];
  onPendingFilesChange?: (files: File[]) => void;
  pendingAttachmentIds?: string[];
  onPendingAttachmentIdsChange?: (ids: string[]) => void;
  compact?: boolean;
}) {
  const { t } = useTranslation("planner");
  const { t: commonT } = useTranslation();
  const queryClient = useQueryClient();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [uploads, setUploads] = useState<Record<string, UploadState>>({});
  const files = pendingFiles ?? [];
  const stagedIds = pendingAttachmentIds ?? [];

  const linkedQuery = useQuery({
    queryKey: ["attachments", resourceType, resourceId],
    queryFn: () =>
      api.listAttachments({
        resource_type: resourceType,
        resource_id: resourceId ?? undefined,
        limit: 200
      }),
    enabled: Boolean(resourceId)
  });
  const allQuery = useQuery({
    queryKey: ["attachments", "picker"],
    queryFn: () => api.listAttachments({ limit: 500 }),
    enabled: pickerOpen || stagedIds.length > 0
  });

  const uploadMutation = useMutation({
    mutationFn: async (selected: File[]) => {
      if (!resourceId) return;
      for (const file of selected) {
        setUploads((current) => ({
          ...current,
          [file.name]: { name: file.name, progress: 0, status: "uploading" }
        }));
        try {
          await api.uploadAttachment(
            file,
            {
              project_id: projectId ?? undefined,
              resource_type: resourceType,
              resource_id: resourceId
            },
            (progress) =>
              setUploads((current) => ({
                ...current,
                [file.name]: {
                  name: file.name,
                  progress,
                  status: "uploading"
                }
              }))
          );
          setUploads((current) => {
            const next = { ...current };
            delete next[file.name];
            return next;
          });
        } catch (error) {
          setUploads((current) => ({
            ...current,
            [file.name]: { name: file.name, progress: 0, status: "failed" }
          }));
          throw error;
        }
      }
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["attachments"] }),
        queryClient.invalidateQueries({ queryKey: ["planner"] })
      ]);
      toast.success(t("attachments.uploadSuccess"));
    },
    onError: () => toast.error(t("attachments.uploadFailed"))
  });

  const linkMutation = useMutation({
    mutationFn: (attachment: Attachment) => {
      if (!resourceId) {
        onPendingAttachmentIdsChange?.([
          ...stagedIds,
          attachment.id
        ]);
        return Promise.resolve(null);
      }
      return api
        .addAttachmentLink(attachment.id, resourceType, resourceId)
        .then(() => null);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["attachments"] });
      setPickerOpen(false);
    },
    onError: () => toast.error(t("attachments.updateFailed"))
  });

  const unlinkMutation = useMutation({
    mutationFn: ({ attachmentId, linkId }: { attachmentId: string; linkId: string }) =>
      api.removeAttachmentLink(attachmentId, linkId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["attachments"] });
      toast.success(t("attachments.updateSuccess"));
    },
    onError: () => toast.error(t("attachments.updateFailed"))
  });

  const handleFiles = (selected: File[]) => {
    if (!selected.length) return;
    if (resourceId) {
      uploadMutation.mutate(selected);
    } else {
      onPendingFilesChange?.([...files, ...selected]);
    }
  };

  const linked = linkedQuery.data?.items ?? [];
  const allItems = allQuery.data?.items ?? [];
  const staged = allItems.filter((item) => stagedIds.includes(item.id));
  const uploadItems = Object.values(uploads);

  return (
    <section
      className={cn(
        "rounded-xl border border-line bg-sidebar/40",
        compact ? "p-2.5" : "p-3"
      )}
      aria-label={t("common.optionalAttachments")}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="flex items-center gap-2">
          <Paperclip className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-ink">
            {t("common.optionalAttachments")}
          </h3>
        </div>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="min-h-9 text-[13px]"
          icon={<Link2 className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => setPickerOpen(true)}
        >
          {t("common.chooseExisting")}
        </Button>
      </div>

      <div className="mt-2"><AttachmentDropZone onFiles={handleFiles} /></div>

      {files.length ? (
        <div className="mt-3 space-y-1.5">
          <p className="text-[13px] font-medium text-secondary">
            {t("common.selectedFiles")}
          </p>
          {files.map((file) => {
            const Icon = fileTypeIcon(file.name.split(".").pop() ?? "");
            return (
              <div
                key={`${file.name}:${file.lastModified}`}
                className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-2"
              >
                <Icon className="h-4 w-4 shrink-0 text-secondary" aria-hidden="true" />
                <span className="min-w-0 flex-1 break-words text-[13px] text-ink">
                  {file.name}
                </span>
                <span className="shrink-0 text-xs text-secondary">
                  {formatFileSize(file.size)}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="icon"
                  className="h-7 w-7"
                  aria-label={t("common.removeSelection", { name: file.name })}
                  onClick={() =>
                    onPendingFilesChange?.(
                      files.filter((item) => item !== file)
                    )
                  }
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            );
          })}
        </div>
      ) : null}

      {uploadItems.length ? (
        <div className="mt-3 space-y-2">
          {uploadItems.map((upload) => (
            <div key={upload.name} className="rounded-lg border border-line bg-surface p-2.5">
              <div className="flex items-center gap-2">
                {upload.status === "uploading" ? (
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
                ) : (
                  <FilePlus2 className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
                )}
                <span className="min-w-0 flex-1 break-words text-[13px] text-secondary">
                  {t("common.uploading", { name: upload.name })}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-secondary">
                  {upload.progress}%
                </span>
              </div>
              <div className="mt-2">
                <Progress value={upload.progress} />
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {(linked.length > 0 || staged.length > 0) ? (
        <div className="mt-3 space-y-1.5">
          <p className="text-[13px] font-medium text-secondary">
            {t("common.linkedAttachments")}
          </p>
          {[...linked, ...staged].map((attachment) => {
            const Icon = fileTypeIcon(attachment.extension);
            const link = attachment.links.find(
              (item) =>
                item.resource_type === resourceType &&
                item.resource_id === resourceId
            );
            return (
              <div
                key={attachment.id}
                className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-2"
              >
                <Icon className="h-4 w-4 shrink-0 text-secondary" aria-hidden="true" />
                <a
                  href={api.attachmentDownloadUrl(attachment.id)}
                  className="min-w-0 flex-1 break-words text-[13px] text-ink hover:text-primary"
                >
                  {attachment.display_name}
                </a>
                <span className="shrink-0 text-xs text-secondary">
                  {formatFileSize(attachment.size_bytes)}
                </span>
                {link ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="icon"
                    className="h-7 w-7"
                    disabled={unlinkMutation.isPending}
                    aria-label={t("attachments.detach")}
                    onClick={() =>
                      unlinkMutation.mutate({
                        attachmentId: attachment.id,
                        linkId: link.id
                      })
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      onPendingAttachmentIdsChange?.(
                        stagedIds.filter((id) => id !== attachment.id)
                      )
                    }
                  >
                    {commonT("actions.remove")}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      ) : null}

      <Dialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        title={t("attachments.chooseExistingTitle")}
        size="lg"
      >
        {allQuery.isLoading ? (
          <p className="py-8 text-center text-[13px] text-secondary">
            {commonT("states.loading")}
          </p>
        ) : allItems.filter(
          (item) =>
            !linked.some((linkedItem) => linkedItem.id === item.id) &&
            !stagedIds.includes(item.id)
        ).length ? (
          <div className="space-y-2">
            {allItems
              .filter(
                (item) =>
                  !linked.some((linkedItem) => linkedItem.id === item.id) &&
                  !stagedIds.includes(item.id)
              )
              .map((attachment) => {
                const Icon = fileTypeIcon(attachment.extension);
                return (
                  <button
                    key={attachment.id}
                    type="button"
                    disabled={linkMutation.isPending}
                    onClick={() => linkMutation.mutate(attachment)}
                    className="flex w-full items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 text-left transition hover:border-primary/30 hover:bg-surface-hover"
                  >
                    <Icon className="h-4 w-4 text-secondary" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-secondary">
                        {attachment.display_name}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-secondary">
                        {attachment.project_name || t("attachments.projectUnassigned")} ·{" "}
                        {t(`attachments.categories.${attachment.category}`)}
                      </span>
                    </span>
                    <Check className="h-4 w-4 text-muted" aria-hidden="true" />
                  </button>
                );
              })}
          </div>
        ) : (
          <EmptyState
            compact
            icon={<Paperclip className="h-5 w-5" aria-hidden="true" />}
            title={t("attachments.noExisting")}
          />
        )}
      </Dialog>
    </section>
  );
}
