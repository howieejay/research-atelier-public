import {
  type ComponentProps,
  type ReactNode,
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths
} from "date-fns";
import {
  BookOpen,
  CalendarDays,
  CalendarRange,
  Award,
  ChevronLeft,
  ChevronRight,
  Database,
  ExternalLink,
  FileUp,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Star,
  Trash2
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { DateNavigation } from "@/components/ui/date-navigation";
import { Button } from "@/components/ui/button";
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
import { MetricCard } from "@/components/ui/metric-card";
import { MetricDetailsDialog } from "@/components/ui/metric-details-dialog";
import { PageHeader } from "@/components/ui/page-header";
import { AppCombobox } from "@/components/ui/combobox";
import { AppSelect } from "@/components/ui/select";
import { AppToast as toast } from "@/components/ui/toast";
import {
  ConferenceDialog,
  CsvImportDialog,
  JournalDialog,
  SpecialIssueDialog,
  VenueSourcesDialog,
  WatchDialog
} from "@/features/venues/venue-forms";
import { api } from "@/lib/api";
import type {
  Conference,
  DeadlineState,
  Journal,
  SpecialIssue,
  VenueDeadlineItem,
  VenueWatch,
  VerificationStatus
} from "@/lib/types";
import {
  cn,
  formatLocalDate,
  relativeTime,
  toIsoDate
} from "@/lib/utils";

type VenueTab = "conferences" | "journals" | "deadlines" | "watchlist";
const DEADLINES_PER_PAGE = 2;
type DeleteTarget = {
  kind: "conference" | "journal" | "special_issue";
  id: string;
  title: string;
};

const JournalDetailDialog = lazy(() =>
  import("@/features/venues/journal-evaluation-dialog").then((module) => ({
    default: module.JournalDetailDialog
  }))
);

const verificationTone: Record<
  VerificationStatus,
  "mint" | "cream" | "red" | "gray"
> = {
  verified: "mint",
  pending: "cream",
  source_error: "red",
  expired: "red",
  inactive: "gray"
};

const deadlineTone: Record<
  DeadlineState,
  "red" | "cream" | "blue" | "mint" | "gray"
> = {
  expired: "red",
  today: "red",
  within_3_days: "cream",
  within_7_days: "cream",
  within_30_days: "blue",
  later: "mint",
  unconfirmed: "gray"
};

function VenueBadge({ className, ...props }: ComponentProps<typeof Badge>) {
  return <Badge {...props} className={cn("h-auto min-h-6 max-w-full py-0.5 text-[13px] leading-[18px] [overflow-wrap:anywhere]", className)} />;
}

function VerificationBadge({ status }: { status: VerificationStatus }) {
  const { t } = useTranslation("venues");
  return (
    <VenueBadge tone={verificationTone[status]}>
      {t(`verification.${status}`)}
    </VenueBadge>
  );
}

function DeadlineBadge({
  state,
  days
}: {
  state: DeadlineState;
  days: number | null;
}) {
  const { t } = useTranslation("venues");
  const label =
    state === "expired"
      ? t("deadline.expired")
      : state === "today"
        ? t("deadline.todayLabel")
        : state === "within_3_days"
          ? t("deadline.within3")
          : state === "within_7_days"
            ? t("deadline.within7")
            : state === "within_30_days"
              ? t("deadline.within30")
              : state === "later"
                ? t("deadline.later")
                : t("deadline.unconfirmed");
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <VenueBadge tone={deadlineTone[state]}>{label}</VenueBadge>
      {days !== null && days >= 0 && state !== "unconfirmed" ? (
        <span className="text-[13px] text-secondary">
          {t("deadline.daysLeft", { count: days })}
        </span>
      ) : days !== null && days < 0 ? (
        <span className="text-[13px] text-secondary">
          {t("deadline.daysAgo", { count: Math.abs(days) })}
        </span>
      ) : null}
    </div>
  );
}

