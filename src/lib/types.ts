export type ProjectStatus =
  | "planning"
  | "active"
  | "on_hold"
  | "completed"
  | "archived";

export type ProjectWorkingStatus = Exclude<ProjectStatus, "archived">;

export interface ProjectCounts {
  unarchived: number;
  archived: number;
}

export type TaskStatus = "todo" | "in_progress" | "completed" | "cancelled";
export type TaskStatusFilter = TaskStatus | "pending" | "all";
export interface TaskOrderUpdate {
  target_id: string | null;
  placement: "before" | "after";
  status?: TaskStatus;
}

export type TaskPriority = "low" | "medium" | "high" | "urgent";
export type TaskScope = "active" | "archived" | "trash";

export type TrashResource = "projects" | "weekly-goals" | "work-logs";
export type TrashScope = "trash" | "archived";
export interface TrashFilter {
  resource?: string;
  task_date?: string;
}

export interface TrashItem {
  id: string;
  title: string;
  changed_at: string;
}

export interface TrashPage {
  items: TrashItem[];
  total: number;
  limit: number;
  offset: number;
  snapshot_at: string;
}

export interface EmptyTrashResult {
  deleted_count: number;
  protected_count: number;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  category: string | null;
  status: ProjectStatus;
  start_date: string | null;
  deadline: string | null;
  color: string;
  progress: number;
  task_count: number;
  completed_task_count: number;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  archive_previous_status: ProjectWorkingStatus | null;
}

