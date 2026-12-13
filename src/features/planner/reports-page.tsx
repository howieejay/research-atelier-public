import {
  CheckCircle2,
  Download,
  FileText,
  History,
  Paperclip,
  Plus,
  Trash2,
  TriangleAlert
} from "lucide-react";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { AppToast as toast } from "@/components/ui/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AppSegmentedControl } from "@/components/ui/button-group";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { AppDatePicker } from "@/components/ui/date-picker";
import { Dialog } from "@/components/ui/dialog";
import { AppAlert, EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Field } from "@/components/ui/form";
import { Input, Textarea } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { AttachmentComposer } from "@/features/attachments/attachment-composer";
import { api } from "@/lib/api";
import type { ReportStatus, ReportType, WorkReport } from "@/lib/types";
import { formatLocalDate, relativeTime, toIsoDate } from "@/lib/utils";

const statusTone: Record<ReportStatus, "gray" | "blue" | "mint" | "purple"> = {
  draft: "gray",
  reviewed: "blue",
  confirmed: "mint",
  archived: "purple"
};

function ReportDetailDialog({
  report,
  open,
  onOpenChange,
  onDeleteDraft
}: {
  report: WorkReport | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleteDraft: (report: WorkReport) => void;
}) {
  const { t, i18n } = useTranslation(["planner", "common"]);
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [notes, setNotes] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const versionsQuery = useQuery({
    queryKey: ["work-report", report?.id, "versions"],
    queryFn: () => api.workReportVersions(report!.id),
    enabled: Boolean(open && report?.id)
  });

  useEffect(() => {
    if (!report) return;
    setTitle(report.title);
    setBody(report.body_markdown);
    setNotes(report.notes);
  }, [report]);

  const saveMutation = useMutation({
    mutationFn: () =>
      api.updateWorkReport(report!.id, {
        title,
        body_markdown: body,
        notes
      }),
    onSuccess: async (saved) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["work-reports"] }),
        queryClient.invalidateQueries({ queryKey: ["work-report", saved.id] }),
        queryClient.invalidateQueries({ queryKey: ["planner"] })
      ]);
      toast.success(t("reports.saved"));
    },
    onError: () => toast.error(t("reports.saveFailed"))
  });
  const confirmMutation = useMutation({
    mutationFn: () => api.confirmWorkReport(report!.id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["work-reports"] }),
        queryClient.invalidateQueries({ queryKey: ["work-report", report!.id] }),
        queryClient.invalidateQueries({ queryKey: ["planner"] })
      ]);
      toast.success(t("reports.confirmed"));
      setConfirmOpen(false);
      onOpenChange(false);
    },
    onError: () => toast.error(t("reports.confirmFailed"))
  });

  if (!report) return null;

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        title={t("reports.editorTitle")}
        description={`${formatLocalDate(
          report.period_start,
          i18n.resolvedLanguage,
          "long"
        )}${
          report.report_type === "weekly"
            ? ` – ${formatLocalDate(
                report.period_end,
                i18n.resolvedLanguage,
                "long"
              )}`
            : ""
        }`}
        className="sm:w-[min(96vw,980px)]"
        footer={
          <>
            {report.status === "draft" && (
              <Button
                variant="ghost"
                className="text-danger sm:mr-auto"
                icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                disabled={saveMutation.isPending || confirmMutation.isPending}
                onClick={() => onDeleteDraft(report)}
              >
                {t("reports.deleteDraft")}
              </Button>
            )}
            <Button
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={saveMutation.isPending || confirmMutation.isPending}
            >
              {t("common:actions.close")}
            </Button>
            <Button
              variant="secondary"
              loading={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              {t("reports.save")}
            </Button>
            <Button
              variant="primary"
              icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
              disabled={report.status === "confirmed" || saveMutation.isPending}
              onClick={() => setConfirmOpen(true)}
            >
              {t("reports.confirm")}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {report.is_stale ? (
            <AppAlert
              tone="warning"
              title={
                <span className="inline-flex items-center gap-2">
                  <TriangleAlert className="h-4 w-4" aria-hidden="true" />
                  {t("reports.stale")}
                </span>
              }
            >
              {t("reports.staleHint")}
            </AppAlert>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={statusTone[report.status]}>
              {t(`reports.status.${report.status}`)}
            </Badge>
            <Badge tone="gray">
              {report.report_type === "daily"
                ? t("reports.daily")
                : t("reports.weekly")}
            </Badge>
            <span className="text-xs text-secondary">
              {t("reports.sourceTasks", {
                count: report.source_task_ids.length
              })}{" "}
              ·{" "}
              {t("reports.sourceLogs", {
                count: report.source_log_ids.length
              })}
            </span>
          </div>

          <Field label={t("reports.reportTitle")} htmlFor="report-title">
            <Input
              id="report-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </Field>
          <Field label={t("reports.body")} htmlFor="report-body">
            <Textarea
              id="report-body"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              className="min-h-[420px] font-mono text-[12px] leading-6"
            />
          </Field>
          <Field label={t("reports.notes")} htmlFor="report-notes">
            <Textarea
              id="report-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </Field>

          <section className="rounded-xl border border-line bg-sidebar/35 p-3">
            <div className="flex items-center gap-2">
              <Download className="h-4 w-4 text-muted" aria-hidden="true" />
              <h3 className="text-[12px] font-semibold text-ink">
                {t("reports.exportMarkdown")}
              </h3>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {(["markdown", "docx", "pdf"] as const).map((format) => (
                <Button
                  key={format}
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    window.location.assign(
                      api.reportExportUrl(report.id, format)
                    )
                  }
                >
                  {format === "markdown"
                    ? t("reports.exportMarkdown")
                    : format === "docx"
                      ? t("reports.exportDocx")
                      : t("reports.exportPdf")}
                </Button>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-line bg-sidebar/35 p-3">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-muted" aria-hidden="true" />
              <h3 className="text-[12px] font-semibold text-ink">
                {t("reports.versions")}
              </h3>
            </div>
            {versionsQuery.data?.length ? (
              <div className="mt-2 divide-y divide-line">
                {versionsQuery.data.map((version) => (
                  <div
                    key={version.id}
                    className="flex items-center gap-3 py-2 text-xs"
                  >
                    <span className="font-medium text-ink">
                      {t("reports.version", {
                        number: version.version_number
                      })}
                    </span>
                    <span className="text-muted">
                      {t(`reports.status.${version.status}`)}
                    </span>
                    <span className="ml-auto text-muted">
                      {relativeTime(version.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-secondary">
                {t("common:states.loading")}
              </p>
            )}
          </section>

          <section className="rounded-xl border border-line bg-sidebar/35 p-3">
            <div className="flex items-center gap-2">
              <Paperclip className="h-4 w-4 text-muted" aria-hidden="true" />
              <h3 className="text-[12px] font-semibold text-ink">
                {t("reports.attachments")}
              </h3>
            </div>
            {report.attachments.length ? (
              <div className="mt-2 space-y-1">
                {report.attachments.map((attachment) => (
                  <a
                    key={attachment.id}
                    href={api.attachmentDownloadUrl(attachment.id)}
                    className="block truncate rounded-md px-2 py-1.5 text-sm text-secondary hover:bg-surface-hover hover:text-primary"
                  >
                    {attachment.display_name}
                  </a>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-secondary">
                {t("common.noAttachments")}
              </p>
            )}
            <div className="mt-3">
              <AttachmentComposer
                resourceType="report"
                resourceId={report.id}
                projectId={null}
                compact
              />
            </div>
          </section>
        </div>
      </Dialog>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t("reports.confirmTitle")}
        description={t("reports.confirmDescription")}
        confirmLabel={t("reports.confirm")}
        loading={confirmMutation.isPending}
        onConfirm={() => confirmMutation.mutate()}
      />
    </>
  );
}

export function ReportsPage() {
  const { t, i18n } = useTranslation(["planner", "common"]);
  const queryClient = useQueryClient();
  const [type, setType] = useState<ReportType | "all">("all");
  const [generateOpen, setGenerateOpen] = useState(false);
  const [generateType, setGenerateType] = useState<ReportType>("daily");
  const [selectedDate, setSelectedDate] = useState(toIsoDate(new Date()));
  const [selectedReport, setSelectedReport] = useState<WorkReport | null>(null);
  const reportsQuery = useQuery({
    queryKey: ["work-reports", type],
    queryFn: () =>
      api.listWorkReports({
        report_type: type,
        limit: 200
      })
  });
  const generateMutation = useMutation({
    mutationFn: () =>
      generateType === "daily"
        ? api.generateDailyReport(
            selectedDate,
            i18n.resolvedLanguage ?? "zh-CN"
          )
        : api.generateWeeklyReport(
            selectedDate,
            i18n.resolvedLanguage ?? "zh-CN"
          ),
    onSuccess: async (report) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["work-reports"] }),
        queryClient.invalidateQueries({ queryKey: ["planner"] })
      ]);
      toast.success(t("reports.generated"));
      setGenerateOpen(false);
      setSelectedReport(report);
    },
    onError: () => toast.error(t("reports.generationFailed"))
  });
  const [deleteTarget, setDeleteTarget] = useState<WorkReport | null>(null);
  const deleteMutation = useMutation({
    mutationFn: api.archiveWorkReport,
    onSuccess: async (_, id) => {
      setSelectedReport((current) => current?.id === id ? null : current);
      setDeleteTarget(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["work-reports"] }),
        queryClient.invalidateQueries({ queryKey: ["planner"] }),
        queryClient.invalidateQueries({ queryKey: ["attachments"] })
      ]);
      toast.success(t("reports.draftDeleted"));
    },
    onError: () => toast.error(t("reports.draftDeleteFailed"))
  });
  const reports = reportsQuery.data?.items ?? [];

  function openGenerator(reportType: ReportType) {
    setGenerateType(reportType);
    setGenerateOpen(true);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("reports.title")}
        actions={
          <>
            <Button
              variant={type === "weekly" ? "secondary" : "primary"}
              icon={<Plus className="h-4 w-4" aria-hidden="true" />}
              onClick={() => openGenerator("daily")}
            >
              {t("reports.generateDaily")}
            </Button>
            <Button
              variant={type === "weekly" ? "primary" : "secondary"}
              icon={<Plus className="h-4 w-4" aria-hidden="true" />}
              onClick={() => openGenerator("weekly")}
            >
              {t("reports.generateWeekly")}
            </Button>
          </>
        }
      />
      <AppSegmentedControl
        value={type}
        onValueChange={setType}
        options={[
          { value: "all", label: t("reports.all") },
          { value: "daily", label: t("reports.daily") },
          { value: "weekly", label: t("reports.weekly") }
        ]}
      />

      {reportsQuery.isError ? (
        <ErrorState
          description={t("common:errors.loadPlanner")}
          onRetry={() => reportsQuery.refetch()}
        />
      ) : reportsQuery.isLoading ? (
        <div className="grid gap-3 lg:grid-cols-2">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      ) : reports.length ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {reports.map((report) => (
            <button
              type="button"
              key={report.id}
              onClick={() => setSelectedReport(report)}
              className="rounded-card border border-line bg-surface p-4 text-left shadow-card transition hover:border-primary/25"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-ink">
                    {report.title}
                  </p>
                  <p className="mt-1 text-xs text-secondary">
                    {report.report_type === "daily"
                      ? t("reports.daily")
                      : t("reports.weekly")}{" "}
                    · {report.period_start}
                    {report.report_type === "weekly"
                      ? ` – ${report.period_end}`
                      : ""}
                  </p>
                </div>
                <Badge tone={statusTone[report.status]}>
                  {t(`reports.status.${report.status}`)}
                </Badge>
              </div>
              {report.is_stale ? (
                <p className="mt-3 rounded-md bg-cream/10 px-2 py-1.5 text-sm text-cream-strong">
                  {t("reports.stale")}
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center gap-2 justify-between border-t border-line pt-2 text-xs text-secondary">
                <span>
                  {t("reports.sourceTasks", {
                    count: report.source_task_ids.length
                  })}{" "}
                  ·{" "}
                  {t("reports.sourceLogs", {
                    count: report.source_log_ids.length
                  })}
                </span>
                <span>{relativeTime(report.updated_at)}</span>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<FileText className="h-5 w-5" aria-hidden="true" />}
          compact
          title={t("reports.noReports")}
        />
      )}

      <Dialog
        open={generateOpen}
        onOpenChange={setGenerateOpen}
        title={
          generateType === "daily"
            ? t("reports.generateDaily")
            : t("reports.generateWeekly")
        }
        description={t("reports.description")}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setGenerateOpen(false)}
              disabled={generateMutation.isPending}
            >
              {t("common:actions.cancel")}
            </Button>
            <Button
              variant="primary"
              loading={generateMutation.isPending}
              onClick={() => generateMutation.mutate()}
            >
              {t("common:actions.create")}
            </Button>
          </>
        }
      >
        <AppSegmentedControl
          value={generateType}
          onValueChange={setGenerateType}
          options={[
            { value: "daily", label: t("reports.daily") },
            { value: "weekly", label: t("reports.weekly") }
          ]}
          className="mb-4"
        />
        <Field
          label={
            generateType === "daily"
              ? t("reports.reportDate")
              : t("reports.weekStart")
          }
        >
          <AppDatePicker value={selectedDate} onChange={setSelectedDate} />
        </Field>
      </Dialog>

      <ReportDetailDialog
        onDeleteDraft={setDeleteTarget}
        report={reports.find((report) => report.id === selectedReport?.id) ?? selectedReport}
        open={Boolean(selectedReport)}
        onOpenChange={(open) => !open && setSelectedReport(null)}
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && !deleteMutation.isPending && setDeleteTarget(null)}
        title={t("reports.deleteDraft")}
        description={deleteTarget?.title ?? ""}
        confirmLabel={t("common:actions.delete")}
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
      />
    </div>
  );
}