function VenueActionMenu({
  onEdit,
  onDelete,
  onWatch,
  onRankings,
  website,
  watched
}: {
  onEdit: () => void;
  onDelete: () => void;
  onWatch: () => void;
  onRankings?: () => void;
  website?: string | null;
  watched: boolean;
}) {
  const { t } = useTranslation("venues");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="icon"
          className="h-8 w-8 shrink-0"
          aria-label={t("actions.more")}
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil className="h-4 w-4" aria-hidden="true" />
          {t("actions.edit")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onWatch}>
          <Star className="h-4 w-4" aria-hidden="true" />
          {watched ? t("actions.manageWatch") : t("actions.watch")}
        </DropdownMenuItem>
        {onRankings ? (
          <DropdownMenuItem onSelect={onRankings}>
            <Award className="h-4 w-4" aria-hidden="true" />
            {t("journalRankings.rankingHistory")}
          </DropdownMenuItem>
        ) : null}
        {isWebUrl(website) ? (
          <DropdownMenuItem asChild>
            <a href={website} target="_blank" rel="noreferrer">
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              {t("actions.openWebsite")}
            </a>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive onSelect={onDelete}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          {t("actions.delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function OfficialWebsiteButton({ url }: { url: string | null }) {
  const { t } = useTranslation("venues");
  if (!isWebUrl(url)) return null;
  return (
    <Button asChild size="sm" variant="secondary" className="min-h-9 whitespace-nowrap px-2.5 text-[13px]">
      <a href={url} target="_blank" rel="noreferrer">
        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        {t("actions.openWebsite")}
      </a>
    </Button>
  );
}

function isWebUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    return ["http:", "https:"].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

function WatchButton({
  watched,
  onClick
}: {
  watched: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation("venues");
  return (
    <Button
      variant={watched ? "secondary" : "ghost"}
      size="sm"
      className={cn("min-h-9 whitespace-nowrap px-2.5 text-[13px]", watched && "text-primary")}
      icon={
        <Star
          className={cn("h-3.5 w-3.5", watched && "fill-current")}
          aria-hidden="true"
        />
      }
      onClick={onClick}
    >
      {watched ? t("actions.unwatch") : t("actions.watch")}
    </Button>
  );
}

function VenueCardContent({
  icon,
  title,
  subtitle,
  actions,
  children
}: {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  actions: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5">
      <div className="row-start-1 sm:row-span-2 sm:self-start">{icon}</div>
      <p className="col-start-2 row-start-1 break-words text-base font-semibold leading-6 text-ink">{title}</p>
      <div className="col-start-3 row-start-1">{actions}</div>
      {subtitle ? (
        <p className="col-span-full row-start-2 mt-1 break-words text-sm leading-5 text-secondary sm:col-[2/-1] sm:mt-0">{subtitle}</p>
      ) : null}
      <div className="col-span-full row-start-3 min-w-0 sm:col-[2/-1]">{children}</div>
    </div>
  );
}

function ConferenceCard({
  conference,
  onEdit,
  onDelete,
  onToggleWatch,
  onManageWatch
}: {
  conference: Conference;
  onEdit: () => void;
  onDelete: () => void;
  onToggleWatch: () => void;
  onManageWatch: () => void;
}) {
  const { t } = useTranslation("venues");
  return (
    <Card
      data-conference-card
      className="min-w-0 p-3 transition hover:-translate-y-0.5 hover:border-primary/20 hover:shadow-raised"
    >
      <VenueCardContent
        title={conference.current_edition_year ? `${conference.short_name} ${conference.current_edition_year}` : conference.short_name}
        subtitle={conference.full_name}
        icon={
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <CalendarRange className="h-[18px] w-[18px]" aria-hidden="true" />
          </div>
        }
        actions={
          <VenueActionMenu
            onEdit={onEdit}
            onDelete={onDelete}
            onWatch={onManageWatch}
            watched={conference.is_watched}
          />
        }
      >
        <div className="mt-2 flex flex-wrap gap-1.5">
          {conference.primary_field ? (
            <VenueBadge tone="blue">{conference.primary_field}</VenueBadge>
          ) : null}
          {conference.ccf_rank ? (
            <VenueBadge tone="purple">CCF {conference.ccf_rank}</VenueBadge>
          ) : null}
          {conference.edition_count ? (
            <VenueBadge tone="gray">
              {t("conference.editionCount", {
                count: conference.edition_count
              })}
            </VenueBadge>
          ) : null}
          <VerificationBadge status={conference.verification_status} />
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 border-t border-line pt-2 text-sm">
          <div className="min-w-0 flex-[2_1_16rem]">
            <p className="text-[13px] text-secondary">{t("conference.deadline")}</p>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className="font-medium text-ink">
                {conference.next_deadline_at || conference.paper_deadline
                  ? formatLocalDate(
                      conference.next_deadline_at ?? conference.paper_deadline!,
                      undefined,
                      "short"
                    )
                  : t("conference.notConfirmed")}
              </p>
              {conference.next_deadline_timezone ? (
                <span className="text-xs text-secondary">{conference.next_deadline_timezone}</span>
              ) : null}
              <DeadlineBadge state={conference.deadline_state} days={conference.days_remaining} />
            </div>
          </div>
          <div className="min-w-0 flex-[1_1_9rem]">
            <p className="text-[13px] text-secondary">
              {conference.conference_date_text
                ? t("conference.currentEdition")
                : t("conference.location")}
            </p>
            <p className="mt-0.5 break-words text-ink">
              {conference.conference_date_text ||
                conference.location ||
                conference.country ||
                "—"}
            </p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          {conference.last_synced_at ? (
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs leading-5 text-secondary">
              <span className="min-w-0 break-words">
                {t("conference.source", {
                  source: conference.external_source === "ccfddl" ? t("sources.names.ccfddl") : conference.source_name
                })}
              </span>
              <span>{t("conference.synced", { time: relativeTime(conference.last_synced_at) })}</span>
            </div>
          ) : null}
          <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
            <OfficialWebsiteButton url={conference.official_website} />
            <WatchButton watched={conference.is_watched} onClick={onToggleWatch} />
          </div>
        </div>
      </VenueCardContent>
    </Card>
  );
}

function JournalCard({
  journal,
  onEdit,
  onDelete,
  onToggleWatch,
  onManageWatch,
  onRankings
}: {
  journal: Journal;
  onEdit: () => void;
  onDelete: () => void;
  onToggleWatch: () => void;
  onManageWatch: () => void;
  onRankings: () => void;
}) {
  const { t } = useTranslation("venues");
  return (
    <Card
      data-journal-card
      className="min-w-0 p-3 transition hover:-translate-y-0.5 hover:border-primary/20 hover:shadow-raised"
    >
      <VenueCardContent
        title={journal.abbreviation || journal.journal_name}
        subtitle={journal.abbreviation && journal.abbreviation !== journal.journal_name ? journal.journal_name : undefined}
        icon={
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-mint/15 text-mint-strong dark:text-mint">
            <BookOpen className="h-[18px] w-[18px]" aria-hidden="true" />
          </div>
        }
        actions={
          <VenueActionMenu
            onEdit={onEdit}
            onDelete={onDelete}
            onWatch={onManageWatch}
            onRankings={onRankings}
            watched={journal.is_watched}
          />
        }
      >
        <div className="mt-2 flex flex-wrap gap-1.5">
          {journal.primary_field ? (
            <VenueBadge tone="blue">{journal.primary_field}</VenueBadge>
          ) : null}
          {journal.evaluations.length ? (
            journal.evaluations
              .filter(
                (evaluation, index, evaluations) =>
                  evaluations.findIndex(
                    (item) =>
                      item.ranking_system === evaluation.ranking_system
                  ) === index
              )
              .slice(0, 4)
              .map((evaluation) => (
                <VenueBadge
                  key={evaluation.id}
                  tone={
                    evaluation.verification_status === "verified"
                      ? "mint"
                      : evaluation.ranking_category === "not_indexed"
                        ? "gray"
                        : "cream"
                  }
                >
                  {t(`journalRankings.systems.${evaluation.ranking_system}`, {
                    defaultValue: evaluation.ranking_system
                  })}
                  {" · "}
                  {evaluation.ranking_category === "indexed"
                    ? t("journalRankings.categories.indexed")
                    : evaluation.ranking_category === "not_indexed"
                      ? t("journalRankings.categories.not_indexed")
                      : t("journalRankings.categories." + evaluation.ranking_category, {
                          defaultValue: evaluation.ranking_category
                        })}
                </VenueBadge>
              ))
          ) : (
            <VenueBadge tone="gray">{t("journal.noVerifiedEvaluation")}</VenueBadge>
          )}
          {journal.is_managed ? (
            <VenueBadge tone="gray">{t("journal.metadataSource")}</VenueBadge>
          ) : null}
          <VerificationBadge status={journal.verification_status} />
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-line pt-2">
          <div className="min-w-0 break-words text-[13px] leading-5 text-secondary">
            <span>{journal.publisher || "—"}</span>
            <span className="mx-1.5 text-line">·</span>
            <span>
              {t("journal.specialIssueCount", {
                count: journal.special_issue_count
              })}
            </span>
            {journal.works_count ? (
              <>
                <span className="mx-1.5 text-line">·</span>
                <span>
                  {t("journal.worksCount", {
                    count: journal.works_count
                  })}
                </span>
              </>
            ) : null}
          </div>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="min-h-9 px-2 text-[13px]"
              icon={<Award className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={onRankings}
            >
              {t("journal.rankingHistory")}
            </Button>
            <OfficialWebsiteButton url={journal.official_website} />
            <WatchButton watched={journal.is_watched} onClick={onToggleWatch} />
          </div>
        </div>
        {journal.last_synced_at ? (
          <div className="mt-1 flex min-w-0 flex-wrap gap-x-2 gap-y-0.5 break-words text-xs leading-5 text-secondary">
            <span>
              {t("conference.source", {
                source:
                  journal.external_source === "openalex"
                    ? t("sources.names.openalex")
                    : journal.source_name
              })}
            </span>
            <span>
              {t("conference.synced", {
                time: relativeTime(journal.last_synced_at)
              })}
            </span>
            {journal.h_index ? (
              <span>
                {t("journal.hIndex", { value: journal.h_index })}
              </span>
            ) : null}
          </div>
        ) : null}
      </VenueCardContent>
    </Card>
  );
}

function SpecialIssueCard({
  issue,
  onEdit,
  onDelete,
  onToggleWatch,
  onManageWatch
}: {
  issue: SpecialIssue;
  onEdit: () => void;
  onDelete: () => void;
  onToggleWatch: () => void;
  onManageWatch: () => void;
}) {
  const { t } = useTranslation("venues");
  return (
    <Card className="min-w-0 p-3 transition hover:border-primary/20 hover:shadow-raised">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-words text-base font-semibold leading-6 text-ink">
            {issue.special_issue_name}
          </p>
          <p className="break-words text-sm leading-5 text-secondary">
            {issue.journal_abbreviation || issue.journal_name}
          </p>
        </div>
        <VenueActionMenu
          onEdit={onEdit}
          onDelete={onDelete}
          onWatch={onManageWatch}
          website={issue.official_source_url}
          watched={issue.is_watched}
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <VerificationBadge status={issue.verification_status} />
        {issue.research_fields.slice(0, 2).map((field) => (
          <VenueBadge key={field} tone="blue">
            {field}
          </VenueBadge>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-3 gap-y-1 border-t border-line pt-2">
        <div>
          <p className="text-[13px] text-secondary">{t("forms.submissionDeadline")}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-sm font-medium text-ink">
              {issue.submission_deadline
                ? formatLocalDate(issue.submission_deadline, undefined, "short")
                : t("conference.notConfirmed")}
            </p>
            <DeadlineBadge
              state={issue.deadline_state}
              days={issue.days_remaining}
            />
          </div>
        </div>
        <WatchButton watched={issue.is_watched} onClick={onToggleWatch} />
      </div>
    </Card>
  );
}

type VenueMetric = "watchedConferences" | "watchedJournals" | "upcoming30" | "expired";

export function VenuesPage() {
  const { t, i18n } = useTranslation(["venues", "common"]);
  const queryClient = useQueryClient();
  const locale = i18n.resolvedLanguage ?? "zh-CN";
  const [tab, setTab] = useState<VenueTab>("conferences");
  const [metric, setMetric] = useState<VenueMetric | null>(null);
  const [conferenceQuery, setConferenceQuery] = useState("");
  const [journalQuery, setJournalQuery] = useState("");
  const [specialQuery, setSpecialQuery] = useState("");
  const [fieldFilter, setFieldFilter] = useState("");
  const [rankFilter, setRankFilter] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [journalPublisher, setJournalPublisher] = useState("");
  const [journalField, setJournalField] = useState("");
  const [journalRankingSystem, setJournalRankingSystem] = useState("");
  const [journalRankingCategory, setJournalRankingCategory] = useState("");
  const [journalRankingYear, setJournalRankingYear] = useState("");
  const [visibleConferences, setVisibleConferences] = useState(24);
  const [visibleJournals, setVisibleJournals] = useState(24);
  const [sort, setSort] = useState<"deadline" | "updated_at">("deadline");
  const [conferenceDialogOpen, setConferenceDialogOpen] = useState(false);
  const [journalDialogOpen, setJournalDialogOpen] = useState(false);
  const [specialDialogOpen, setSpecialDialogOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [editingConference, setEditingConference] = useState<Conference | null>(null);
  const [editingJournal, setEditingJournal] = useState<Journal | null>(null);
  const [editingSpecial, setEditingSpecial] = useState<SpecialIssue | null>(null);
  const [watchTarget, setWatchTarget] = useState<VenueWatch | null>(null);
  const [rankingJournal, setRankingJournal] = useState<Journal | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [calendarMonth, setCalendarMonth] = useState(startOfMonth(new Date()));
  const [selectedDay, setSelectedDay] = useState(new Date());
  const [deadlinePage, setDeadlinePage] = useState(0);
  const today = new Date();
  const viewingToday = isSameMonth(calendarMonth, today) && isSameDay(selectedDay, today);

  const calendarStart = startOfWeek(startOfMonth(calendarMonth), {
    weekStartsOn: 1
  });
  const calendarEnd = endOfWeek(endOfMonth(calendarMonth), { weekStartsOn: 1 });

  const syncStatusQuery = useQuery({
    queryKey: ["venues", "sync-status"],
    queryFn: api.venueSyncStatus,
    refetchInterval: 5000
  });
  const syncRunning = Boolean(syncStatusQuery.data?.running_source_keys.length);
  const previousRunning = useRef(false);

  useEffect(() => {
    if (previousRunning.current && !syncRunning) {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["venues"] }),
        queryClient.invalidateQueries({ queryKey: ["project-venues"] })
      ]);
    }
    previousRunning.current = syncRunning;
  }, [queryClient, syncRunning]);

  const overviewQuery = useQuery({
    queryKey: ["venues", "overview"],
    queryFn: api.venuesOverview,
    refetchInterval: syncRunning ? 3000 : false
  });
  const conferenceFacetsQuery = useQuery({
    queryKey: ["venues", "conference-facets"],
    queryFn: api.conferenceFacets,
    refetchInterval: syncRunning ? 5000 : false
  });
  const journalFacetsQuery = useQuery({
    queryKey: ["venues", "journal-facets"],
    queryFn: api.journalFacets,
    refetchInterval: syncRunning ? 5000 : false
  });
  const conferencesQuery = useQuery({
    placeholderData: keepPreviousData,
    queryKey: [
      "venues",
      "conferences",
      conferenceQuery,
      fieldFilter,
      rankFilter,
      yearFilter,
      sort
    ],
    queryFn: () =>
      api.listConferences({
        q: conferenceQuery,
        research_field: fieldFilter,
        ccf_rank: rankFilter,
        year: yearFilter ? Number(yearFilter) : undefined,
        sort,
        order: sort === "deadline" ? "asc" : "desc",
        limit: 500
      }),
    refetchInterval: syncRunning ? 3000 : false
  });
  const journalsQuery = useQuery({
    placeholderData: keepPreviousData,
    queryKey: [
      "venues",
      "journals",
      journalQuery,
      journalPublisher,
      journalField,
      journalRankingSystem,
      journalRankingCategory,
      journalRankingYear
    ],
    queryFn: () =>
      api.listJournals({
        q: journalQuery,
        publisher: journalPublisher,
        research_field: journalField,
        ranking_system: journalRankingSystem,
        ranking_category: journalRankingCategory,
        ranking_year: journalRankingYear
          ? Number(journalRankingYear)
          : undefined,
        limit: 500
      }),
    refetchInterval: syncRunning ? 3000 : false
  });
  const specialIssuesQuery = useQuery({
    queryKey: ["venues", "special-issues", specialQuery],
    queryFn: () =>
      api.listSpecialIssues({ q: specialQuery, limit: 300 }),
    refetchInterval: syncRunning ? 3000 : false
  });
  const watchlistQuery = useQuery({
    queryKey: ["venues", "watchlist"],
    queryFn: api.venueWatchlist
  });
  const deadlinesQuery = useQuery({
    queryKey: [
      "venues",
      "deadlines",
      toIsoDate(calendarStart),
      toIsoDate(calendarEnd)
    ],
    queryFn: () =>
      api.venueDeadlines({
        start: toIsoDate(calendarStart),
        end: toIsoDate(calendarEnd),
        include_expired: true
      })
  });
  const isExpiredMetric = metric === "expired";
  const metricStart = toIsoDate(isExpiredMetric ? addDays(today, -365) : today);
  const metricEnd = toIsoDate(addDays(today, isExpiredMetric ? -1 : 30));
  const metricDeadlinesQuery = useQuery({
    queryKey: ["venues", "deadlines", metricStart, metricEnd],
    queryFn: () => api.venueDeadlines({ start: metricStart, end: metricEnd, include_expired: true }),
    enabled: isExpiredMetric || metric === "upcoming30"
  });
  const projectsQuery = useQuery({
    queryKey: ["projects", "venue-form-options"],
    queryFn: () => api.listProjects({ limit: 200 })
  });

  const conferences = useMemo(
    () => conferencesQuery.data?.items ?? [],
    [conferencesQuery.data?.items]
  );
  const journals = useMemo(
    () => journalsQuery.data?.items ?? [],
    [journalsQuery.data?.items]
  );
  const specialIssues = specialIssuesQuery.data?.items ?? [];
  const watches = watchlistQuery.data?.items ?? [];
  const deadlines = deadlinesQuery.data?.items ?? [];
  const watchedType =
    metric === "watchedConferences" ? "conference" :
    metric === "watchedJournals" ? "journal" : null;
  const metricQuery = watchedType ? watchlistQuery : metricDeadlinesQuery;
  const metricRows = watchedType
    ? watchlistQuery.data?.items.filter((watch) => watch.entity_type === watchedType)
    : metricDeadlinesQuery.data?.items.map((deadline) => ({
        id: deadline.id,
        title: deadline.title,
        href: isWebUrl(deadline.source_url) ? deadline.source_url : undefined,
        onSelect: () => {
          const day = parseISO(deadline.due_date);
          setCalendarMonth(startOfMonth(day));
          chooseDeadlineDay(day);
          const sameDay = metricDeadlinesQuery.data?.items.filter((item) => item.due_date === deadline.due_date) ?? [];
          setDeadlinePage(Math.floor(Math.max(0, sameDay.findIndex((item) => item.id === deadline.id)) / DEADLINES_PER_PAGE));
          setTab("deadlines");
          setMetric(null);
        },
        detail: [deadline.subtitle, deadline.due_date].filter(Boolean).join(" · ")
      }));
  const projects = projectsQuery.data?.items ?? [];
  const shownConferences = conferences.slice(0, visibleConferences);
  const shownJournals = journals.slice(0, visibleJournals);

  useEffect(() => {
    setVisibleConferences(24);
  }, [conferenceQuery, fieldFilter, rankFilter, yearFilter, sort]);

  useEffect(() => {
    setVisibleJournals(24);
  }, [
    journalQuery,
    journalPublisher,
    journalField,
    journalRankingSystem,
    journalRankingCategory,
    journalRankingYear
  ]);

  const fields = conferenceFacetsQuery.data?.research_fields ?? [];
  const ranks = conferenceFacetsQuery.data?.ccf_ranks ?? [];
  const years = conferenceFacetsQuery.data?.years ?? [];
  const publishers = journalFacetsQuery.data?.publishers ?? [];
  const journalFields = journalFacetsQuery.data?.research_fields ?? [];
  const rankingCategories = journalRankingSystem
    ? journalFacetsQuery.data?.ranking_categories_by_system?.[journalRankingSystem] ?? []
    : journalFacetsQuery.data?.ranking_categories ?? [];

  const watchMutation = useMutation({
    mutationFn: async ({
      entityType,
      entityId,
      existing
    }: {
      entityType: "conference" | "journal" | "special_issue";
      entityId: string;
      existing?: VenueWatch;
    }) =>
      existing
        ? api.removeVenueWatch(existing.id)
        : api.createVenueWatch({ entity_type: entityType, entity_id: entityId }),
    onSuccess: async (_data, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["venues"] }),
        queryClient.invalidateQueries({ queryKey: ["project-venues"] })
      ]);
      toast.success(
        variables.existing ? t("venues:toast.unwatched") : t("venues:toast.watched")
      );
    },
    onError: () => toast.error(t("venues:toast.failed"))
  });

  const deleteMutation = useMutation({
    mutationFn: async (target: DeleteTarget) => {
      if (target.kind === "conference") {
        return api.archiveConference(target.id);
      }
      if (target.kind === "journal") {
        return api.archiveJournal(target.id);
      }
      return api.archiveSpecialIssue(target.id);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["venues"] }),
        queryClient.invalidateQueries({ queryKey: ["project-venues"] })
      ]);
      setDeleteTarget(null);
      toast.success(t("venues:toast.deleted"));
    },
    onError: () => toast.error(t("venues:toast.failed"))
  });

  const refreshMutation = useMutation({
    mutationFn: () => api.refreshVenues(),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["venues"] });
      if (result.status === "not_configured") {
        toast.info(t("venues:toast.refreshedUnavailable"));
      } else if (result.status === "failed") {
        toast.error(result.message);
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

  const findWatch = (
    entityType: VenueWatch["entity_type"],
    entityId: string
  ) => watches.find(
    (watch) =>
      watch.entity_type === entityType && watch.entity_id === entityId
  );

  const openManageWatch = (
    entityType: VenueWatch["entity_type"],
    entityId: string
  ) => {
    const watch = findWatch(entityType, entityId);
    if (watch) {
      setWatchTarget(watch);
    }
  };

  const toggleWatch = (
    entityType: VenueWatch["entity_type"],
    entityId: string
  ) =>
    watchMutation.mutate({
      entityType,
      entityId,
      existing: findWatch(entityType, entityId)
    });

  const openCreate = () => {
    if (tab === "conferences") {
      setEditingConference(null);
      setConferenceDialogOpen(true);
    } else if (tab === "journals") {
      setEditingJournal(null);
      setJournalDialogOpen(true);
    } else {
      setEditingSpecial(null);
      setSpecialDialogOpen(true);
    }
  };

  const selectedDeadlines = deadlines.filter((deadline) =>
    isSameDay(parseISO(deadline.due_date), selectedDay)
  );
  const deadlinePageCount = Math.ceil(selectedDeadlines.length / DEADLINES_PER_PAGE);
  const currentDeadlinePage = Math.min(deadlinePage, Math.max(0, deadlinePageCount - 1));
  const deadlinePageStart = currentDeadlinePage * DEADLINES_PER_PAGE;

  function chooseDeadlineDay(day: Date) {
    setSelectedDay(day);
    setDeadlinePage(0);
  }
  const calendarDays = eachDayOfInterval({
    start: calendarStart,
    end: calendarEnd
  });
  const weekdayLabels = calendarDays.slice(0, 7).map((day) =>
    new Intl.DateTimeFormat(locale, { weekday: "short" }).format(day)
  );

  const loading =
    overviewQuery.isLoading ||
    (tab === "conferences" && conferencesQuery.isLoading) ||
    (tab === "journals" && journalsQuery.isLoading) ||
    (tab === "deadlines" && deadlinesQuery.isLoading) ||
    (tab === "watchlist" && watchlistQuery.isLoading);
  const failed =
    overviewQuery.isError ||
    (tab === "conferences" && conferencesQuery.isError) ||
    (tab === "journals" && journalsQuery.isError) ||
    (tab === "deadlines" && deadlinesQuery.isError) ||
    (tab === "watchlist" && watchlistQuery.isError);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("venues:title")}
        actions={
          <>
            <Button
              variant="ghost"
              icon={<Database className="h-4 w-4" aria-hidden="true" />}
              onClick={() => setSourcesOpen(true)}
            >
              {t("venues:actions.syncCenter")}
            </Button>
            <Button
              variant="secondary"
              icon={<FileUp className="h-4 w-4" aria-hidden="true" />}
              onClick={() => setCsvOpen(true)}
            >
              {t("venues:actions.importCsv")}
            </Button>
            <Button
              variant="secondary"
              loading={refreshMutation.isPending}
              icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
              onClick={() => refreshMutation.mutate()}
            >
              {t("venues:actions.refresh")}
            </Button>
            {tab === "conferences" || tab === "journals" ? (
              <Button
                variant="primary"
                icon={<Plus className="h-4 w-4" aria-hidden="true" />}
                onClick={openCreate}
              >
                {tab === "conferences"
                  ? t("venues:actions.addConference")
                  : t("venues:actions.addJournal")}
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-secondary">
        <div className="flex flex-wrap items-center gap-2">
          <span>
            {t("venues:lastUpdated")}:{" "}
            {overviewQuery.data?.last_updated_at
              ? relativeTime(overviewQuery.data.last_updated_at)
              : t("venues:neverUpdated")}
          </span>
          {syncRunning ? (
            <VenueBadge tone="blue">
              <RefreshCw
                className="mr-1 h-3 w-3 animate-spin"
                aria-hidden="true"
              />
              {t("venues:autoSyncRunning")}
            </VenueBadge>
          ) : null}
        </div>
        <span>
          {t("venues:stats.records", {
            count: (overviewQuery.data?.conference_count ?? 0) +
              (overviewQuery.data?.journal_count ?? 0) +
              (specialIssuesQuery.data?.total ?? 0)
          })}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            key: "watchedConferences" as const,
            value: overviewQuery.data?.watched_conferences ?? 0,
            icon: CalendarRange,
            tone: "bg-primary-soft text-primary"
          },
          {
            key: "watchedJournals" as const,
            value: overviewQuery.data?.watched_journals ?? 0,
            icon: BookOpen,
            tone: "bg-mint/15 text-mint-strong dark:text-mint"
          },
          {
            key: "upcoming30" as const,
            value: overviewQuery.data?.upcoming_30_days ?? 0,
            icon: CalendarDays,
            tone: "bg-cream/20 text-cream-strong dark:text-cream"
          },
          {
            key: "expired" as const,
            value: overviewQuery.data?.expired_deadlines ?? 0,
            icon: RefreshCw,
            tone: "bg-danger/10 text-danger"
          }
        ].map((item) => {
          const Icon = item.icon;
          const label = t("venues:stats." + item.key);
          return (
            <MetricCard
              key={item.key}
              label={label}
              action={{ onClick: () => setMetric(item.key), dialog: true }}
              className="flex items-center gap-3 p-4 pr-8"
            >
              <span
                className={cn(
                  "flex h-10 w-10 items-center justify-center rounded-xl",
                  item.tone
                )}
              >
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[13px] leading-5 text-secondary">{label}</p>
                <p className="mt-0.5 text-2xl font-semibold tracking-[-0.03em] text-ink">
                  {item.value}
                </p>
              </div>
            </MetricCard>
          );
        })}
      </div>

      {metric && (
        <MetricDetailsDialog
          details={{ title: t("venues:stats." + metric), rows: metricRows }}
          failed={metricQuery.isError}
          onRetry={() => void metricQuery.refetch()}
          onClose={() => setMetric(null)}
        />
      )}

      <Card className="overflow-hidden">
        <div className="flex gap-1 overflow-x-auto border-b border-line px-2 pt-2">
          {(
            [
              ["conferences", CalendarRange],
              ["journals", BookOpen],
              ["deadlines", CalendarDays],
              ["watchlist", Star]
            ] as const
          ).map(([id, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              aria-current={tab === id ? "page" : undefined}
              className={cn(
                "relative flex h-10 shrink-0 items-center gap-1.5 rounded-t-lg px-3 text-[13px] font-medium text-secondary transition hover:bg-surface-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                tab === id && "bg-sidebar text-primary"
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {t(`venues:tabs.${id}`)}
              {tab === id ? (
                <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-primary" />
              ) : null}
            </button>
          ))}
        </div>

        <div className="p-4 lg:p-5">
          {failed ? (
            <ErrorState
              description={t("common:errors.loadData")}
              onRetry={() => {
                void overviewQuery.refetch();
                void conferencesQuery.refetch();
                void journalsQuery.refetch();
                void specialIssuesQuery.refetch();
                void watchlistQuery.refetch();
                void deadlinesQuery.refetch();
              }}
            />
          ) : loading ? (
            <div className="grid gap-3 lg:grid-cols-2">
              <Skeleton className="h-48" />
              <Skeleton className="h-48" />
              <Skeleton className="h-48" />
              <Skeleton className="h-48" />
            </div>
          ) : tab === "conferences" ? (
            <div className="space-y-4">
              <div className="flex flex-col gap-2 xl:flex-row xl:items-center">
                <AppSearchInput
                  containerClassName="max-w-xl"
                  value={conferenceQuery}
                  onChange={(event) => setConferenceQuery(event.target.value)}
                  onClear={() => setConferenceQuery("")}
                  placeholder={t("venues:filters.searchConference")}
                />
                <div className="flex flex-wrap gap-2">
                  <AppCombobox
                    value={fieldFilter || "__all__"}
                    placeholder={t("venues:filters.selectField")}
                    onValueChange={(value) =>
                      setFieldFilter(value === "__all__" ? "" : value)
                    }
                    options={[
                      { value: "__all__", label: t("venues:filters.clearFilter") },
                      ...fields.map((field) => ({ value: field, label: field }))
                    ]}
                    className="w-44"
                    aria-label={t("venues:filters.researchField")}
                  />
                  <AppSelect
                    value={rankFilter || "__all__"}
                    placeholder={t("venues:filters.selectRank")}
                    onValueChange={(value) =>
                      setRankFilter(value === "__all__" ? "" : value)
                    }
                    options={[
                      { value: "__all__", label: t("venues:filters.clearFilter") },
                      ...ranks.map((rank) => ({
                        value: rank,
                        label: `CCF ${rank}`
                      }))
                    ]}
                    className="w-36"
                    aria-label={t("venues:filters.ccfRank")}
                  />
                  <AppSelect
                    value={yearFilter || "__all__"}
                    placeholder={t("venues:filters.selectYear")}
                    onValueChange={(value) =>
                      setYearFilter(value === "__all__" ? "" : value)
                    }
                    options={[
                      { value: "__all__", label: t("venues:filters.clearFilter") },
                      ...years.map((year) => ({
                        value: String(year),
                        label: String(year)
                      }))
                    ]}
                    className="w-32"
                    aria-label={t("venues:filters.year")}
                  />
                  <AppSelect
                    value={sort}
                    onValueChange={(value) =>
                      setSort(value as "deadline" | "updated_at")
                    }
                    options={[
                      { value: "deadline", label: t("venues:filters.sortDeadline") },
                      { value: "updated_at", label: t("venues:filters.sortUpdated") }
                    ]}
                    className="w-40"
                  />
                </div>
              </div>
              <div>
                <h2 className="text-base font-semibold text-ink">
                  {t("venues:conference.section")}
                </h2>
              </div>
              {conferencesQuery.isPlaceholderData ? (
                <Skeleton className="h-48" />
              ) : conferences.length ? (
                <>
                  <div className="grid gap-3 lg:grid-cols-2">
                    {shownConferences.map((conference) => (
                      <ConferenceCard
                        key={conference.id}
                        conference={conference}
                        onEdit={() => {
                          setEditingConference(conference);
                          setConferenceDialogOpen(true);
                        }}
                        onDelete={() =>
                          setDeleteTarget({
                            kind: "conference",
                            id: conference.id,
                            title: conference.short_name
                          })
                        }
                        onToggleWatch={() =>
                          toggleWatch("conference", conference.id)
                        }
                        onManageWatch={() =>
                          openManageWatch("conference", conference.id)
                        }
                      />
                    ))}
                  </div>
                  {shownConferences.length < conferences.length ? (
                    <div className="flex justify-center">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setVisibleConferences((count) => count + 24)
                        }
                      >
                        {t("venues:filters.loadMore", {
                          shown: shownConferences.length,
                          total: conferences.length
                        })}
                      </Button>
                    </div>
                  ) : null}
                </>
              ) : (
                <EmptyState
                  icon={<CalendarRange className="h-5 w-5" aria-hidden="true" />}
                  title={t("venues:conference.emptyTitle")}
                  description={t("venues:conference.emptyDescription")}
                />
              )}
            </div>
          ) : tab === "journals" ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-2">
                <AppSearchInput
                  containerClassName="w-72 max-w-full"
                  value={journalQuery}
                  onChange={(event) => setJournalQuery(event.target.value)}
                  onClear={() => setJournalQuery("")}
                  placeholder={t("venues:filters.searchJournal")}
                />
                <AppCombobox
                  value={journalPublisher || "__all__"}
                  placeholder={t("venues:filters.selectPublisher")}
                  onValueChange={(value) =>
                    setJournalPublisher(value === "__all__" ? "" : value)
                  }
                  options={[
                    {
                      value: "__all__",
                      label: t("venues:filters.clearFilter")
                    },
                    ...publishers.map((publisher) => ({
                      value: publisher,
                      label: publisher
                    }))
                  ]}
                  className="w-44"
                  aria-label={t("venues:filters.publisher")}
                />
                <AppCombobox
                  value={journalField || "__all__"}
                  placeholder={t("venues:filters.selectField")}
                  onValueChange={(value) =>
                    setJournalField(value === "__all__" ? "" : value)
                  }
                  options={[
                    { value: "__all__", label: t("venues:filters.clearFilter") },
                    ...journalFields.map((field) => ({
                      value: field,
                      label: field
                    }))
                  ]}
                  className="w-40"
                  aria-label={t("venues:filters.researchField")}
                />
                <AppSelect
                  value={journalRankingSystem || "__all__"}
                  placeholder={t("venues:filters.selectSystem")}
                  onValueChange={(value) => {
                    setJournalRankingSystem(value === "__all__" ? "" : value);
                    setJournalRankingCategory("");
                  }}
                  options={[
                    { value: "__all__", label: t("venues:filters.clearFilter") },
                    ...(journalFacetsQuery.data?.ranking_systems ?? []).map(
                      (system) => ({
                        value: system,
                        label: t(`venues:journalRankings.systems.${system}`, {
                          defaultValue: system
                        })
                      })
                    )
                  ]}
                  className="w-44"
                  aria-label={t("venues:filters.evaluationSystem")}
                />
                <AppSelect
                  value={journalRankingCategory || "__all__"}
                  placeholder={t("venues:filters.selectCategory")}
                  onValueChange={(value) =>
                    setJournalRankingCategory(
                      value === "__all__" ? "" : value
                    )
                  }
                  options={[
                    {
                      value: "__all__",
                      label: t("venues:filters.clearFilter")
                    },
                    ...rankingCategories.map(
                      (category) => ({
                        value: category,
                        label:
                          category === "indexed"
                            ? t("venues:journalRankings.categories.indexed")
                            : category === "not_indexed"
                              ? t(
                                  "venues:journalRankings.categories.not_indexed"
                                )
                              : t("venues:journalRankings.categories." + category, { defaultValue: category })
                      })
                    )
                  ]}
                  className="w-44"
                  aria-label={t("venues:filters.evaluationCategory")}
                />
                <AppSelect
                  value={journalRankingYear || "__all__"}
                  placeholder={t("venues:filters.selectRankingYear")}
                  onValueChange={(value) =>
                    setJournalRankingYear(value === "__all__" ? "" : value)
                  }
                  options={[
                    {
                      value: "__all__",
                      label: t("venues:filters.clearFilter")
                    },
                    ...(journalFacetsQuery.data?.ranking_years ?? []).map(
                      (year) => ({
                        value: String(year),
                        label: String(year)
                      })
                    )
                  ]}
                  className="w-36"
                  aria-label={t("venues:filters.evaluationYear")}
                />
              </div>
              {journalsQuery.isPlaceholderData ? (
                <Skeleton className="h-48" />
              ) : journals.length ? (
                <>
                  <div className="grid gap-3 lg:grid-cols-2">
                    {shownJournals.map((journal) => (
                      <JournalCard
                        key={journal.id}
                        journal={journal}
                        onEdit={() => {
                          setEditingJournal(journal);
                          setJournalDialogOpen(true);
                        }}
                        onDelete={() =>
                          setDeleteTarget({
                            kind: "journal",
                            id: journal.id,
                            title: journal.journal_name
                          })
                        }
                        onToggleWatch={() => toggleWatch("journal", journal.id)}
                        onManageWatch={() =>
                          openManageWatch("journal", journal.id)
                        }
                      onRankings={() => setRankingJournal(journal)}
                      />
                    ))}
                  </div>
                  {shownJournals.length < journals.length ? (
                    <div className="flex justify-center">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setVisibleJournals((count) => count + 24)
                        }
                      >
                        {t("venues:filters.loadMore", {
                          shown: shownJournals.length,
                          total: journals.length
                        })}
                      </Button>
                    </div>
                  ) : null}
                </>
              ) : (
                <EmptyState
                  icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
                  title={t("venues:journal.emptyTitle")}
                  description={t("venues:journal.emptyDescription")}
                />
              )}

              <div className="border-t border-line pt-5">
                <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-ink">
                      {t("venues:journal.specialIssues")}
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <AppSearchInput
                      containerClassName="w-72 max-w-full"
                      value={specialQuery}
                      onChange={(event) => setSpecialQuery(event.target.value)}
                      onClear={() => setSpecialQuery("")}
                      placeholder={t("venues:filters.searchSpecialIssue")}
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                      disabled={!journals.length}
                      onClick={() => {
                        setEditingSpecial(null);
                        setSpecialDialogOpen(true);
                      }}
                    >
                      {t("venues:actions.addSpecialIssue")}
                    </Button>
                  </div>
                </div>
                {specialIssues.length ? (
                  <div className="grid gap-3 lg:grid-cols-2">
                    {specialIssues.map((issue) => (
                      <SpecialIssueCard
                        key={issue.id}
                        issue={issue}
                        onEdit={() => {
                          setEditingSpecial(issue);
                          setSpecialDialogOpen(true);
                        }}
                        onDelete={() =>
                          setDeleteTarget({
                            kind: "special_issue",
                            id: issue.id,
                            title: issue.special_issue_name
                          })
                        }
                        onToggleWatch={() =>
                          toggleWatch("special_issue", issue.id)
                        }
                        onManageWatch={() =>
                          openManageWatch("special_issue", issue.id)
                        }
                      />
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    compact
                    icon={<FileUp className="h-5 w-5" aria-hidden="true" />}
                    title={t("venues:journal.specialIssueEmptyTitle")}
                  />
                )}
              </div>
            </div>
          ) : tab === "deadlines" ? (
            <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
              <div className="rounded-xl border border-line bg-surface p-3 sm:p-4">
                <div className="grid justify-items-center gap-0.5">
                  <p className="text-base font-semibold text-ink">
                    {new Intl.DateTimeFormat(locale, {
                      year: "numeric",
                      month: "long"
                    }).format(calendarMonth)}
                  </p>
                  <DateNavigation
                    previousLabel={t("venues:deadline.previousMonth")}
                    nextLabel={t("venues:deadline.nextMonth")}
                    resetLabel={t(viewingToday ? "common:actions.today" : "common:actions.backToToday")}
                    onPrevious={() => setCalendarMonth(subMonths(calendarMonth, 1))}
                    onNext={() => setCalendarMonth(addMonths(calendarMonth, 1))}
                    onReset={() => {
                      const now = new Date();
                      setCalendarMonth(startOfMonth(now));
                      chooseDeadlineDay(now);
                    }}
                  />
                </div>
                <div className="mt-2 grid grid-cols-7">
                  {weekdayLabels.map((label) => (
                    <div
                      key={label}
                      className="py-1.5 text-center text-xs font-medium text-muted"
                    >
                      {label}
                    </div>
                  ))}
                  {calendarDays.map((day) => {
                    const dayDeadlines = deadlines.filter((deadline) =>
                      isSameDay(parseISO(deadline.due_date), day)
                    );
                    const selected = isSameDay(day, selectedDay);
                    return (
                      <button
                        key={toIsoDate(day)}
                        type="button"
                        onClick={() => chooseDeadlineDay(day)}
                        aria-label={new Intl.DateTimeFormat(locale, {
                          dateStyle: "long"
                        }).format(day)}
                        aria-pressed={selected}
                        className={cn(
                          "relative grid min-h-11 w-full max-w-14 place-items-center justify-self-center rounded-lg text-sm tabular-nums transition hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring sm:min-h-10",
                          !isSameMonth(day, calendarMonth) && "opacity-35",
                          isSameDay(day, today) &&
                            !selected &&
                            "font-semibold text-primary",
                          selected && "bg-primary text-on-primary hover:bg-primary"
                        )}
                      >
                        <span className="leading-none">{format(day, "d")}</span>
                        {dayDeadlines.length ? (
                          <span
                            className={cn(
                              "absolute bottom-1.5 size-1 rounded-full bg-primary",
                              selected && "bg-on-primary"
                            )}
                            aria-label={String(dayDeadlines.length)}
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="min-w-0 rounded-xl border border-line bg-sidebar/45 p-3 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <h3 className="text-base font-semibold text-ink">
                    {t("venues:deadline.selectedDate", {
                      date: new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(selectedDay)
                    })}
                  </h3>
                  {deadlinePageCount > 1 && (
                    <div className="ml-auto flex items-center gap-1 text-[13px] tabular-nums text-secondary">
                      <Button variant="icon" className="size-8" disabled={currentDeadlinePage === 0} aria-label={t("common:actions.previous")} onClick={() => setDeadlinePage(currentDeadlinePage - 1)}>
                        <ChevronLeft className="size-4" aria-hidden="true" />
                      </Button>
                      <span aria-live="polite">{currentDeadlinePage + 1} / {deadlinePageCount}</span>
                      <Button variant="icon" className="size-8" disabled={currentDeadlinePage === deadlinePageCount - 1} aria-label={t("common:actions.next")} onClick={() => setDeadlinePage(currentDeadlinePage + 1)}>
                        <ChevronRight className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  )}
                </div>
                <div className="mt-2 space-y-2">
                  {selectedDeadlines.length ? (
                    selectedDeadlines.slice(deadlinePageStart, deadlinePageStart + DEADLINES_PER_PAGE).map((deadline) => (
                      <DeadlineRow key={deadline.id} deadline={deadline} />
                    ))
                  ) : (
                    <p className="rounded-lg border border-dashed border-line px-3 py-8 text-center text-sm text-secondary">
                      {t("venues:deadline.noEvents")}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-ink">
                  {t("venues:watchlist.section")}
                </h2>
              </div>
              {watches.length ? (
                <div className="overflow-hidden rounded-xl border border-line">
                  {watches.map((watch) => (
                    <div
                      key={watch.id}
                      className="flex flex-col gap-3 border-b border-line bg-surface px-4 py-3 last:border-b-0 md:flex-row md:items-center"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="min-w-0 break-words text-base font-semibold leading-6 text-ink">
                            {watch.title}
                          </p>
                          <VerificationBadge
                            status={watch.verification_status}
                          />
                        </div>
                        <p className="mt-0.5 break-words text-sm leading-5 text-secondary">
                          {watch.subtitle}
                        </p>
                        <p className="mt-1 break-words text-[13px] leading-5 text-secondary">
                          {watch.note || t("venues:watchlist.noteFallback")}
                        </p>
                      </div>
                      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 break-words text-[13px] text-secondary">
                        {watch.deadline ? (
                          <span>
                            {formatLocalDate(watch.deadline, undefined, "short")}
                          </span>
                        ) : null}
                        <span>
                          {watch.reminder_enabled
                            ? t("venues:watchlist.reminder", {
                                count: watch.reminder_days
                              })
                            : t("venues:watchlist.remindersOff")}
                        </span>
                        <span>
                          {watch.project_name || t("venues:watchlist.noProject")}
                        </span>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setWatchTarget(watch)}
                        >
                          {t("venues:actions.manageWatch")}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-danger hover:text-danger"
                          onClick={() =>
                            watchMutation.mutate({
                              entityType: watch.entity_type,
                              entityId: watch.entity_id,
                              existing: watch
                            })
                          }
                        >
                          {t("venues:actions.unwatch")}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={<Star className="h-5 w-5" aria-hidden="true" />}
                  title={t("venues:watchlist.emptyTitle")}
                  description={t("venues:watchlist.emptyDescription")}
                />
              )}
            </div>
          )}
        </div>
      </Card>

      <ConferenceDialog
        open={conferenceDialogOpen}
        onOpenChange={(open) => {
          setConferenceDialogOpen(open);
          if (!open) setEditingConference(null);
        }}
        conference={editingConference}
      />
      <JournalDialog
        open={journalDialogOpen}
        onOpenChange={(open) => {
          setJournalDialogOpen(open);
          if (!open) setEditingJournal(null);
        }}
        journal={editingJournal}
      />
      {rankingJournal ? (
        <Suspense fallback={null}>
          <JournalDetailDialog
            open
            onOpenChange={(open) => !open && setRankingJournal(null)}
            journal={rankingJournal}
          />
        </Suspense>
      ) : null}
      <SpecialIssueDialog
        open={specialDialogOpen}
        onOpenChange={(open) => {
          setSpecialDialogOpen(open);
          if (!open) setEditingSpecial(null);
        }}
        issue={editingSpecial}
        journals={journals}
      />
      <WatchDialog
        open={Boolean(watchTarget)}
        onOpenChange={(open) => !open && setWatchTarget(null)}
        watch={watchTarget}
        projects={projects}
      />
      <CsvImportDialog open={csvOpen} onOpenChange={setCsvOpen} />
      <VenueSourcesDialog open={sourcesOpen} onOpenChange={setSourcesOpen} />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t("venues:actions.delete")}
        description={t("common:recordTrash.moveDescription", { title: deleteTarget?.title })}
        confirmLabel={t("venues:actions.delete")}
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget)}
      />
    </div>
  );
}

function DeadlineRow({ deadline }: { deadline: VenueDeadlineItem }) {
  const { t, i18n } = useTranslation(["venues", "common"]);
  const queryClient = useQueryClient();
  const createTask = useMutation({
    mutationFn: () =>
      api.createTaskFromVenueDeadline({
        source_type: deadline.entity_type,
        source_id: deadline.entity_id,
        deadline_kind: deadline.event_type,
        deadline_date: deadline.due_date,
        source_url: deadline.source_url,
        title: `${deadline.title} · ${t(
          `deadline.eventTypes.${deadline.event_type}`
        )}`
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["tasks"] }),
        queryClient.invalidateQueries({ queryKey: ["planner"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] })
      ]);
      toast.success(t("actions.addedToPlanner"));
    },
    onError: () => toast.error(t("actions.addToPlannerFailed"))
  });
  return (
    <div className="min-w-0 rounded-lg border border-line bg-surface px-3 py-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 pt-0.5">
          <p className="break-words text-base font-semibold leading-6 text-ink">
            {deadline.title}
          </p>
          {deadline.subtitle && deadline.subtitle !== deadline.title ? (
            <p className="break-words text-sm leading-5 text-secondary">{deadline.subtitle}</p>
          ) : null}
        </div>
        {isWebUrl(deadline.source_url) ? (
          <a
            href={deadline.source_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-secondary transition hover:bg-surface-hover hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            aria-label={t("actions.openSource")}
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        ) : null}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        <VenueBadge tone="gray">{t(`deadline.eventTypes.${deadline.event_type}`)}</VenueBadge>
        <DeadlineBadge state={deadline.deadline_state} days={deadline.days_remaining} />
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
        {deadline.due_at ? (
          <div className="flex min-w-0 flex-1 basis-52 flex-wrap items-baseline gap-x-2 text-[13px] leading-5 text-secondary">
            <time dateTime={deadline.due_at}>
              {t("deadline.localTime", {
                time: new Intl.DateTimeFormat(i18n.resolvedLanguage ?? "zh-CN", {
                  dateStyle: "medium",
                  timeStyle: "short"
                }).format(parseISO(deadline.due_at))
              })}
            </time>
            {deadline.timezone_name ? (
              <span>{t("deadline.sourceTimezone", { timezone: deadline.timezone_name })}</span>
            ) : null}
          </div>
        ) : null}
        <Button
          size="sm"
          variant="secondary"
          className="ml-auto min-h-11 whitespace-nowrap px-2.5 text-[13px] sm:min-h-9"
          icon={<Plus className="h-4 w-4" aria-hidden="true" />}
          loading={createTask.isPending}
          onClick={() => createTask.mutate()}
        >
          <span className="leading-none">{t("actions.addToPlanner")}</span>
        </Button>
      </div>
    </div>
  );
}
