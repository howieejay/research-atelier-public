import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Database,
  FileUp,
  Globe2,
  RefreshCw
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AppDatePicker } from "@/components/ui/date-picker";
import { Dialog } from "@/components/ui/dialog";
import { AppAlert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/form";
import { AppInput, AppTextarea } from "@/components/ui/input";
import { AppSelect } from "@/components/ui/select";
import { AppSwitch } from "@/components/ui/switch";
import { AppToast as toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import type {
  Conference,
  Journal,
  Project,
  SpecialIssue,
  VenueWatch
} from "@/lib/types";
import { cn, relativeTime } from "@/lib/utils";

function splitValues(value: string) {
  return value
    .split(/[;,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function nullable(value: string) {
  const normalized = value.trim();
  return normalized || null;
}

function useRefreshVenuesQueries() {
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["venues"] }),
      queryClient.invalidateQueries({ queryKey: ["project-venues"] }),
      queryClient.invalidateQueries({ queryKey: ["operation-logs"] })
    ]);
  };
}

export function ConferenceDialog({
  open,
  onOpenChange,
  conference
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conference?: Conference | null;
}) {
  const { t } = useTranslation(["venues", "common"]);
  const refresh = useRefreshVenuesQueries();
  const [fullName, setFullName] = useState("");
  const [shortName, setShortName] = useState("");
  const [acronym, setAcronym] = useState("");
  const [field, setField] = useState("");
  const [fields, setFields] = useState("");
  const [location, setLocation] = useState("");
  const [country, setCountry] = useState("");
  const [website, setWebsite] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [abstractDeadline, setAbstractDeadline] = useState("");
  const [paperDeadline, setPaperDeadline] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [ccfRank, setCcfRank] = useState("");
  const [verification, setVerification] = useState("pending");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (!open) return;
    setFullName(conference?.full_name ?? "");
    setShortName(conference?.short_name ?? "");
    setAcronym(conference?.acronym ?? "");
    setField(conference?.primary_field ?? "");
    setFields(conference?.research_fields.join("; ") ?? "");
    setLocation(conference?.location ?? "");
    setCountry(conference?.country ?? "");
    setWebsite(conference?.official_website ?? "");
    setSourceUrl(conference?.source_url ?? "");
    setAbstractDeadline(conference?.abstract_deadline ?? "");
    setPaperDeadline(conference?.paper_deadline ?? "");
    setStartDate(conference?.conference_start_date ?? "");
    setEndDate(conference?.conference_end_date ?? "");
    setCcfRank(conference?.ccf_rank ?? "");
    setVerification(conference?.verification_status ?? "pending");
    setDescription(conference?.description ?? "");
  }, [conference, open]);

  const mutation = useMutation({
    mutationFn: () => {
      const payload = {
        full_name: fullName.trim(),
        short_name: shortName.trim(),
        acronym: nullable(acronym),
        description,
        research_fields: splitValues(fields),
        primary_field: nullable(field),
        location: nullable(location),
        country: nullable(country),
        official_website: nullable(website),
        abstract_deadline: nullable(abstractDeadline),
        paper_deadline: nullable(paperDeadline),
        conference_start_date: nullable(startDate),
        conference_end_date: nullable(endDate),
        ccf_rank: nullable(ccfRank),
        source_name: "Manual entry",
        source_url: nullable(sourceUrl),
        verification_status: verification
      };
      return conference
        ? api.updateConference(conference.id, payload)
        : api.createConference(payload);
    },
    onSuccess: async () => {
      await refresh();
      toast.success(t("venues:toast.conferenceSaved"));
      onOpenChange(false);
    },
    onError: () => toast.error(t("venues:toast.failed"))
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t(
        conference
          ? "venues:forms.conferenceEditTitle"
          : "venues:forms.conferenceTitle"
      )}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("venues:actions.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            disabled={!fullName.trim() || !shortName.trim()}
            onClick={() => mutation.mutate()}
          >
            {t("venues:actions.save")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("venues:forms.fullName")} htmlFor="venue-full-name" required>
          <AppInput
            id="venue-full-name"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
          />
        </Field>
        <Field label={t("venues:forms.shortName")} htmlFor="venue-short-name" required>
          <AppInput
            id="venue-short-name"
            value={shortName}
            onChange={(event) => setShortName(event.target.value)}
          />
        </Field>
        <Field label={t("venues:forms.acronym")} htmlFor="venue-acronym">
          <AppInput
            id="venue-acronym"
            value={acronym}
            onChange={(event) => setAcronym(event.target.value)}
          />
        </Field>
        <Field label={t("venues:forms.primaryField")} htmlFor="venue-primary-field">
          <AppInput
            id="venue-primary-field"
            value={field}
            onChange={(event) => setField(event.target.value)}
          />
        </Field>
        <Field
          className="sm:col-span-2"
          label={t("venues:forms.researchFields")}
          htmlFor="venue-fields"
          hint={t("venues:forms.researchFieldsHint")}
        >
          <AppInput
            id="venue-fields"
            value={fields}
            onChange={(event) => setFields(event.target.value)}
          />
        </Field>
        <Field label={t("venues:forms.location")} htmlFor="venue-location">
          <AppInput
            id="venue-location"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
          />
        </Field>
        <Field label={t("venues:forms.country")} htmlFor="venue-country">
          <AppInput
            id="venue-country"
            value={country}
            onChange={(event) => setCountry(event.target.value)}
          />
        </Field>
        <Field label={t("venues:forms.conferenceStart")} htmlFor="venue-start">
          <AppDatePicker
            id="venue-start"
            value={startDate}
            onChange={setStartDate}
          />
        </Field>
        <Field label={t("venues:forms.conferenceEnd")} htmlFor="venue-end">
          <AppDatePicker
            id="venue-end"
            value={endDate}
            min={startDate || undefined}
            onChange={setEndDate}
          />
        </Field>
        <Field label={t("venues:forms.abstractDeadline")} htmlFor="venue-abstract">
          <AppDatePicker
            id="venue-abstract"
            value={abstractDeadline}
            onChange={setAbstractDeadline}
          />
        </Field>
        <Field label={t("venues:forms.paperDeadline")} htmlFor="venue-paper">
          <AppDatePicker
            id="venue-paper"
            value={paperDeadline}
            onChange={setPaperDeadline}
          />
        </Field>
        <Field label={t("venues:forms.ccfRank")} htmlFor="venue-rank">
          <AppInput
            id="venue-rank"
            value={ccfRank}
            onChange={(event) => setCcfRank(event.target.value)}
          />
        </Field>
        <Field
          label={t("venues:forms.verificationStatus")}
          htmlFor="venue-verification"
        >
          <AppSelect
            id="venue-verification"
            value={verification}
            onValueChange={setVerification}
            options={[
              { value: "pending", label: t("venues:verification.pending") },
              { value: "verified", label: t("venues:verification.verified") },
              { value: "source_error", label: t("venues:verification.source_error") },
              { value: "expired", label: t("venues:verification.expired") },
              { value: "inactive", label: t("venues:verification.inactive") }
            ]}
          />
        </Field>
        <Field
          className="sm:col-span-2"
          label={t("venues:forms.description")}
          htmlFor="venue-description"
        >
          <AppTextarea
            id="venue-description"
            value={description}
            showCount
            maxLength={10000}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        <Field label={t("venues:forms.officialWebsite")} htmlFor="venue-website">
          <AppInput
            id="venue-website"
            type="url"
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
          />
        </Field>
        <Field label={t("venues:forms.sourceUrl")} htmlFor="venue-source">
          <AppInput
            id="venue-source"
            type="url"
            value={sourceUrl}
            onChange={(event) => setSourceUrl(event.target.value)}
          />
        </Field>
      </div>
    </Dialog>
  );
}

