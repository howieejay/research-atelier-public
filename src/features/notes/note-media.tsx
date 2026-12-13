import { Paperclip, Play, X } from "lucide-react";
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { AppToast } from "@/components/ui/toast";
import { formatFileSize } from "@/features/attachments/attachment-utils";
import { NoteRecorder } from "@/features/notes/note-recorder";
import { api } from "@/lib/api";
import type { Attachment } from "@/lib/types";

function AudioPreview({ clip, name }: { clip: Blob; name: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(clip);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [clip]);

  return url ? <audio className="h-10 w-full" controls preload="metadata" src={url} aria-label={name} /> : null;
}

function SavedAudio({ attachment }: { attachment: Attachment }) {
  const { t } = useTranslation("planner");
  const audio = useMutation({
    mutationFn: async () => {
      const response = await fetch(api.attachmentDownloadUrl(attachment.id));
      if (!response.ok) throw new Error("Could not load audio attachment");
      return new Blob([await response.blob()], { type: attachment.mime_type });
    }
  });

  return audio.data ? <AudioPreview clip={audio.data} name={attachment.display_name} /> : (
    <div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="px-1 text-[13px]"
        loading={audio.isPending}
        icon={<Play className="h-4 w-4" aria-hidden="true" />}
        onClick={() => audio.mutate()}
      >
        {t("quickNotes.media.preview")}
      </Button>
      {audio.isError && <p className="text-[13px] text-danger" role="alert">{t("quickNotes.media.previewFailed")}</p>}
    </div>
  );
}

export function NoteMedia({
  noteId,
  files,
  setFiles,
  disabled,
  onRecordingChange,
  uploadingFile,
  uploadFailed
}: {
  noteId?: string;
  files: File[];
  setFiles: Dispatch<SetStateAction<File[]>>;
  disabled: boolean;
  onRecordingChange: (busy: boolean) => void;
  uploadingFile: string;
  uploadFailed: boolean;
}) {
  const { t } = useTranslation("planner");
  const input = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const attachments = useQuery({
    queryKey: ["attachments", "note", noteId],
    queryFn: () => api.listAttachments({ resource_type: "note", resource_id: noteId, limit: 200 }),
    enabled: Boolean(noteId)
  });
  const unlink = useMutation({
    mutationFn: ({ id, linkId }: { id: string; linkId: string }) => api.removeAttachmentLink(id, linkId),
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: ["attachments"] }),
    onError: () => AppToast.error(t("attachments.updateFailed"))
  });
  const addRecording = (file: File) => setFiles((current) => [...current, file]);

  return (
    <section aria-label={t("quickNotes.media.label")} className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <NoteRecorder disabled={disabled} onBusyChange={onRecordingChange} onRecorded={addRecording} />
        <Button
          type="button"
          variant="outline"
          className="min-h-11 sm:[@media(pointer:fine)]:min-h-9"
          disabled={disabled}
          icon={<Paperclip className="h-4 w-4" aria-hidden="true" />}
          onClick={() => input.current?.click()}
        >
          {t("quickNotes.media.upload")}
        </Button>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          disabled={disabled}
          aria-label={t("quickNotes.media.upload")}
          onChange={(event) => {
            const picked = Array.from(event.currentTarget.files ?? []);
            setFiles((current) => [...current, ...picked]);
            event.currentTarget.value = "";
          }}
        />
      </div>
      {uploadingFile && <p role="status" className="break-words text-[13px] text-secondary">{t("common.uploading", { name: uploadingFile })}</p>}
      {uploadFailed && <p role="alert" className="text-[13px] text-danger">{t("quickNotes.media.uploadRetry")}</p>}
      {files.length > 0 && !uploadingFile && !uploadFailed && (
        <p className="text-[13px] text-secondary">{t("quickNotes.media.pending")}</p>
      )}
      {attachments.isFetching && !attachments.data && (
        <p className="text-[13px] text-secondary" role="status">{t("quickNotes.media.loading")}</p>
      )}
      {attachments.isError && (
        <Button type="button" variant="ghost" onClick={() => void attachments.refetch()}>
          {t("quickNotes.media.loadFailed")}
        </Button>
      )}
      {files.map((file, index) => (
        <div key={`${file.name}:${file.lastModified}:${index}`} className="space-y-1 rounded-control border border-line bg-surface px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 break-words text-[13px] text-ink">{file.name}</span>
            <span className="shrink-0 text-xs text-secondary">{formatFileSize(file.size)}</span>
            <Button
              type="button"
              variant="icon"
              size="sm"
              className="w-8"
              disabled={disabled}
              aria-label={t("common.removeSelection", { name: file.name })}
              onClick={() => setFiles((current) => current.filter((entry) => entry !== file))}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
          {file.type.startsWith("audio/") && <AudioPreview clip={file} name={file.name} />}
        </div>
      ))}
      {attachments.data?.items.map((attachment) => {
        const link = attachment.links.find((item) => item.resource_type === "note" && item.resource_id === noteId);
        return (
          <div key={attachment.id} className="space-y-1 rounded-control border border-line bg-surface px-3 py-2">
            <div className="flex items-center gap-2">
              <a
                href={api.attachmentDownloadUrl(attachment.id)}
                className="min-w-0 flex-1 break-words rounded-control text-[13px] text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                {attachment.display_name}
              </a>
              <span className="shrink-0 text-xs text-secondary">{formatFileSize(attachment.size_bytes)}</span>
              {link && (
                <Button
                  type="button"
                  variant="icon"
                  size="sm"
                  className="w-8"
                  disabled={disabled || unlink.isPending}
                  aria-label={t("quickNotes.media.detach", { name: attachment.display_name })}
                  onClick={() => unlink.mutate({ id: attachment.id, linkId: link.id })}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              )}
            </div>
            {attachment.mime_type?.startsWith("audio/") && <SavedAudio attachment={attachment} />}
          </div>
        );
      })}
    </section>
  );
}
