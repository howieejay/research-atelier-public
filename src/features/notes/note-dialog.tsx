import { ArrowRight, ChevronRight } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { AppDatePicker } from "@/components/ui/date-picker";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/form";
import { Input, Textarea } from "@/components/ui/input";
import { AppToast } from "@/components/ui/toast";
import { NoteMedia } from "@/features/notes/note-media";
import { api } from "@/lib/api";
import type { NoteWrite, ResearchNote } from "@/lib/types";
import { formatLocalDate, toIsoDate } from "@/lib/utils";

const contentLimit = 50000;
const promptKeys = ["observation", "reading", "question"] as const;

function initialValues(note?: ResearchNote): NoteWrite {
  return {
    content: note?.content ?? "",
    title: note?.title ?? "",
    note_date: note?.note_date ?? "",
    research_field: note?.research_field ?? null
  };
}

export function NoteDialog({
  note,
  open = true,
  showNotesLink = false,
  onClose,
  onCloseAutoFocus
}: {
  note?: ResearchNote;
  open?: boolean;
  showNotesLink?: boolean;
  onClose: () => void;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const { t, i18n } = useTranslation(["planner", "common"]);
  const formId = useId();
  const contentId = formId + "-content";
  const bodyInput = useRef<HTMLTextAreaElement>(null);
  const queryClient = useQueryClient();
  const [values, setValues] = useState(() => initialValues(note));
  const [savedDraft, setSavedDraft] = useState<ResearchNote>();
  const [files, setFiles] = useState<File[]>([]);
  const [recordingBusy, setRecordingBusy] = useState(false);
  const [uploadingFile, setUploadingFile] = useState("");
  const [uploadFailed, setUploadFailed] = useState(false);
  const selectedDate = values.note_date || toIsoDate(new Date());
  const prompts = promptKeys.map((key) => ({
    key,
    label: t("quickNotes.prompts." + key + ".label"),
    starter: t("quickNotes.prompts." + key + ".starter")
  }));
  const hasBody = values.content.split("\n").some((line) => {
    const text = line.trim();
    return text && (note || !prompts.some(({ starter }) => starter === text));
  });
  const canSave = (hasBody || Boolean(values.title.trim() || savedDraft?.title) || files.length > 0) && !recordingBusy;
  const activeNote = note ?? savedDraft;
  const save = useMutation({
    mutationFn: async (payload: NoteWrite) => {
      setUploadFailed(false);
      const saved = activeNote
        ? await api.updateNote(activeNote.id, payload)
        : await api.createNote(payload);
      if (!note) setSavedDraft(saved);
      try {
        for (const file of files) {
          setUploadingFile(file.name);
          await api.uploadAttachment(file, { resource_type: "note", resource_id: saved.id });
          setFiles((current) => current.filter((entry) => entry !== file));
        }
        return true;
      } catch {
        setUploadFailed(true);
        return false;
      } finally {
        setUploadingFile("");
      }
    },
    onSuccess: async (complete) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["notes"] }),
        queryClient.invalidateQueries({ queryKey: ["research-heatmap"] }),
        queryClient.invalidateQueries({ queryKey: ["search"] }),
        queryClient.invalidateQueries({ queryKey: ["attachments"] })
      ]);
      if (!complete) return;
      AppToast.success(t("quickNotes.saved"));
      if (!note) {
        setSavedDraft(undefined);
        setValues(initialValues());
      }
      onClose();
    },
    onError: () => AppToast.error(t("quickNotes.saveFailed"))
  });
  const preventClose = save.isPending || recordingBusy;

  const addPrompt = (starter: string) => {
    setValues((current) => {
      const body = current.content.trimEnd();
      if (body.endsWith(starter)) return current;
      const content = (body.trim() ? body + "\n\n" : "") + starter + " ";
      return content.length <= contentLimit ? { ...current, content } : current;
    });
    requestAnimationFrame(() => {
      const textarea = bodyInput.current;
      if (!textarea) return;
      textarea.focus({ preventScroll: true });
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    });
  };

  const metadata = (
    <div className="space-y-3">
      <Field label={t("quickNotes.title")} htmlFor={formId + "-title"}>
        <Input id={formId + "-title"} maxLength={240} value={values.title}
          disabled={save.isPending}
          onChange={(event) => setValues({ ...values, title: event.target.value })} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("quickNotes.date")} htmlFor={formId + "-date"} required>
          <AppDatePicker id={formId + "-date"} value={selectedDate}
            disabled={save.isPending}
            onChange={(note_date) => setValues({ ...values, note_date })} />
        </Field>
        <Field label={t("quickNotes.field")} htmlFor={formId + "-field"}>
          <Input id={formId + "-field"} maxLength={120} value={values.research_field ?? ""}
            disabled={save.isPending}
            onChange={(event) => setValues({ ...values, research_field: event.target.value })} />
        </Field>
      </div>
    </div>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => !nextOpen && !preventClose && onClose()}
      title={t(note ? "quickNotes.edit" : "quickNotes.new")}
      className="max-h-[88dvh]"
      headerClassName="items-center py-2"
      bodyClassName="pb-1 pt-3"
      footerClassName="py-2"
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        bodyInput.current?.focus({ preventScroll: true });
      }}
      onCloseAutoFocus={onCloseAutoFocus}
      footer={
        <>
          {showNotesLink ? (
            <Link
              to="/notes"
              className="mr-auto inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-sm font-medium text-primary hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring sm:[@media(pointer:fine)]:min-h-9"
              aria-disabled={preventClose}
              onClick={(event) => {
                if (preventClose) event.preventDefault();
                else onClose();
              }}
            >
              {t("quickNotes.viewAll")}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : (
            <Button variant="ghost" className="min-h-11 sm:[@media(pointer:fine)]:min-h-9" disabled={preventClose} onClick={onClose}>
              {t("common:actions.cancel")}
            </Button>
          )}
          <Button
            className="min-h-11 sm:[@media(pointer:fine)]:min-h-9"
            variant="primary"
            type="submit"
            form={formId}
            aria-keyshortcuts="Control+Enter Meta+Enter"
            disabled={!canSave}
            loading={save.isPending}
          >
            {t("common:actions.save")}
          </Button>
        </>
      }
    >
      <form id={formId} className="space-y-2.5" onSubmit={(event) => {
        event.preventDefault();
        if (canSave && !save.isPending) {
          const firstFile = files[0];
          const fallbackTitle = savedDraft?.title || (firstFile?.type.startsWith("audio/")
            ? t("quickNotes.media.audioNote")
            : firstFile?.name.slice(0, 240) ?? "");
          save.mutate({
            ...values,
            title: values.title.trim() || (hasBody ? "" : fallbackTitle),
            content: hasBody ? values.content : "",
            note_date: selectedDate,
            research_field: values.research_field?.trim() || null
          });
        }
      }}>
        <div>
          {note && (
            <label htmlFor={contentId} className="mb-1.5 block text-sm font-medium text-ink">
              {t("quickNotes.content")}
            </label>
          )}
          <Textarea
            id={contentId}
            aria-label={note ? undefined : t("quickNotes.content")}
            className="block min-h-28 bg-subtle/45 text-base sm:text-sm"
            placeholder={t("quickNotes.placeholder")}
            value={values.content}
            maxLength={contentLimit}
            readOnly={save.isPending}
            ref={bodyInput}
            onChange={(event) => setValues({ ...values, content: event.target.value })}
            onKeyDown={(event) => {
              if (!event.nativeEvent.isComposing && event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
          />
        </div>
        <NoteMedia
          noteId={activeNote?.id}
          files={files}
          setFiles={setFiles}
          disabled={save.isPending}
          onRecordingChange={setRecordingBusy}
          uploadingFile={uploadingFile}
          uploadFailed={uploadFailed}
        />
        {note ? metadata : (
          <>
            <div className="flex flex-wrap gap-2">
              {prompts.map(({ key, label, starter }) => (
                <Button
                  key={key}
                  type="button"
                  size="sm"
                  className="min-h-11 border-mint/20 bg-mint-soft text-mint-strong hover:border-mint/45 hover:bg-mint/15 sm:[@media(pointer:fine)]:min-h-8"
                  disabled={save.isPending}
                  onClick={() => addPrompt(starter)}
                >
                  {label}
                </Button>
              ))}
            </div>
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-control text-sm text-secondary marker:hidden hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring sm:[@media(pointer:fine)]:min-h-8 [&::-webkit-details-marker]:hidden">
                <ChevronRight className="h-4 w-4 shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none" aria-hidden="true" />
                <time dateTime={selectedDate}>{formatLocalDate(selectedDate, i18n.resolvedLanguage, "short")}</time>
                <span aria-hidden="true">·</span>
                <span>{t("quickNotes.details")}</span>
              </summary>
              {metadata}
            </details>
          </>
        )}
      </form>
    </Dialog>
  );
}