export function JournalDialog({
  open,
  onOpenChange,
  journal
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  journal?: Journal | null;
}) {
  const { t } = useTranslation(["venues", "common"]);
  const refresh = useRefreshVenuesQueries();
  const [name, setName] = useState("");
  const [abbreviation, setAbbreviation] = useState("");
  const [issn, setIssn] = useState("");
  const [publisher, setPublisher] = useState("");
  const [field, setField] = useState("");
  const [fields, setFields] = useState("");
  const [indexing, setIndexing] = useState("");
  const [website, setWebsite] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [policy, setPolicy] = useState("continuous");
  const [verification, setVerification] = useState("pending");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(journal?.journal_name ?? "");
    setAbbreviation(journal?.abbreviation ?? "");
    setIssn(journal?.issn ?? "");
    setPublisher(journal?.publisher ?? "");
    setField(journal?.primary_field ?? "");
    setFields(journal?.research_fields.join("; ") ?? "");
    setIndexing(journal?.indexing.join("; ") ?? "");
    setWebsite(journal?.official_website ?? "");
    setSourceUrl(journal?.source_url ?? "");
    setPolicy(journal?.submission_policy ?? "continuous");
    setVerification(journal?.verification_status ?? "pending");
    setDescription(journal?.description ?? "");
  }, [journal, open]);

  const mutation = useMutation({
    mutationFn: () => {
      const payload = {
        journal_name: name.trim(),
        abbreviation: nullable(abbreviation),
        issn: nullable(issn),
        publisher: nullable(publisher),
        primary_field: nullable(field),
        research_fields: splitValues(fields),
        indexing: splitValues(indexing),
        official_website: nullable(website),
        source_name: "Manual entry",
        source_url: nullable(sourceUrl),
        submission_policy: policy,
        verification_status: verification,
        description
      };
      return journal
        ? api.updateJournal(journal.id, payload)
        : api.createJournal(payload);
    },
    onSuccess: async () => {
      await refresh();
      toast.success(t("venues:toast.journalSaved"));
      onOpenChange(false);
    },
    onError: () => toast.error(t("venues:toast.failed"))
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t(
        journal ? "venues:forms.journalEditTitle" : "venues:forms.journalTitle"
      )}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("venues:actions.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            disabled={!name.trim()}
            onClick={() => mutation.mutate()}
          >
            {t("venues:actions.save")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          className="sm:col-span-2"
          label={t("venues:forms.journalName")}
          htmlFor="journal-name"
          required
        >
          <AppInput
            id="journal-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label={t("venues:forms.abbreviation")} htmlFor="journal-abbreviation">
          <AppInput
            id="journal-abbreviation"
            value={abbreviation}
            onChange={(event) => setAbbreviation(event.target.value)}
          />
        </Field>
        <Field label={t("venues:forms.issn")} htmlFor="journal-issn">
          <AppInput
            id="journal-issn"
            value={issn}
            onChange={(event) => setIssn(event.target.value)}
          />
        </Field>
        <Field label={t("venues:forms.publisher")} htmlFor="journal-publisher">
          <AppInput
            id="journal-publisher"
            value={publisher}
            onChange={(event) => setPublisher(event.target.value)}
          />
        </Field>
        <Field label={t("venues:forms.primaryField")} htmlFor="journal-field">
          <AppInput
            id="journal-field"
            value={field}
            onChange={(event) => setField(event.target.value)}
          />
        </Field>
        <Field
          label={t("venues:forms.researchFields")}
          htmlFor="journal-fields"
          hint={t("venues:forms.researchFieldsHint")}
        >
          <AppInput
            id="journal-fields"
            value={fields}
            onChange={(event) => setFields(event.target.value)}
          />
        </Field>
        <Field
          label={t("venues:forms.indexing")}
          htmlFor="journal-indexing"
          hint={t("venues:forms.indexingHint")}
        >
          <AppInput
            id="journal-indexing"
            value={indexing}
            onChange={(event) => setIndexing(event.target.value)}
          />
        </Field>
        <Field label={t("venues:forms.submissionPolicy")} htmlFor="journal-policy">
          <AppSelect
            id="journal-policy"
            value={policy}
            onValueChange={setPolicy}
            options={[
              { value: "continuous", label: t("venues:policies.continuous") },
              { value: "special_issue", label: t("venues:policies.special_issue") },
              { value: "unconfirmed", label: t("venues:policies.unconfirmed") }
            ]}
          />
        </Field>
        <Field
          label={t("venues:forms.verificationStatus")}
          htmlFor="journal-verification"
        >
          <AppSelect
            id="journal-verification"
            value={verification}
            onValueChange={setVerification}
            options={[
              { value: "pending", label: t("venues:verification.pending") },
              { value: "verified", label: t("venues:verification.verified") },
              { value: "source_error", label: t("venues:verification.source_error") },
              { value: "expired", label: t("venues:verification.expired") },
              { value: "inactive", label: t("venues:verification.inactive") }
            ]}
          />
        </Field>
        <Field
          className="sm:col-span-2"
          label={t("venues:forms.description")}
          htmlFor="journal-description"
        >
          <AppTextarea
            id="journal-description"
            value={description}
            showCount
            maxLength={10000}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        <Field label={t("venues:forms.officialWebsite")} htmlFor="journal-website">
          <AppInput
            id="journal-website"
            type="url"
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
          />
        </Field>
        <Field label={t("venues:forms.sourceUrl")} htmlFor="journal-source">
          <AppInput
            id="journal-source"
            type="url"
            value={sourceUrl}
            onChange={(event) => setSourceUrl(event.target.value)}
          />
        </Field>
      </div>
    </Dialog>
  );
}

export function SpecialIssueDialog({
  open,
  onOpenChange,
  issue,
  journals
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  issue?: SpecialIssue | null;
  journals: Journal[];
}) {
  const { t } = useTranslation(["venues", "common"]);
  const refresh = useRefreshVenuesQueries();
  const [journalId, setJournalId] = useState("");
  const [name, setName] = useState("");
  const [deadline, setDeadline] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [submissionUrl, setSubmissionUrl] = useState("");
  const [fields, setFields] = useState("");
  const [keywords, setKeywords] = useState("");
  const [verification, setVerification] = useState("pending");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (!open) return;
    setJournalId(issue?.journal_id ?? journals[0]?.id ?? "");
    setName(issue?.special_issue_name ?? "");
    setDeadline(issue?.submission_deadline ?? "");
    setSourceUrl(issue?.official_source_url ?? issue?.source_url ?? "");
    setSubmissionUrl(issue?.submission_url ?? "");
    setFields(issue?.research_fields.join("; ") ?? "");
    setKeywords(issue?.keywords.join("; ") ?? "");
    setVerification(issue?.verification_status ?? "pending");
    setDescription(issue?.description ?? "");
  }, [issue, journals, open]);

  const mutation = useMutation({
    mutationFn: () => {
      const payload = {
        journal_id: journalId,
        special_issue_name: name.trim(),
        description,
        research_fields: splitValues(fields),
        keywords: splitValues(keywords),
        submission_deadline: nullable(deadline),
        submission_url: nullable(submissionUrl),
        official_source_url: nullable(sourceUrl),
        submission_status: deadline ? "open" : "unconfirmed",
        source_name: "Manual entry",
        source_url: nullable(sourceUrl),
        verification_status: verification
      };
      return issue
        ? api.updateSpecialIssue(issue.id, payload)
        : api.createSpecialIssue(payload);
    },
    onSuccess: async () => {
      await refresh();
      toast.success(t("venues:toast.specialIssueSaved"));
      onOpenChange(false);
    },
    onError: () => toast.error(t("venues:toast.failed"))
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t(
        issue
          ? "venues:forms.specialIssueEditTitle"
          : "venues:forms.specialIssueTitle"
      )}
      description={t("venues:journal.specialIssuesHint")}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("venues:actions.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            disabled={!journalId || !name.trim()}
            onClick={() => mutation.mutate()}
          >
            {t("venues:actions.save")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          className="sm:col-span-2"
          label={t("venues:forms.journal")}
          htmlFor="special-journal"
          required
        >
          <AppSelect
            id="special-journal"
            value={journalId}
            onValueChange={setJournalId}
            options={journals.map((journal) => ({
              value: journal.id,
              label: journal.abbreviation || journal.journal_name
            }))}
          />
        </Field>
        <Field
          className="sm:col-span-2"
          label={t("venues:forms.specialIssueName")}
          htmlFor="special-name"
          required
        >
          <AppInput
            id="special-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label={t("venues:forms.submissionDeadline")} htmlFor="special-deadline">
          <AppDatePicker
            id="special-deadline"
            value={deadline}
            onChange={setDeadline}
          />
        </Field>
        <Field
          label={t("venues:forms.verificationStatus")}
          htmlFor="special-verification"
        >
          <AppSelect
            id="special-verification"
            value={verification}
            onValueChange={setVerification}
            options={[
              { value: "pending", label: t("venues:verification.pending") },
              { value: "verified", label: t("venues:verification.verified") },
              { value: "source_error", label: t("venues:verification.source_error") },
              { value: "expired", label: t("venues:verification.expired") },
              { value: "inactive", label: t("venues:verification.inactive") }
            ]}
          />
        </Field>
        <Field label={t("venues:forms.researchFields")} htmlFor="special-fields">
          <AppInput
            id="special-fields"
            value={fields}
            onChange={(event) => setFields(event.target.value)}
          />
        </Field>
        <Field label={t("venues:forms.keywords")} htmlFor="special-keywords">
          <AppInput
            id="special-keywords"
            value={keywords}
            onChange={(event) => setKeywords(event.target.value)}
          />
        </Field>
        <Field
          className="sm:col-span-2"
          label={t("venues:forms.description")}
          htmlFor="special-description"
        >
          <AppTextarea
            id="special-description"
            value={description}
            showCount
            maxLength={10000}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        <Field label={t("venues:forms.submissionUrl")} htmlFor="special-submission">
          <AppInput
            id="special-submission"
            type="url"
            value={submissionUrl}
            onChange={(event) => setSubmissionUrl(event.target.value)}
          />
        </Field>
        <Field label={t("venues:forms.officialSourceUrl")} htmlFor="special-source">
          <AppInput
            id="special-source"
            type="url"
            value={sourceUrl}
            onChange={(event) => setSourceUrl(event.target.value)}
          />
        </Field>
      </div>
    </Dialog>
  );
}

export function WatchDialog({
  open,
  onOpenChange,
  watch,
  projects
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  watch: VenueWatch | null;
  projects: Project[];
}) {
  const { t } = useTranslation(["venues", "common"]);
  const refresh = useRefreshVenuesQueries();
  const [note, setNote] = useState("");
  const [reminderDays, setReminderDays] = useState("7");
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [projectId, setProjectId] = useState("");

  useEffect(() => {
    if (!open || !watch) return;
    setNote(watch.note);
    setReminderDays(String(watch.reminder_days));
    setReminderEnabled(watch.reminder_enabled);
    setProjectId(watch.project_id ?? "");
  }, [open, watch]);

  const mutation = useMutation({
    mutationFn: () =>
      api.updateVenueWatch(watch!.id, {
        note,
        reminder_days: Number(reminderDays) || 0,
        reminder_enabled: reminderEnabled,
        project_id: projectId || null
      }),
    onSuccess: async () => {
      await refresh();
      toast.success(t("venues:toast.watchUpdated"));
      onOpenChange(false);
    },
    onError: () => toast.error(t("venues:toast.failed"))
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("venues:forms.watchTitle")}
      description={watch?.title}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("venues:actions.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            disabled={!watch}
            onClick={() => mutation.mutate()}
          >
            {t("venues:actions.save")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t("venues:forms.note")} htmlFor="watch-note">
          <AppTextarea
            id="watch-note"
            value={note}
            showCount
            maxLength={5000}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
        <Field label={t("venues:forms.reminderDays")} htmlFor="watch-reminder">
          <AppInput
            id="watch-reminder"
            type="number"
            min={0}
            max={365}
            value={reminderDays}
            onChange={(event) => setReminderDays(event.target.value)}
          />
        </Field>
        <AppSwitch
          className="rounded-xl border border-line bg-sidebar/50 px-3 py-2.5"
          checked={reminderEnabled}
          onCheckedChange={setReminderEnabled}
          label={t("venues:watchlist.reminder", {
            count: Number(reminderDays) || 0
          })}
        />
        <Field label={t("venues:forms.project")} htmlFor="watch-project">
          <AppSelect
            id="watch-project"
            value={projectId || "__none__"}
            onValueChange={(value) =>
              setProjectId(value === "__none__" ? "" : value)
            }
            options={[
              { value: "__none__", label: t("venues:watchlist.noProject") },
              ...projects.map((project) => ({
                value: project.id,
                label: project.name
              }))
            ]}
          />
        </Field>
      </div>
    </Dialog>
  );
}

export function CsvImportDialog({
  open,
  onOpenChange
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation(["venues", "common"]);
  const refresh = useRefreshVenuesQueries();
  const [kind, setKind] = useState("conferences");
  const [file, setFile] = useState<File | null>(null);
  const mutation = useMutation({
    mutationFn: () => api.importVenuesCsv(kind, file!),
    onSuccess: async (result) => {
      await refresh();
      toast.success(
        t("venues:toast.imported", {
          created: result.created,
          updated: result.updated,
          skipped: result.skipped
        })
      );
      onOpenChange(false);
      setFile(null);
    },
    onError: () => toast.error(t("venues:toast.failed"))
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("venues:csv.title")}
      description={t("venues:csv.hint")}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("venues:actions.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            disabled={!file}
            onClick={() => mutation.mutate()}
          >
            {t("venues:actions.importCsv")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t("venues:csv.kind")} htmlFor="csv-kind">
          <AppSelect
            id="csv-kind"
            value={kind}
            onValueChange={setKind}
            options={[
              { value: "conferences", label: t("venues:csv.conferences") },
              { value: "journals", label: t("venues:csv.journals") },
              {
                value: "special_issues",
                label: t("venues:csv.special_issues")
              },
              {
                value: "journal_evaluations",
                label: t("venues:csv.journal_evaluations")
              }
            ]}
          />
        </Field>
        <label
          htmlFor="venue-csv-file"
          className="flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-line bg-sidebar/45 px-4 text-center transition hover:border-primary/30 hover:bg-surface-hover"
        >
          <FileUp className="mb-2 h-6 w-6 text-primary" aria-hidden="true" />
          <span className="text-[12px] font-medium text-ink">
            {file?.name ?? t("venues:csv.file")}
          </span>
          <input
            id="venue-csv-file"
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </label>
      </div>
    </Dialog>
  );
}

export function VenueSourcesDialog({
  open,
  onOpenChange
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation(["venues", "common"]);
  const refresh = useRefreshVenuesQueries();
  const syncStatusQuery = useQuery({
    queryKey: ["venues", "sync-status"],
    queryFn: api.venueSyncStatus,
    enabled: open,
    refetchInterval: open ? 3000 : false
  });
  const logsQuery = useQuery({
    queryKey: ["venues", "update-logs"],
    queryFn: api.venueUpdateLogs,
    enabled: open,
    refetchInterval: open ? 5000 : false
  });
  const refreshMutation = useMutation({
    mutationFn: () => api.refreshVenues(),
    onSuccess: async (result) => {
      await refresh();
      if (result.status === "not_configured") {
        toast.info(t("venues:toast.refreshedUnavailable"));
      } else {
        toast.success(
          t("venues:toast.syncCompleted", {
            created: result.created_count,
            updated: result.updated_count,
            failed: result.failed_count
          })
        );
      }
    },
    onError: () => toast.error(t("venues:toast.failed"))
  });
  const refreshSourceMutation = useMutation({
    mutationFn: api.refreshVenueSource,
    onSuccess: async (result) => {
      await refresh();
      if (result.status === "failed") {
        toast.error(result.results[0]?.message ?? t("venues:toast.failed"));
      } else {
        toast.success(t("venues:sources.refreshSource"));
      }
    },
    onError: () => toast.error(t("venues:toast.failed"))
  });
  const sourceMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      api.updateVenueSource(id, { enabled }),
    onSuccess: async () => {
      await refresh();
    },
    onError: () => toast.error(t("venues:toast.failed"))
  });
  const hasAutomatic = useMemo(
    () =>
      (syncStatusQuery.data?.sources ?? []).some(
        (source) =>
          source.configured &&
          source.enabled &&
          ["ccfddl", "openalex"].includes(source.adapter_key)
      ),
    [syncStatusQuery.data?.sources]
  );
  const sourceName = (adapterKey: string, fallback: string) => {
    if (
      ["manual", "csv", "ccfddl", "openalex", "publisher-unverified"].includes(
        adapterKey
      )
    ) {
      return t(`venues:sources.names.${adapterKey}`);
    }
    return fallback;
  };
  const logName = (name: string) => {
    if (["all-sources", "configured-sources"].includes(name)) {
      return t(`venues:sources.names.${name}`);
    }
    if (name === "Manual entry") return t("venues:sources.names.manual");
    if (name === "CSV import") return t("venues:sources.names.csv");
    if (name === "CCFDDL") return t("venues:sources.names.ccfddl");
    if (name === "OpenAlex") return t("venues:sources.names.openalex");
    if (name === "Publisher Special Issues") {
      return t("venues:sources.names.publisher-unverified");
    }
    return name;
  };
  const statusTone = (status: string) =>
    status === "completed" || status === "available"
      ? "mint"
      : status === "failed"
        ? "red"
        : status === "running"
          ? "blue"
          : "gray";
  const sourceStatus = (status: string) =>
    t(`venues:sources.status.${status}`, {
      defaultValue: t("venues:sources.status.not_configured")
    });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("venues:sources.title")}
      size="lg"
      footer={
        <Button
          variant="primary"
          loading={refreshMutation.isPending}
          disabled={!hasAutomatic}
          icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
          onClick={() => refreshMutation.mutate()}
        >
          {t("venues:sources.refreshAll")}
        </Button>
      }
    >
      <div className="space-y-4">
        {!hasAutomatic ? (
          <AppAlert
            tone="info"
            title={t("venues:sources.refreshUnavailable")}
          >
            {t("venues:sources.description")}
          </AppAlert>
        ) : null}
        {syncStatusQuery.data ? (
          <div className="rounded-xl border border-line bg-sidebar/45 px-3 py-2.5 text-[13px] leading-5 text-secondary">
            {t("venues:sources.syncCounts", {
              conferences: syncStatusQuery.data.conference_count,
              editions: syncStatusQuery.data.conference_edition_count,
              journals: syncStatusQuery.data.journal_count,
              specialIssues: syncStatusQuery.data.special_issue_count
            })}
          </div>
        ) : null}
        <div className="space-y-2">
          {(syncStatusQuery.data?.sources ?? []).map((source) => (
            <div
              key={source.id}
              className="rounded-xl border border-line bg-surface p-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  {source.adapter_key === "manual" ? (
                    <Database className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Globe2
                      className={cn(
                        "h-4 w-4",
                        source.last_status === "running" && "animate-spin"
                      )}
                      aria-hidden="true"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1 basis-32">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 break-words text-base font-semibold text-ink">
                      {sourceName(source.adapter_key, source.name)}
                    </p>
                    <Badge className="text-[13px]" tone={statusTone(source.last_status)}>
                      {sourceStatus(source.last_status)}
                    </Badge>
                    {!source.configured ? (
                      <Badge className="text-[13px]" tone="gray">
                        {t("venues:sources.notConfigured")}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-1 break-words text-xs leading-5 text-secondary">
                    {t(`venues:sources.frequencies.${source.update_frequency}`)}
                    {" · "}
                    {source.enabled
                      ? t("venues:sources.enabled")
                      : t("venues:sources.disabled")}
                  </p>
                </div>
                {["ccfddl", "openalex"].includes(source.adapter_key) ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={
                      refreshSourceMutation.isPending &&
                      refreshSourceMutation.variables === source.id
                    }
                    disabled={!source.enabled || source.last_status === "running"}
                    onClick={() => refreshSourceMutation.mutate(source.id)}
                  >
                    {t("venues:sources.refreshSource")}
                  </Button>
                ) : null}
                {!["manual", "csv"].includes(source.adapter_key) ? (
                  <AppSwitch
                    checked={source.enabled}
                    disabled={!source.configured}
                    onCheckedChange={(enabled) =>
                      sourceMutation.mutate({ id: source.id, enabled })
                    }
                    label={sourceName(source.adapter_key, source.name)}
                    className="[&>span:first-child]:sr-only"
                  />
                ) : null}
              </div>
              <div className="mt-2 grid gap-1 border-t border-line/70 pt-2 break-words text-xs leading-5 text-secondary sm:grid-cols-2">
                <span>
                  {source.last_success_at
                    ? t("venues:sources.lastSuccess", {
                        time: relativeTime(source.last_success_at)
                      })
                    : t("venues:sources.never")}
                </span>
                <span>
                  {source.next_run_at
                    ? t("venues:sources.nextRun", {
                        time: relativeTime(source.next_run_at)
                      })
                    : ["manual", "csv"].includes(source.adapter_key)
                      ? t("venues:sources.manualOnly")
                      : source.configured
                        ? t("venues:sources.status.idle")
                        : t("venues:sources.status.not_configured")}
                </span>
                {source.last_item_count > 0 ? (
                  <span>
                    {t("venues:sources.lastItemCount", {
                      count: source.last_item_count
                    })}
                  </span>
                ) : null}
                {source.last_error ? (
                  <span className="text-danger">
                    {t("venues:sources.error", {
                      message:
                        source.adapter_key === "publisher-unverified"
                          ? t("venues:journal.specialIssueSyncUnavailable")
                          : source.last_error
                    })}
                  </span>
                ) : null}
              </div>
            </div>
          ))}
        </div>
        <div>
          <h3 className="text-base font-semibold text-ink">
            {t("venues:sources.history")}
          </h3>
          <div className="mt-2 overflow-hidden rounded-xl border border-line">
            {(logsQuery.data ?? []).length ? (
              logsQuery.data!.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-3 py-2.5 text-[13px] last:border-b-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-ink">
                        {logName(log.source_name)}
                      </span>
                      <Badge className="text-[13px]" tone={statusTone(log.status)}>
                        {t(`venues:sources.logStatus.${log.status}`)}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-secondary">
                      {t("venues:sources.trigger", {
                        trigger: t(
                          `venues:sources.triggers.${log.trigger}`,
                          { defaultValue: log.trigger }
                        )
                      })}
                    </p>
                  </div>
                  <div className="text-right break-words text-xs leading-5 text-secondary">
                    <p>
                      {t("venues:sources.created", {
                        count: log.created_count
                      })}
                      {" · "}
                      {t("venues:sources.updated", {
                        count: log.updated_count
                      })}
                    </p>
                    <p>{relativeTime(log.started_at)}</p>
                  </div>
                </div>
              ))
            ) : (
              <p className="px-3 py-6 text-center text-sm text-secondary">
                {t("venues:sources.noHistory")}
              </p>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
