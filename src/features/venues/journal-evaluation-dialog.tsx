import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  ExternalLink,
  Pencil,
  Plus,
  RefreshCw,
  Trash2
} from "lucide-react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AppDatePicker } from "@/components/ui/date-picker";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/feedback";
import { Field } from "@/components/ui/form";
import { AppInput, AppTextarea } from "@/components/ui/input";
import { AppSelect } from "@/components/ui/select";
import { AppToast as toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import type {
  Journal,
  JournalEvaluation,
  JournalRankingSystem,
  VerificationStatus
} from "@/lib/types";
import { cn, formatLocalDate, relativeTime } from "@/lib/utils";

const casCategories = ["1区", "2区", "3区", "4区"];

function casCategory(value: string) {
  const rank = ["一区", "二区", "三区", "四区"].indexOf(value);
  return casCategories[rank] ?? (/^[1-4]$/.test(value) ? value + "区" : value);
}

function systemLabel(
  systemKey: string,
  systems: JournalRankingSystem[],
  t: TFunction<readonly ["venues", "common"]>
) {
  const known = systems.find((system) => system.system_key === systemKey);
  const translated = t(`journalRankings.systems.${systemKey}`, {
    defaultValue: ""
  });
  return translated || known?.display_name || systemKey;
}

function evaluationTone(
  evaluation: JournalEvaluation
): "blue" | "mint" | "cream" | "gray" | "purple" | "red" {
  if (evaluation.verification_status === "pending") return "cream";
  if (evaluation.verification_status === "source_error") return "red";
  if (evaluation.ranking_category === "not_indexed") return "gray";
  if (/^Q1$|^A$|^1区$/i.test(evaluation.ranking_category)) return "purple";
  return "mint";
}

export function JournalEvaluationDialog({
  open,
  onOpenChange,
  journal,
  evaluation,
  systems
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  journal: Journal;
  evaluation?: JournalEvaluation | null;
  systems: JournalRankingSystem[];
}) {
  const { t } = useTranslation(["venues", "common"]);
  const queryClient = useQueryClient();
  const knownSystem = systems.some(
    (system) => system.system_key === evaluation?.ranking_system
  );
  const [system, setSystem] = useState("sci");
  const [customSystem, setCustomSystem] = useState("");
  const [category, setCategory] = useState("");
  const [year, setYear] = useState("");
  const [subject, setSubject] = useState("");
  const [source, setSource] = useState("Manual entry");
  const [sourceUrl, setSourceUrl] = useState("");
  const [verifiedDate, setVerifiedDate] = useState("");
  const [confidence, setConfidence] = useState("");
  const [status, setStatus] = useState<VerificationStatus>("pending");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    setSystem(
      evaluation
        ? knownSystem
          ? evaluation.ranking_system
          : "__custom__"
        : "sci"
    );
    setCustomSystem(
      evaluation && !knownSystem ? evaluation.ranking_system : ""
    );
    const savedCategory = evaluation?.ranking_category ?? "";
    setCategory(evaluation?.ranking_system === "cas" ? casCategory(savedCategory) : savedCategory);
    setYear(evaluation?.ranking_year ? String(evaluation.ranking_year) : "");
    setSubject(evaluation?.subject_category ?? "");
    setSource(evaluation?.source_name ?? "Manual entry");
    setSourceUrl(evaluation?.source_url ?? "");
    setVerifiedDate(evaluation?.verified_at?.slice(0, 10) ?? "");
    setConfidence(
      evaluation?.confidence != null ? String(evaluation.confidence) : ""
    );
    setStatus(evaluation?.verification_status ?? "pending");
    setNotes(evaluation?.notes ?? "");
  }, [evaluation, knownSystem, open]);

  const selectedSystem = systems.find(
    (item) => item.system_key === system
  );
  const mutation = useMutation({
    mutationFn: () => {
      const resolvedSystem =
        system === "__custom__" ? customSystem.trim().toLowerCase() : system;
      const payload = {
        ranking_system: resolvedSystem,
        ranking_category: category.trim(),
        ranking_year: year ? Number(year) : null,
        subject_category: subject.trim() || null,
        source_name: source.trim() || "Manual entry",
        source_url: sourceUrl.trim() || null,
        verified_at: verifiedDate
          ? `${verifiedDate}T00:00:00Z`
          : null,
        confidence: confidence ? Number(confidence) : null,
        verification_status: status,
        notes
      };
      return evaluation
        ? api.updateJournalEvaluation(evaluation.id, payload)
        : api.createJournalEvaluation(journal.id, payload);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["journal-evaluations", journal.id]
        }),
        queryClient.invalidateQueries({ queryKey: ["venues"] })
      ]);
      toast.success(t("venues:journalRankings.title"));
      onOpenChange(false);
    },
    onError: () => toast.error(t("venues:toast.failed"))
  });

  const resolvedSystem =
    system === "__custom__" ? customSystem.trim() : system;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        evaluation
          ? t("venues:journalRankings.edit")
          : t("venues:journalRankings.add")
      }
      description={journal.journal_name}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("venues:actions.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            disabled={!resolvedSystem || !category.trim() || (system === "cas" && !casCategories.includes(category))}
            onClick={() => mutation.mutate()}
          >
            {t("venues:actions.save")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t("venues:journalRankings.system")}
          htmlFor="evaluation-system"
          required
        >
          <AppSelect
            id="evaluation-system"
            value={system}
            onValueChange={(value) => {
              setSystem(value);
              setCategory("");
            }}
            options={[
              ...systems.map((item) => ({
                value: item.system_key,
                label: systemLabel(item.system_key, systems, t)
              })),
              {
                value: "__custom__",
                label: t("venues:journalRankings.unknownSystem")
              }
            ]}
          />
        </Field>
        {system === "__custom__" ? (
          <Field
            label={t("venues:journalRankings.customSystem")}
            htmlFor="evaluation-custom-system"
            hint={t("venues:journalRankings.customSystemHint")}
            required
          >
            <AppInput
              id="evaluation-custom-system"
              value={customSystem}
              onChange={(event) => setCustomSystem(event.target.value)}
            />
          </Field>
        ) : (
          <div className="rounded-control border border-line bg-sidebar/45 px-3 py-2 text-[13px] leading-5 text-secondary">
            {selectedSystem?.description ||
              t("venues:journalRankings.subtitle")}
          </div>
        )}
        <Field
          label={t("venues:journalRankings.category")}
          htmlFor="evaluation-category"
          required
        >
          {system === "cas" ? (
            <AppSelect
              id="evaluation-category"
              value={casCategories.includes(category) ? category : ""}
              onValueChange={setCategory}
              placeholder={t("venues:filters.selectCategory")}
              options={casCategories.map((value) => ({
                value,
                label: t("venues:journalRankings.categories." + value, { defaultValue: value })
              }))}
            />
          ) : (
            <AppInput
              id="evaluation-category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              placeholder={t("venues:filters.selectCategory")}
            />
          )}
        </Field>
        <Field
          label={t("venues:journalRankings.year")}
          htmlFor="evaluation-year"
        >
          <AppInput
            id="evaluation-year"
            type="number"
            min={1900}
            max={2200}
            value={year}
            onChange={(event) => setYear(event.target.value)}
          />
        </Field>
        <Field
          label={t("venues:journalRankings.subject")}
          htmlFor="evaluation-subject"
        >
          <AppInput
            id="evaluation-subject"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
          />
        </Field>
        <Field
          label={t("venues:journalRankings.status")}
          htmlFor="evaluation-status"
        >
          <AppSelect
            id="evaluation-status"
            value={status}
            onValueChange={(value) => setStatus(value as VerificationStatus)}
            options={[
              { value: "pending", label: t("venues:verification.pending") },
              { value: "verified", label: t("venues:verification.verified") },
              {
                value: "source_error",
                label: t("venues:verification.source_error")
              },
              { value: "expired", label: t("venues:verification.expired") },
              { value: "inactive", label: t("venues:verification.inactive") }
            ]}
          />
        </Field>
        <Field
          label={t("venues:journalRankings.source")}
          htmlFor="evaluation-source"
        >
          <AppInput
            id="evaluation-source"
            value={source}
            onChange={(event) => setSource(event.target.value)}
          />
        </Field>
        <Field
          label={t("venues:journalRankings.sourceUrl")}
          htmlFor="evaluation-source-url"
        >
          <AppInput
            id="evaluation-source-url"
            type="url"
            value={sourceUrl}
            onChange={(event) => setSourceUrl(event.target.value)}
          />
        </Field>
        <Field
          label={t("venues:journalRankings.verifiedAt")}
          htmlFor="evaluation-verified"
        >
          <AppDatePicker
            id="evaluation-verified"
            value={verifiedDate}
            onChange={setVerifiedDate}
          />
        </Field>
        <Field
          label={t("venues:journalRankings.confidence")}
          htmlFor="evaluation-confidence"
        >
          <AppInput
            id="evaluation-confidence"
            type="number"
            min={0}
            max={1}
            step="0.05"
            value={confidence}
            onChange={(event) => setConfidence(event.target.value)}
          />
        </Field>
        <Field
          className="sm:col-span-2"
          label={t("venues:journalRankings.notes")}
          htmlFor="evaluation-notes"
        >
          <AppTextarea
            id="evaluation-notes"
            value={notes}
            maxLength={5000}
            showCount
            onChange={(event) => setNotes(event.target.value)}
          />
        </Field>
      </div>
    </Dialog>
  );
}

