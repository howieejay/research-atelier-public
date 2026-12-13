import { NotebookPen, Pencil, Plus, Trash2 } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { AppSearchInput } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { AppToast } from "@/components/ui/toast";
import { NoteDialog } from "@/features/notes/note-dialog";
import { api } from "@/lib/api";
import type { ResearchNote } from "@/lib/types";
import { formatLocalDate } from "@/lib/utils";

const pageSize = 24;

export function NotesPage() {
  const { t, i18n } = useTranslation(["planner", "common"]);
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [editor, setEditor] = useState<ResearchNote | "new" | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ResearchNote | null>(null);
  const [params, setParams] = useSearchParams();
  const linkedId = params.get("note");
  const linkedNote = useQuery({
    queryKey: ["notes", "detail", linkedId],
    queryFn: () => api.getNote(linkedId!),
    enabled: Boolean(linkedId)
  });
  const closeLinkedNote = () => {
    const nextParams = new URLSearchParams(params);
    nextParams.delete("note");
    setParams(nextParams, { replace: true });
  };
  const query = useDeferredValue(search);
  const notes = useQuery({
    queryKey: ["notes", query, offset],
    queryFn: () => api.listNotes(query, pageSize, offset)
  });
  const remove = useMutation({
    mutationFn: api.deleteNote,
    onSuccess: async () => {
      if (notes.data?.items.length === 1 && offset) setOffset(Math.max(0, offset - pageSize));
      setDeleteTarget(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["notes"] }),
        queryClient.invalidateQueries({ queryKey: ["research-heatmap"] }),
        queryClient.invalidateQueries({ queryKey: ["search"] })
      ]);
      AppToast.success(t("quickNotes.deleted"));
    },
    onError: () => AppToast.error(t("quickNotes.deleteFailed"))
  });
  const records = notes.data?.items;
  const total = notes.data?.total ?? 0;

  return (
    <div className="space-y-5">
      <div>
        <PageHeader title={t("quickNotes.heading")} />
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          <AppSearchInput containerClassName="min-w-0 max-w-md flex-1" className="min-h-11 sm:min-h-0" value={search} maxLength={200}
            placeholder={t("quickNotes.searchPlaceholder")} aria-label={t("quickNotes.search")}
            onChange={(event) => { setSearch(event.target.value); setOffset(0); }}
            onClear={() => { setSearch(""); setOffset(0); }} />
          <Button variant="primary" className="min-h-11 px-2 sm:min-h-0 sm:px-3.5"
            icon={<Plus className="h-4 w-4" aria-hidden="true" />} onClick={() => setEditor("new")}>
            {t("quickNotes.new")}
          </Button>
        </div>
      </div>
      {notes.isError ? <ErrorState description={t("quickNotes.loadFailed")} onRetry={() => notes.refetch()} /> :
        notes.isLoading ? <Skeleton className="h-44" /> :
        records?.length ? (
          <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
            {records.map((note) => (
              <Card key={note.id} className="min-w-0 p-4">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap gap-x-2 text-xs text-secondary">
                      <time dateTime={note.note_date}>
                        {formatLocalDate(note.note_date, i18n.resolvedLanguage, "short")}
                      </time>
                      {note.research_field && <span className="break-all text-primary">{note.research_field}</span>}
                    </p>
                    {note.title && <h2 className="mt-1 break-words text-sm font-semibold text-ink">{note.title}</h2>}
                  </div>
                  <Button variant="icon" size="sm" className="w-8" aria-label={t("quickNotes.edit")} onClick={() => setEditor(note)}>
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button variant="icon" size="sm" className="w-8" aria-label={t("common:actions.delete")} onClick={() => setDeleteTarget(note)}>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
                <p className="mt-2 line-clamp-6 whitespace-pre-wrap break-words text-sm leading-6 text-ink">{note.content}</p>
              </Card>
            ))}
          </div>
        ) : <EmptyState icon={<NotebookPen className="h-5 w-5" />} title={t(query ? "quickNotes.noResults" : "quickNotes.empty")} />}
      {total > pageSize && (
        <div className="flex items-center justify-end gap-2">
          <Button size="sm" disabled={!offset} onClick={() => setOffset(offset - pageSize)}>{t("quickNotes.previous")}</Button>
          <Button size="sm" disabled={offset + pageSize >= total} onClick={() => setOffset(offset + pageSize)}>{t("quickNotes.next")}</Button>
        </div>
      )}
      {linkedId && (linkedNote.isError ?
        <ErrorState description={t("quickNotes.loadFailed")} onRetry={closeLinkedNote} /> :
        linkedNote.data && <NoteDialog key={linkedId} note={linkedNote.data} onClose={closeLinkedNote} />)}
      <NoteDialog open={editor === "new"} onClose={() => setEditor(null)} />
      {editor && editor !== "new" && <NoteDialog key={editor.id} note={editor} onClose={() => setEditor(null)} />}
      <ConfirmDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && !remove.isPending && setDeleteTarget(null)}
        title={t("quickNotes.delete")} description={deleteTarget?.title || t("quickNotes.deleteConfirm")}
        confirmLabel={t("common:actions.delete")} destructive loading={remove.isPending}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)} />
    </div>
  );
}