export interface ProjectList {
  items: Project[];
  total: number;
  limit: number;
  offset: number;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  project_id: string | null;
  project_name: string | null;
  project_color: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  start_date: string | null;
  due_date: string | null;
  start_time: string | null;
  end_time: string | null;
  planned_minutes: number | null;
  actual_minutes: number | null;
  original_due_date: string | null;
  reschedule_count: number;
  reschedule_reason: string | null;
  venue_source_type: string | null;
  venue_source_id: string | null;
  venue_source_url: string | null;
  tags: string[];
  completed_at: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

export interface TaskList {
  items: Task[];
  total: number;
  limit: number;
  offset: number;
}

export interface DashboardSummary {
  active_projects: number;
  pending_tasks: number;
  literature_count: number;
  experiment_count: number;
  completed_tasks: number;
  due_today_count: number;
  recent_literature_count: number;
  running_experiment_count: number;
}

export interface ActivityPoint {
  date: string;
  project_created: number;
  task_completed: number;
  literature_added: number;
  experiment_started: number;
}

export interface RecentExperiment {
  id: string;
  name: string;
  project_name: string | null;
  status: string;
  started_at: string | null;
  updated_at: string;
}

export interface RecentLiterature {
  id: string;
  title: string;
  authors: string[];
  journal: string | null;
  year: number | null;
  reading_status: string;
  updated_at: string;
}

export interface RecentDataset {
  id: string;
  name: string;
  format: string;
  updated_at: string;
}

export interface Dashboard {
  summary: DashboardSummary;
  recent_projects: Project[];
  today_tasks: Task[];
  upcoming_deadlines: Task[];
  recent_experiments: RecentExperiment[];
  recent_literature: RecentLiterature[];
  recent_datasets: RecentDataset[];
  activity: ActivityPoint[];
  has_activity: boolean;
}

export interface Health {
  status: "ok" | "degraded";
  database: "ok" | "error";
  storage: "ok" | "error";
  version: string;
  app_name: string;
}

export interface StorageLocation {
  id: string;
  name: string;
  kind:
    | "projects"
    | "literature"
    | "datasets"
    | "experiments"
    | "notes"
    | "backups"
    | "attachments";
  path: string;
  is_default: boolean;
  is_accessible: boolean;
  last_checked_at: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

export interface PythonEnvironment {
  id: string;
  name: string;
  kind: "system" | "conda" | "venv";
  path: string;
  python_version: string | null;
  detected_at: string | null;
  is_default: boolean;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

export interface Backup {
  id: string;
  filename: string;
  size_bytes: number;
  created_at: string;
}

export interface OperationLog {
  id: string;
  actor: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  created_at: string;
}

export interface SearchResult {
  id: string;
  type:
    | "project"
    | "task"
    | "work_log"
    | "attachment"
    | "literature"
    | "dataset"
    | "experiment"
    | "note";
  title: string;
  subtitle: string;
  href: string;
}

export interface DemoDataStatus {
  state: "uninitialized" | "skipped" | "seeded" | "cleared";
  can_bootstrap: boolean;
  can_create: boolean;
  demo_project_count: number;
  demo_task_count: number;
  user_project_count: number;
  user_task_count: number;
}

export interface DemoDataCreate {
  language: "zh-CN" | "en-US";
  project: {
    name: string;
    description: string;
    category: string;
  };
  tasks: Array<{
    title: string;
    description: string;
    status: "todo" | "in_progress" | "completed";
    priority: "low" | "medium" | "high";
    due_in_days: number;
    tags: string[];
  }>;
}

export interface SettingsRecord {
  "general.auto_archive_completed": boolean;
  "general.display_name": string;
  "general.default_project_root": string;
  "appearance.theme": "light" | "dark" | "system";
  "appearance.language": "zh-CN" | "en-US";
  "ide.vscode_path": string;
  "ide.pycharm_path": string;
  "ide.default_ide": "vscode" | "pycharm";
}

export interface PathInfo {
  database_path: string;
  backup_directory: string;
  default_projects_root: string;
}

export interface PathValidation {
  path: string;
  valid: boolean;
  writable: boolean;
  message: string;
}

export type VerificationStatus =
  | "pending"
  | "verified"
  | "source_error"
  | "expired"
  | "inactive";

export type DeadlineState =
  | "expired"
  | "today"
  | "within_3_days"
  | "within_7_days"
  | "within_30_days"
  | "later"
  | "unconfirmed";

export interface Conference {
  id: string;
  external_id: string | null;
  external_source: string | null;
  is_managed: boolean;
  last_synced_at: string | null;
  full_name: string;
  short_name: string;
  acronym: string | null;
  description: string;
  research_fields: string[];
  primary_field: string | null;
  organizer: string | null;
  publisher: string | null;
  ccf_rank: string | null;
  core_rank: string | null;
  evaluation_other: Record<string, unknown>;
  conference_start_date: string | null;
  conference_end_date: string | null;
  location: string | null;
  country: string | null;
  official_website: string | null;
  abstract_deadline: string | null;
  paper_deadline: string | null;
  supplementary_deadline: string | null;
  deadline_type: string;
  submission_url: string | null;
  notification_date: string | null;
  camera_ready_date: string | null;
  source_name: string;
  source_url: string | null;
  fetched_at: string | null;
  verified_at: string | null;
  verification_status: VerificationStatus;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  is_watched: boolean;
  edition_count: number;
  edition_years: number[];
  current_edition_year: number | null;
  conference_date_text: string | null;
  next_deadline_at: string | null;
  next_deadline_kind: string | null;
  next_deadline_timezone: string | null;
  days_remaining: number | null;
  deadline_state: DeadlineState;
}

export interface Journal {
  id: string;
  external_id: string | null;
  external_source: string | null;
  is_managed: boolean;
  last_synced_at: string | null;
  works_count: number | null;
  h_index: number | null;
  journal_name: string;
  abbreviation: string | null;
  issn: string | null;
  eissn: string | null;
  publisher: string | null;
  research_fields: string[];
  primary_field: string | null;
  official_website: string | null;
  submission_url: string | null;
  description: string;
  indexing: string[];
  jcr_quartile: string | null;
  cas_quartile: string | null;
  evaluation_year: number | null;
  evaluation_other: Record<string, unknown>;
  submission_policy: string;
  source_name: string;
  source_url: string | null;
  fetched_at: string | null;
  verified_at: string | null;
  verification_status: VerificationStatus;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  is_watched: boolean;
  special_issue_count: number;
  evaluations: JournalEvaluation[];
}

export interface JournalEvaluation {
  id: string;
  journal_id: string;
  external_id: string | null;
  ranking_system: string;
  ranking_category: string;
  ranking_year: number | null;
  subject_category: string | null;
  source_name: string;
  source_url: string | null;
  verified_at: string | null;
  confidence: number | null;
  verification_status: VerificationStatus;
  notes: string;
  is_managed: boolean;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

export interface JournalRankingSystem {
  id: string;
  system_key: string;
  display_name: string;
  category: string;
  description: string;
  supports_year: boolean;
  supports_subject: boolean;
  source_name: string | null;
  source_url: string | null;
  is_builtin: boolean;
  sort_order: number;
}

export interface JournalFacets {
  publishers: string[];
  research_fields: string[];
  ranking_systems: string[];
  ranking_categories: string[];
  ranking_categories_by_system: Record<string, string[]>;
  ranking_years: number[];
}

export interface ConferenceFacets {
  research_fields: string[];
  ccf_ranks: string[];
  years: number[];
}

export interface SpecialIssue {
  id: string;
  external_id: string | null;
  external_source: string | null;
  is_managed: boolean;
  last_synced_at: string | null;
  journal_id: string;
  journal_name: string;
  journal_abbreviation: string | null;
  special_issue_name: string;
  description: string;
  research_fields: string[];
  keywords: string[];
  guest_editors: string[];
  publisher: string | null;
  submission_start_date: string | null;
  submission_deadline: string | null;
  notification_date: string | null;
  publication_date: string | null;
  submission_url: string | null;
  official_source_url: string | null;
  submission_status: string;
  source_name: string;
  source_url: string | null;
  discovered_at: string | null;
  last_checked_at: string | null;
  last_verified_at: string | null;
  verification_status: VerificationStatus;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  is_watched: boolean;
  days_remaining: number | null;
  deadline_state: DeadlineState;
}

export interface VenueOverview {
  watched_conferences: number;
  watched_journals: number;
  upcoming_30_days: number;
  expired_deadlines: number;
  conference_count: number;
  journal_count: number;
  last_updated_at: string | null;
}

export interface VenueDeadlineItem {
  id: string;
  entity_type: "conference" | "special_issue";
  entity_id: string;
  title: string;
  subtitle: string;
  event_type: string;
  due_date: string;
  due_at: string | null;
  timezone_name: string | null;
  source_url: string | null;
  verification_status: VerificationStatus;
  days_remaining: number;
  deadline_state: DeadlineState;
}

export interface VenueWatch {
  id: string;
  entity_type: "conference" | "journal" | "special_issue";
  entity_id: string;
  title: string;
  subtitle: string;
  note: string;
  reminder_days: number;
  reminder_enabled: boolean;
  project_id: string | null;
  project_name: string | null;
  deadline: string | null;
  verification_status: VerificationStatus;
  source_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface VenueSource {
  id: string;
  source_key: string;
  name: string;
  source_type: string;
  adapter_key: string;
  base_url: string | null;
  enabled: boolean;
  configured: boolean;
  update_frequency: string;
  interval_seconds: number;
  last_attempt_at: string | null;
  next_run_at: string | null;
  last_success_at: string | null;
  last_error: string | null;
  last_status: string;
  consecutive_failures: number;
  last_item_count: number;
}

export interface VenueUpdateLog {
  id: string;
  source_id: string | null;
  source_name: string;
  trigger: string;
  started_at: string;
  finished_at: string | null;
  created_count: number;
  updated_count: number;
  skipped_count: number;
  discovered_count: number;
  changed_count: number;
  failed_count: number;
  status: string;
  error_message: string | null;
}

export interface VenueSyncStatus {
  sources: VenueSource[];
  running_source_keys: string[];
  conference_count: number;
  conference_edition_count: number;
  journal_count: number;
  special_issue_count: number;
  last_success_at: string | null;
  next_run_at: string | null;
}

export interface VenueSourceSyncResult {
  source_key: string;
  source_name: string;
  status: "completed" | "failed" | "skipped" | "not_configured";
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  message: string | null;
}

export interface VenueRefreshResponse {
  status: "not_configured" | "completed" | "partial" | "failed";
  message: string;
  sources_checked: number;
  discovered_count: number;
  changed_count: number;
  created_count: number;
  updated_count: number;
  skipped_count: number;
  failed_count: number;
  results: VenueSourceSyncResult[];
}

export interface ProjectVenueItem {
  entity_type: "conference" | "journal" | "special_issue";
  entity_id: string;
  title: string;
  subtitle: string;
  deadline: string | null;
  deadline_state: DeadlineState;
  source_url: string | null;
}

export type WorkType =
  | "research"
  | "experiment"
  | "data_processing"
  | "programming"
  | "paper_reading"
  | "writing"
  | "meeting"
  | "learning"
  | "other";

export type GoalStatus = "todo" | "in_progress" | "completed" | "cancelled";
export type ReportType = "daily" | "weekly";
export type ReportStatus = "draft" | "reviewed" | "confirmed" | "archived";
export type AttachmentCategory =
  | "research_materials"
  | "raw_data"
  | "processed_data"
  | "code_scripts"
  | "experiment_records"
  | "literature"
  | "figures_images"
  | "intermediate_results"
  | "final_reports"
  | "final_deliverables"
  | "other";
export type AttachmentStage = "initial" | "in_progress" | "final";
export type AttachmentResourceType =
  | "project"
  | "task"
  | "weekly_goal"
  | "work_log"
  | "report"
  | "note";

export interface AttachmentSummary {
  id: string;
  original_filename: string;
  display_name: string;
  extension: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  category: AttachmentCategory;
  stage: AttachmentStage;
  description: string;
  notes: string;
  project_id: string | null;
  project_name: string | null;
  current_version: number;
  status: string;
  created_at: string;
  updated_at: string;
  download_url: string;
}

export interface AttachmentVersion {
  id: string;
  attachment_id: string;
  version_number: number;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  version_note: string;
  is_current: boolean;
  uploaded_at: string;
  download_url: string;
}

export interface AttachmentLink {
  id: string;
  attachment_id: string;
  resource_type: AttachmentResourceType;
  resource_id: string;
  title: string;
  created_at: string;
}

export interface Attachment extends AttachmentSummary {
  versions: AttachmentVersion[];
  links: AttachmentLink[];
}

export interface AttachmentList {
  items: Attachment[];
  total: number;
  limit: number;
  offset: number;
  total_size_bytes: number;
}

export interface AttachmentStatistics {
  total_count: number;
  total_size_bytes: number;
  by_category: Record<string, number>;
  by_stage: Record<string, number>;
  by_extension: Record<string, number>;
  by_project: Array<{
    project_id: string;
    project_name: string;
    count: number;
    size_bytes: number;
  }>;
  storage_root_kind: string;
  storage_available: boolean;
}

export interface WeeklyGoal {
  id: string;
  title: string;
  description: string;
  project_id: string | null;
  project_name: string | null;
  week_start: string;
  due_date: string | null;
  priority: TaskPriority;
  status: GoalStatus;
  completion_note: string;
  completed_at: string | null;
  task_ids: string[];
  task_count: number;
  completed_task_count: number;
  progress_percent: number;
  attachments: AttachmentSummary[];
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

export interface WorkLog {
  id: string;
  title: string;
  log_date: string;
  content: string;
  work_type: WorkType;
  project_id: string | null;
  project_name: string | null;
  duration_minutes: number | null;
  achievements: string;
  problems: string;
  solutions: string;
  unfinished_items: string;
  next_plan: string;
  task_ids: string[];
  note_ids: string[];
  tags: string[];
  tasks: Array<{ id: string; title: string; status: string }>;
  attachments: AttachmentSummary[];
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

export interface WorkLogList {
  items: WorkLog[];
  total: number;
  limit: number;
  offset: number;
}

export interface DailyPlanner {
  date: string;
  tasks: Task[];
  logs: WorkLog[];
  summary: {
    total_tasks: number;
    completed_tasks: number;
    in_progress_tasks: number;
    incomplete_tasks: number;
    completion_rate: number;
    recorded_minutes: number | null;
  };
}

export interface WeeklyPlanner {
  week_start: string;
  week_end: string;
  goals: WeeklyGoal[];
  tasks: Task[];
  logs: WorkLog[];
}

export interface WorkReportVersion {
  id: string;
  report_id: string;
  version_number: number;
  title: string;
  body_markdown: string;
  status: ReportStatus;
  notes: string;
  created_at: string;
}

export interface WorkReport {
  id: string;
  report_type: ReportType;
  period_start: string;
  period_end: string;
  title: string;
  body_markdown: string;
  status: ReportStatus;
  generated_at: string;
  confirmed_at: string | null;
  notes: string;
  is_stale: boolean;
  version_count: number;
  source_task_ids: string[];
  source_log_ids: string[];
  attachments: AttachmentSummary[];
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

export interface WorkReportList {
  items: WorkReport[];
  total: number;
  limit: number;
  offset: number;
}

export interface PlannerOverview {
  date: string;
  week_start: string;
  today_summary: DailyPlanner["summary"];
  week_summary: {
    planned_goals: number;
    completed_goals: number;
    tasks: number;
    completed_tasks: number;
    completion_rate: number;
    work_logs: number;
    projects: number;
  };
  focus_tasks: Task[];
  upcoming_tasks: Task[];
  recent_logs: WorkLog[];
  recent_reports: WorkReport[];
  recent_attachments: AttachmentSummary[];
}

export interface ResearchHeatmapPoint {
  date: string;
  tasks_completed: number;
  work_logs: number;
  notes: number;
}

export interface NoteWrite {
  title: string;
  content: string;
  note_date: string;
  research_field: string | null;
}

export interface ResearchNote extends NoteWrite {
  id: string;
  created_at: string;
  updated_at: string;
}

export type AnalyticsTaskGroup = "all" | "completed" | "incomplete" | "overdue";

export interface WorkAnalyticsOverview {
  task_total: number;
  task_completed: number;
  task_incomplete: number;
  task_overdue: number;
  task_completion_rate: number;
  priority_distribution: Record<string, number>;
  work_log_count: number;
  recorded_minutes: number;
}

export interface WorkAnalyticsTrendPoint {
  period: string;
  tasks_completed: number;
  logs_created: number;
  recorded_minutes: number;
}

export interface WorkAnalyticsProjectItem {
  project_id: string | null;
  project_name: string;
  task_count: number;
  completed_task_count: number;
  work_log_count: number;
  recorded_minutes: number;
  attachment_count: number;
}

export interface WorkAnalyticsAttachmentItem {
  total_count: number;
  total_size_bytes: number;
  by_category: Record<string, number>;
  by_stage: Record<string, number>;
  by_extension: Record<string, number>;
}

export interface TaskHistory {
  id: string;
  task_id: string;
  action: string;
  from_date: string | null;
  to_date: string | null;
  reason: string;
  created_at: string;
}