export function JournalDetailDialog({
  open,
  onOpenChange,
  journal
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  journal: Journal | null;
}) {
  const { t, i18n } = useTranslation(["venues", "common"]);
  const queryClient = useQueryClient();
  const [evaluationDialogOpen, setEvaluationDialogOpen] = useState(false);
  const [editingEvaluation, setEditingEvaluation] =
    useState<JournalEvaluation | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<JournalEvaluation | null>(null);
  const systemsQuery = useQuery({
    queryKey: ["venues", "ranking-systems"],
    queryFn: api.rankingSystems,
    enabled: open
  });
  const evaluationsQuery = useQuery({
    queryKey: ["journal-evaluations", journal?.id],
    queryFn: () => api.listJournalEvaluations(journal!.id),
    enabled: open && Boolean(journal)
  });
  const deleteMutation = useMutation({
    mutationFn: (evaluationId: string) =>
      api.archiveJournalEvaluation(evaluationId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["journal-evaluations", journal?.id]
        }),
        queryClient.invalidateQueries({ queryKey: ["venues"] })
      ]);
      setDeleteTarget(null);
      toast.success(t("venues:journalRankings.delete"));
    },
    onError: () => toast.error(t("venues:toast.failed"))
  });
  const crossrefMutation = useMutation({
    mutationFn: () => api.enrichJournalWithCrossref(journal!.id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["journal", journal?.id] }),
        queryClient.invalidateQueries({ queryKey: ["venues"] })
      ]);
      toast.success(t("venues:toast.crossrefEnriched"));
    },
    onError: () => toast.error(t("venues:toast.failed"))
  });
  const systems = systemsQuery.data ?? [];
  const evaluations = useMemo(
    () => evaluationsQuery.data?.items ?? [],
    [evaluationsQuery.data?.items]
  );
  const latestBySystem = useMemo(() => {
    const map = new Map<string, string>();
    for (const evaluation of evaluations) {
      if (!map.has(evaluation.ranking_system)) {
        map.set(evaluation.ranking_system, evaluation.id);
      }
    }
    return map;
  }, [evaluations]);

  if (!journal) return null;

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        title={journal.journal_name}
        description={
          journal.abbreviation || journal.issn || journal.publisher || ""
        }
        size="lg"
        footerClassName="flex-wrap"
        footer={
          <>
            <Button
              variant="secondary"
              loading={crossrefMutation.isPending}
              disabled={!journal.issn}
              icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
              onClick={() => crossrefMutation.mutate()}
            >
              {t("venues:journalRankings.crossrefMetadata")}
            </Button>
            <Button
              variant="primary"
              icon={<Plus className="h-4 w-4" aria-hidden="true" />}
              onClick={() => {
                setEditingEvaluation(null);
                setEvaluationDialogOpen(true);
              }}
            >
              {t("venues:journalRankings.add")}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <div className="grid gap-2 rounded-xl border border-line bg-sidebar/40 p-3 break-words text-[13px] leading-5 text-secondary sm:grid-cols-3">
            <span>ISSN: {journal.issn || "—"}</span>
            <span>EISSN: {journal.eissn || "—"}</span>
            <span>{journal.publisher || "—"}</span>
            <span>
              {journal.works_count
                ? t("venues:journal.worksCount", {
                    count: journal.works_count
                  })
                : "—"}
            </span>
            <span>
              {journal.h_index
                ? t("venues:journal.hIndex", { value: journal.h_index })
                : "—"}
            </span>
            <span>
              {journal.last_synced_at
                ? t("venues:conference.synced", {
                    time: relativeTime(journal.last_synced_at)
                  })
                : "—"}
            </span>
          </div>

          <div>
            <h3 className="text-base font-semibold text-ink">
              {t("venues:journalRankings.title")}
            </h3>
            <p className="mt-1 text-sm leading-5 text-secondary">
              {t("venues:journalRankings.subtitle")}
            </p>
            <p className="mt-1 text-[13px] leading-5 text-secondary">
              {t("venues:journalRankings.crossrefHint")}
            </p>
          </div>

          {evaluations.length ? (
            <div className="overflow-hidden rounded-xl border border-line">
              {evaluations.map((evaluation) => (
                <div
                  key={evaluation.id}
                  className="border-b border-line bg-surface px-4 py-3 last:border-b-0"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                      <Award className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="min-w-0 break-words text-base font-semibold text-ink">
                          {systemLabel(
                            evaluation.ranking_system,
                            systems,
                            t
                          )}
                        </p>
                        <Badge className="text-[13px]" tone={evaluationTone(evaluation)}>
                          {evaluation.ranking_category === "indexed"
                            ? t("venues:journalRankings.categories.indexed")
                            : evaluation.ranking_category === "not_indexed"
                              ? t(
                                  "venues:journalRankings.categories.not_indexed"
                                )
                              : evaluation.ranking_category}
                        </Badge>
                        {latestBySystem.get(evaluation.ranking_system) ===
                        evaluation.id ? (
                          <Badge className="text-[13px]" tone="blue">
                            {t("venues:journalRankings.latestTag")}
                          </Badge>
                        ) : null}
                        <Badge
                          className="text-[13px]"
                          tone={
                            evaluation.verification_status === "verified"
                              ? "mint"
                              : evaluation.verification_status === "pending"
                                ? "cream"
                                : "gray"
                          }
                        >
                          {t(
                            `venues:verification.${evaluation.verification_status}`
                          )}
                        </Badge>
                      </div>
                      <p className="mt-1 break-words text-[13px] leading-5 text-secondary">
                        {evaluation.ranking_year
                          ? t("venues:journalRankings.yearValue", {
                              year: evaluation.ranking_year
                            })
                          : t("venues:journalRankings.current")}
                        {evaluation.subject_category
                          ? ` · ${evaluation.subject_category}`
                          : ""}
                        {` · ${t("venues:journalRankings.sourceValue", {
                          source: evaluation.source_name
                        })}`}
                      </p>
                      {evaluation.notes ? (
                        <p className="mt-1 break-words text-[13px] leading-5 text-secondary">
                          {evaluation.notes}
                        </p>
                      ) : null}
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs leading-5 text-secondary">
                        {evaluation.verified_at ? (
                          <span>
                            {t("venues:journalRankings.verifiedValue", {
                              date: formatLocalDate(
                                evaluation.verified_at,
                                i18n.resolvedLanguage ?? "zh-CN",
                                "short"
                              )
                            })}
                          </span>
                        ) : null}
                        {evaluation.confidence != null ? (
                          <span>
                            {t("venues:journalRankings.confidenceValue", {
                              value: evaluation.confidence
                            })}
                          </span>
                        ) : null}
                        {evaluation.source_url ? (
                          <a
                            href={evaluation.source_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            <ExternalLink
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                            {t("venues:actions.openSource")}
                          </a>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="icon"
                        className="h-8 w-8"
                        aria-label={t("venues:journalRankings.edit")}
                        onClick={() => {
                          setEditingEvaluation(evaluation);
                          setEvaluationDialogOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="icon"
                        className="h-8 w-8 text-danger"
                        aria-label={t("venues:journalRankings.delete")}
                        onClick={() => setDeleteTarget(evaluation)}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              compact
              icon={<Award className="h-5 w-5" aria-hidden="true" />}
              title={t("venues:journalRankings.empty")}
              description={t("venues:journalRankings.emptyHint")}
            />
          )}
        </div>
      </Dialog>

      <JournalEvaluationDialog
        open={evaluationDialogOpen}
        onOpenChange={(nextOpen) => {
          setEvaluationDialogOpen(nextOpen);
          if (!nextOpen) setEditingEvaluation(null);
        }}
        journal={journal}
        evaluation={editingEvaluation}
        systems={systems}
      />

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(nextOpen) => !nextOpen && setDeleteTarget(null)}
        title={t("venues:journalRankings.deleteTitle")}
        description={t("venues:journalRankings.deleteDescription")}
        role="alertdialog"
        size="sm"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setDeleteTarget(null)}
              disabled={deleteMutation.isPending}
            >
              {t("venues:actions.cancel")}
            </Button>
            <Button
              variant="destructive"
              loading={deleteMutation.isPending}
              onClick={() =>
                deleteTarget && deleteMutation.mutate(deleteTarget.id)
              }
            >
              {t("venues:journalRankings.delete")}
            </Button>
          </>
        }
      >
        <p className={cn("text-[12px] leading-6 text-secondary")}>
          {deleteTarget
            ? `${systemLabel(deleteTarget.ranking_system, systems, t)} · ${
                deleteTarget.ranking_category
              }`
            : ""}
        </p>
      </Dialog>
    </>
  );
}
