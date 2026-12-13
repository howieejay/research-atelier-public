import type {
  Attachment,
  AttachmentCategory,
  AttachmentList,
  AttachmentLink,
  AttachmentResourceType,
  AttachmentStage,
  AttachmentStatistics,
  Backup,
  Conference,
  ConferenceFacets,
  Dashboard,
  DemoDataCreate,
  DemoDataStatus,
  Health,
  Journal,
  JournalEvaluation,
  JournalFacets,
  JournalRankingSystem,
  OperationLog,
  PathInfo,
  PathValidation,
  Project,
  ProjectCounts,
  ProjectList,
  ProjectVenueItem,
  ProjectStatus,
  ProjectWorkingStatus,
  PythonEnvironment,
  PlannerOverview,
  DailyPlanner,
  WeeklyPlanner,
  WeeklyGoal,
  WorkLog,
  WorkLogList,
  WorkReport,
  WorkReportList,
  WorkReportVersion,
  AnalyticsTaskGroup,
  WorkAnalyticsOverview,
  WorkAnalyticsTrendPoint,
  WorkAnalyticsProjectItem,
  WorkAnalyticsAttachmentItem,
  TaskHistory,
  TaskOrderUpdate,
  NoteWrite,
  ResearchNote,
  ResearchHeatmapPoint,
  SearchResult,
  SpecialIssue,
  SettingsRecord,
  StorageLocation,
  Task,
  TaskList,
  TaskPriority,
  TaskScope,
  EmptyTrashResult,
  TrashPage,
  TrashFilter,
  TrashResource,
  TrashScope,
  TaskStatusFilter,
  VenueDeadlineItem,
  VenueOverview,
  VenueRefreshResponse,
  VenueSource,
  VenueSyncStatus,
  VenueUpdateLog,
  VenueWatch
} from "@/lib/types";

const API_ROOT = import.meta.env.VITE_API_BASE ?? "/api/v1";

interface ApiErrorPayload {
  detail?: string;
  code?: string;
  errors?: unknown;
  request_id?: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.detail ?? "Request failed");
    this.name = "ApiError";
    this.status = status;
    this.code = payload.code ?? "REQUEST_FAILED";
    this.details = payload.errors;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(`${API_ROOT}${path}`, {
      ...options,
      headers
    });
  } catch (error) {
    throw new ApiError(0, {
      detail:
        error instanceof Error
          ? `Backend is unavailable: ${error.message}`
          : "Backend is unavailable",
      code: "BACKEND_OFFLINE"
    });
  }

  if (!response.ok) {
    let payload: ApiErrorPayload = {};
    try {
      payload = (await response.json()) as ApiErrorPayload;
    } catch {
      payload = { detail: response.statusText };
    }
    throw new ApiError(response.status, payload);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

function queryString(
  values: Record<string, string | number | boolean | null | undefined>
) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  }
  const result = params.toString();
  return result ? `?${result}` : "";
}

function uploadWithProgress<T>(
  path: string,
  form: FormData,
  onProgress?: (percentage: number) => void
): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${API_ROOT}${path}`);
    request.responseType = "text";
    request.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress?.(Math.round((event.loaded / event.total) * 100));
      }
    });
    request.addEventListener("load", () => {
      let payload: unknown = {};
      try {
        payload = request.responseText ? JSON.parse(request.responseText) : {};
      } catch {
        payload = { detail: request.statusText };
      }
      if (request.status >= 200 && request.status < 300) {
        resolve(payload as T);
        return;
      }
      const errorPayload =
        typeof payload === "object" && payload !== null
          ? (payload as ApiErrorPayload)
          : {};
      reject(new ApiError(request.status, errorPayload));
    });
    request.addEventListener("error", () => {
      reject(
        new ApiError(0, {
          detail: "Backend is unavailable during the upload",
          code: "BACKEND_OFFLINE"
        })
      );
    });
    request.send(form);
  });
}

export const api = {
  health: () => request<Health>("/health"),
  dashboard: () => request<Dashboard>("/dashboard"),
  getDemoStatus: () => request<DemoDataStatus>("/demo-data"),
  createDemoData: (payload: DemoDataCreate) =>
    request<{ state: "seeded"; project_id: string; task_ids: string[] }>(
      "/demo-data",
      {
        method: "POST",
        body: JSON.stringify(payload)
      }
    ),
  bootstrapDemoData: (payload: DemoDataCreate) =>
    request<{ state: "seeded"; project_id: string; task_ids: string[] }>(
      "/demo-data/bootstrap",
      {
        method: "POST",
        body: JSON.stringify(payload)
      }
    ),
  clearDemoData: () =>
    request<void>("/demo-data", {
      method: "DELETE"
    }),

  listProjects: (params: {
    q?: string;
    status?: ProjectStatus | "all" | "";
    sort?: string;
    order?: "asc" | "desc";
    limit?: number;
    offset?: number;
  }) => request<ProjectList>(`/projects${queryString(params)}`),
  projectCounts: () => request<ProjectCounts>("/projects/counts"),
  getProject: (id: string) => request<Project>(`/projects/${id}`),
  createProject: (payload: Record<string, unknown>) =>
    request<Project>("/projects", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  updateProject: (id: string, payload: Record<string, unknown>) =>
    request<Project>(`/projects/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    }),
  archiveProject: (id: string) =>
    request<void>(`/projects/${id}`, { method: "DELETE" }),
  restoreProjectArchive: (id: string, status: ProjectWorkingStatus) =>
    request<Project>(`/projects/${id}/restore-archive`, {
      method: "POST",
      body: JSON.stringify({ status })
    }),
  workspaceTrash: (limit: number, offset: number, filter: TrashFilter = {}) =>
    request<Omit<TrashPage, "items"> & { items: (TrashPage["items"][number] & { resource: string })[] }>(
      `/trash${queryString({ limit, offset, ...filter })}`
    ),
  recoverRecord: (resource: string, id: string) =>
    request<void>(`/trash/recovery/${encodeURIComponent(resource)}/${encodeURIComponent(id)}`, { method: "POST" }),
  purgeRecoveredRecord: (resource: string, id: string, changed_at: string) =>
    request<void>(`/trash/recovery/${encodeURIComponent(resource)}/${encodeURIComponent(id)}${queryString({ changed_at })}`, { method: "DELETE" }),
  emptyWorkspaceTrash: (through: string, filter: TrashFilter) =>
    request<EmptyTrashResult>(`/trash${queryString({ through, ...filter })}`, { method: "DELETE" }),
  restoreWorkspaceTrash: (through: string, filter: TrashFilter) =>
    request<{ restored_count: number; skipped_count: number }>(
      `/trash/restore${queryString({ through, ...filter })}`, { method: "POST" }
    ),
  archivedTaskSnapshot: () => request<{ total: number; snapshot_at: string }>("/trash/archived/tasks"),
  trashArchivedTasks: (through: string) =>
    request<{ moved_count: number }>(`/trash/archived/tasks${queryString({ through })}`, { method: "POST" }),
  listRecordTrash: (resource: TrashResource, scope: TrashScope, limit: number, offset: number) =>
    request<TrashPage>(`/trash/${resource}${queryString({ scope, limit, offset })}`),
  trashRecord: (resource: TrashResource, id: string) =>
    request<void>(`/trash/${resource}/${id}`, { method: "POST" }),
  restoreRecord: (resource: TrashResource, id: string) =>
    request<void>(`/trash/${resource}/${id}/restore`, { method: "POST" }),
  purgeRecord: (resource: TrashResource, id: string) =>
    request<void>(`/trash/${resource}/${id}`, { method: "DELETE" }),
  emptyRecordTrash: (resource: TrashResource, through: string) =>
    request<EmptyTrashResult>(`/trash/${resource}${queryString({ through })}`, { method: "DELETE" }),

  listTasks: (params: {
    q?: string;
    project_id?: string;
    status?: TaskStatusFilter | "";
    priority?: TaskPriority | "all" | "";
    scope?: TaskScope | "calendar" | "board";
    date?: string;
    date_from?: string;
    date_to?: string;
    limit?: number;
    offset?: number;
  }, signal?: AbortSignal) => request<TaskList>(`/tasks${queryString(params)}`, { signal }),
  createTask: (payload: Record<string, unknown>) =>
    request<Task>("/tasks", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  reorderTask: (id: string, payload: TaskOrderUpdate) =>
    request<Task>(`/tasks/${id}/order`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    }),
  updateTask: (id: string, payload: Record<string, unknown>) =>
    request<Task>(`/tasks/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    }),
  archiveTask: (id: string) =>
    request<Task>(`/tasks/${id}/archive`, { method: "POST" }),
  restoreArchivedTask: (id: string) =>
    request<Task>(`/tasks/${id}/restore-archive`, { method: "POST" }),
  trashTask: (id: string) =>
    request<Task>(`/tasks/${id}/trash`, { method: "POST" }),
  restoreTask: (id: string) =>
    request<Task>(`/tasks/${id}/restore`, { method: "POST" }),
  purgeTask: (id: string) =>
    request<void>(`/tasks/${id}/permanent`, { method: "DELETE" }),
  purgeTrash: () =>
    request<{ deleted_count: number }>("/tasks/trash", { method: "DELETE" }),
  rescheduleTask: (id: string, newDate: string, reason = "") =>
    request<Task>(`/tasks/${id}/reschedule`, {
      method: "POST",
      body: JSON.stringify({ new_date: newDate, reason })
    }),
  taskHistory: (id: string) => request<TaskHistory[]>(`/tasks/${id}/history`),
  createTaskFromVenueDeadline: (payload: {
    source_type: "conference" | "special_issue";
    source_id: string;
    deadline_kind: string;
    deadline_date?: string | null;
    source_url?: string | null;
    project_id?: string | null;
    title?: string | null;
  }) =>
    request<Task>("/tasks/from-venue-deadline", {
      method: "POST",
      body: JSON.stringify(payload)
    }),

  plannerOverview: (date?: string) =>
    request<PlannerOverview>(`/work/overview${queryString({ date })}`),
  dailyPlanner: (date?: string) =>
    request<DailyPlanner>(`/work/daily${queryString({ date })}`),
  weeklyPlanner: (weekStart?: string) =>
    request<WeeklyPlanner>(`/work/weekly${queryString({ week_start: weekStart })}`),
  listWeeklyGoals: (params: {
    week_start?: string;
    project_id?: string;
    status?: string;
  }) => request<WeeklyGoal[]>(`/work/weekly-goals${queryString(params)}`),
  getWeeklyGoal: (id: string) =>
    request<WeeklyGoal>(`/work/weekly-goals/${id}`),
  createWeeklyGoal: (payload: Record<string, unknown>) =>
    request<WeeklyGoal>("/work/weekly-goals", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  updateWeeklyGoal: (id: string, payload: Record<string, unknown>) =>
    request<WeeklyGoal>(`/work/weekly-goals/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    }),
  archiveWeeklyGoal: (id: string) =>
    request<void>(`/work/weekly-goals/${id}`, { method: "DELETE" }),
  listWorkLogs: (params: {
    scope?: "active" | "archived";
    date?: string;
    date_from?: string;
    date_to?: string;
    project_id?: string;
    task_id?: string;
    work_type?: string;
    tag?: string;
    q?: string;
    limit?: number;
    offset?: number;
  }) => request<WorkLogList>(`/work/logs${queryString(params)}`),
  workLogCounts: () => request<{ active: number; archived: number }>("/work/logs/counts"),
  getWorkLog: (id: string) => request<WorkLog>(`/work/logs/${id}`),
  createWorkLog: (payload: Record<string, unknown>) =>
    request<WorkLog>("/work/logs", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  updateWorkLog: (id: string, payload: Record<string, unknown>) =>
    request<WorkLog>(`/work/logs/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    }),
  archiveWorkLog: (id: string) =>
    request<void>(`/work/logs/${id}`, { method: "DELETE" }),
  listWorkReports: (params?: {
    report_type?: string;
    status?: string;
    project_id?: string;
    limit?: number;
    offset?: number;
  }) => request<WorkReportList>(`/work/reports${queryString(params ?? {})}`),
  getWorkReport: (id: string) => request<WorkReport>(`/work/reports/${id}`),
  generateDailyReport: (date: string, language: string) =>
    request<WorkReport>("/work/reports/daily/generate", {
      method: "POST",
      body: JSON.stringify({ date, language })
    }),
  generateWeeklyReport: (weekStart: string, language: string) =>
    request<WorkReport>("/work/reports/weekly/generate", {
      method: "POST",
      body: JSON.stringify({ week_start: weekStart, language })
    }),
  updateWorkReport: (id: string, payload: Record<string, unknown>) =>
    request<WorkReport>(`/work/reports/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    }),
  confirmWorkReport: (id: string) =>
    request<WorkReport>(`/work/reports/${id}/confirm`, { method: "POST" }),
  archiveWorkReport: (id: string) =>
    request<void>(`/work/reports/${id}`, { method: "DELETE" }),
  workReportVersions: (id: string) =>
    request<WorkReportVersion[]>(`/work/reports/${id}/versions`),
  listNotes: (q: string, limit: number, offset: number) =>
    request<{ items: ResearchNote[]; total: number }>(`/notes${queryString({ q, limit, offset })}`),
  getNote: (id: string) => request<ResearchNote>(`/notes/${encodeURIComponent(id)}`),
  createNote: (payload: NoteWrite) =>
    request<ResearchNote>("/notes", { method: "POST", body: JSON.stringify(payload) }),
  updateNote: (id: string, payload: NoteWrite) =>
    request<ResearchNote>(`/notes/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteNote: (id: string) => request<void>(`/notes/${id}`, { method: "DELETE" }),
  researchHeatmap: (end: string) =>
    request<ResearchHeatmapPoint[]>(`/work/analytics/heatmap${queryString({ end })}`),
  workAnalyticsOverview: (start?: string, end?: string) =>
    request<WorkAnalyticsOverview>(
      `/work/analytics/overview${queryString({ start, end })}`
    ),
  workAnalyticsTasks: (start: string, end: string, group: AnalyticsTaskGroup) =>
    request<Task[]>(`/work/analytics/tasks${queryString({ start, end, group })}`),
  workAnalyticsTrends: (start?: string, end?: string, granularity = "day") =>
    request<WorkAnalyticsTrendPoint[]>(
      `/work/analytics/trends${queryString({ start, end, granularity })}`
    ),
  workAnalyticsProjects: (start?: string, end?: string) =>
    request<WorkAnalyticsProjectItem[]>(
      `/work/analytics/projects${queryString({ start, end })}`
    ),
  workAnalyticsAttachments: () =>
    request<WorkAnalyticsAttachmentItem>("/work/analytics/attachments"),

  listAttachments: (params?: {
    q?: string;
    project_id?: string;
    category?: string;
    stage?: string;
    extension?: string;
    resource_type?: AttachmentResourceType;
    resource_id?: string;
    date_from?: string;
    date_to?: string;
    limit?: number;
    offset?: number;
  }) => request<AttachmentList>(`/attachments${queryString(params ?? {})}`),
  attachmentStatistics: () =>
    request<AttachmentStatistics>("/attachments/statistics"),
  getAttachment: (id: string) => request<Attachment>(`/attachments/${id}`),
  updateAttachment: (id: string, payload: Record<string, unknown>) =>
    request<Attachment>(`/attachments/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    }),
  deleteAttachment: (id: string, force = false) =>
    request<void>(`/attachments/${id}${queryString({ force })}`, {
      method: "DELETE"
    }),
  uploadAttachment: (
    file: File,
    options: {
      category?: AttachmentCategory;
      stage?: AttachmentStage;
      description?: string;
      notes?: string;
      project_id?: string;
      resource_type?: AttachmentResourceType;
      resource_id?: string;
    } = {},
    onProgress?: (percentage: number) => void
  ) => {
    const form = new FormData();
    form.append("file", file);
    if (options.category) form.append("category", options.category);
    if (options.stage) form.append("stage", options.stage);
    if (options.description) form.append("description", options.description);
    if (options.notes) form.append("notes", options.notes);
    if (options.project_id) form.append("project_id", options.project_id);
    if (options.resource_type) form.append("resource_type", options.resource_type);
    if (options.resource_id) form.append("resource_id", options.resource_id);
    return uploadWithProgress<Attachment>("/attachments/upload", form, onProgress);
  },
  addAttachmentVersion: (
    id: string,
    file: File,
    versionNote = "",
    onProgress?: (percentage: number) => void
  ) => {
    const form = new FormData();
    form.append("file", file);
    form.append("version_note", versionNote);
    return uploadWithProgress<Attachment>(
      `/attachments/${id}/versions`,
      form,
      onProgress
    );
  },
  addAttachmentLink: (
    id: string,
    resourceType: AttachmentResourceType,
    resourceId: string
  ) =>
    request<AttachmentLink>(`/attachments/${id}/links`, {
      method: "POST",
      body: JSON.stringify({
        resource_type: resourceType,
        resource_id: resourceId
      })
    }),
  removeAttachmentLink: (id: string, linkId: string) =>
    request<void>(`/attachments/${id}/links/${linkId}`, { method: "DELETE" }),
  attachmentDownloadUrl: (id: string, versionId?: string) =>
    `${API_ROOT}/attachments/${id}${versionId ? `/versions/${versionId}` : ""}/download`,
  reportExportUrl: (id: string, format: "markdown" | "docx" | "pdf") =>
    `${API_ROOT}/work/reports/${id}/export?format=${format}`,

  search: (q: string) =>
    request<{ items: SearchResult[] }>(
      `/search${queryString({ q, limit: 20 })}`
    ),

  getSettings: () => request<SettingsRecord>("/settings"),
  getPathInfo: () => request<PathInfo>("/settings/path-info"),
  updateSetting: (key: string, value: unknown) =>
    request<{ key: string; value: unknown }>(
      `/settings/${encodeURIComponent(key)}`,
      {
        method: "PUT",
        body: JSON.stringify({ value })
      }
    ),

  listStorage: () => request<StorageLocation[]>("/storage-locations"),
  createStorage: (payload: Record<string, unknown>) =>
    request<StorageLocation>("/storage-locations", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  updateStorage: (id: string, payload: Record<string, unknown>) =>
    request<StorageLocation>(`/storage-locations/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    }),
  archiveStorage: (id: string) =>
    request<void>(`/storage-locations/${id}`, { method: "DELETE" }),
  validateStorage: (id: string) =>
    request<StorageLocation>(`/storage-locations/${id}/validate`, {
      method: "POST"
    }),
  validatePath: (path: string) =>
    request<PathValidation>("/storage-locations/validate-path", {
      method: "POST",
      body: JSON.stringify({ path })
    }),
  pickDirectory: () =>
    request<PathValidation>("/storage-locations/pick-directory", {
      method: "POST"
    }),

  listPythonEnvironments: () =>
    request<PythonEnvironment[]>("/python-environments"),
  createPythonEnvironment: (payload: Record<string, unknown>) =>
    request<PythonEnvironment>("/python-environments", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  detectPython: (path: string) =>
    request<{ path: string; version: string; executable: string }>(
      "/python-environments/detect",
      {
        method: "POST",
        body: JSON.stringify({ path })
      }
    ),
  updatePythonEnvironment: (id: string, payload: Record<string, unknown>) =>
    request<PythonEnvironment>(`/python-environments/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    }),
  archivePythonEnvironment: (id: string) =>
    request<void>(`/python-environments/${id}`, { method: "DELETE" }),

  listBackups: () => request<Backup[]>("/backups"),
  createBackup: () =>
    request<Backup>("/backups", {
      method: "POST"
    }),
  restoreBackup: (id: string) =>
    request<Backup>(`/backups/${id}/restore`, {
      method: "POST",
      body: JSON.stringify({ confirm: true })
    }),

  operationLogs: (limit = 100) =>
    request<OperationLog[]>(`/operation-logs${queryString({ limit })}`),

  venuesOverview: () => request<VenueOverview>("/venues/overview"),
  listConferences: (params: {
    q?: string;
    research_field?: string;
    ccf_rank?: string;
    year?: number;
    sort?: "updated_at" | "deadline" | "days";
    order?: "asc" | "desc";
    limit?: number;
    offset?: number;
  }) =>
    request<{ items: Conference[]; total: number; limit: number; offset: number }>(
      `/venues/conferences${queryString(params)}`
    ),
  conferenceFacets: () => request<ConferenceFacets>("/venues/conferences/facets"),
  createConference: (payload: Record<string, unknown>) =>
    request<Conference>("/venues/conferences", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  updateConference: (id: string, payload: Record<string, unknown>) =>
    request<Conference>(`/venues/conferences/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    }),
  archiveConference: (id: string) =>
    request<void>(`/venues/conferences/${id}`, { method: "DELETE" }),

  listJournals: (params: {
    q?: string;
    publisher?: string;
    research_field?: string;
    indexing?: string;
    ranking_system?: string;
    ranking_category?: string;
    ranking_year?: number;
    subject_category?: string;
    limit?: number;
    offset?: number;
  }) =>
    request<{ items: Journal[]; total: number; limit: number; offset: number }>(
      `/venues/journals${queryString(params)}`
    ),
  journalFacets: () => request<JournalFacets>("/venues/journals/facets"),
  createJournal: (payload: Record<string, unknown>) =>
    request<Journal>("/venues/journals", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  updateJournal: (id: string, payload: Record<string, unknown>) =>
    request<Journal>(`/venues/journals/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    }),
  archiveJournal: (id: string) =>
    request<void>(`/venues/journals/${id}`, { method: "DELETE" }),
  enrichJournalWithCrossref: (id: string) =>
    request<Journal>(`/venues/journals/${id}/enrich/crossref`, {
      method: "POST"
    }),
  listJournalEvaluations: (journalId: string) =>
    request<{ items: JournalEvaluation[] }>(
      `/venues/journals/${journalId}/evaluations`
    ),
  createJournalEvaluation: (
    journalId: string,
    payload: Record<string, unknown>
  ) =>
    request<JournalEvaluation>(`/venues/journals/${journalId}/evaluations`, {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  updateJournalEvaluation: (
    evaluationId: string,
    payload: Record<string, unknown>
  ) =>
    request<JournalEvaluation>(
      `/venues/journal-evaluations/${evaluationId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload)
      }
    ),
  archiveJournalEvaluation: (evaluationId: string) =>
    request<void>(`/venues/journal-evaluations/${evaluationId}`, {
      method: "DELETE"
    }),
  rankingSystems: () =>
    request<JournalRankingSystem[]>("/venues/ranking-systems"),
  createRankingSystem: (payload: Record<string, unknown>) =>
    request<JournalRankingSystem>("/venues/ranking-systems", {
      method: "POST",
      body: JSON.stringify(payload)
    }),

  listSpecialIssues: (params: {
    q?: string;
    journal_id?: string;
    submission_status?: string;
    publisher?: string;
    research_field?: string;
    limit?: number;
    offset?: number;
  }) =>
    request<{
      items: SpecialIssue[];
      total: number;
      limit: number;
      offset: number;
    }>(`/venues/special-issues${queryString(params)}`),
  createSpecialIssue: (payload: Record<string, unknown>) =>
    request<SpecialIssue>("/venues/special-issues", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  updateSpecialIssue: (id: string, payload: Record<string, unknown>) =>
    request<SpecialIssue>(`/venues/special-issues/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    }),
  archiveSpecialIssue: (id: string) =>
    request<void>(`/venues/special-issues/${id}`, { method: "DELETE" }),

  venueDeadlines: (params: {
    start?: string;
    end?: string;
    include_expired?: boolean;
  }) =>
    request<{ items: VenueDeadlineItem[] }>(
      `/venues/deadlines${queryString(params)}`
    ),
  venueWatchlist: () =>
    request<{ items: VenueWatch[] }>("/venues/watchlist"),
  createVenueWatch: (payload: Record<string, unknown>) =>
    request<VenueWatch>("/venues/watchlist", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  updateVenueWatch: (id: string, payload: Record<string, unknown>) =>
    request<VenueWatch>(`/venues/watchlist/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    }),
  removeVenueWatch: (id: string) =>
    request<void>(`/venues/watchlist/${id}`, { method: "DELETE" }),
  projectVenues: (projectId: string) =>
    request<{ items: ProjectVenueItem[] }>(`/venues/projects/${projectId}`),

  venueSources: () => request<VenueSource[]>("/venues/sources"),
  venueSyncStatus: () =>
    request<VenueSyncStatus>("/venues/sync-status"),
  updateVenueSource: (id: string, payload: Record<string, unknown>) =>
    request<VenueSource>(`/venues/sources/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    }),
  refreshVenues: (sourceKey?: string) =>
    request<VenueRefreshResponse>(
      `/venues/refresh${queryString({ source_key: sourceKey })}`,
      { method: "POST" }
    ),
  refreshVenueSource: (id: string) =>
    request<VenueRefreshResponse>(`/venues/sources/${id}/refresh`, {
      method: "POST"
    }),
  venueUpdateLogs: () => request<VenueUpdateLog[]>("/venues/update-logs"),
  importVenuesCsv: (kind: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<{
      kind: string;
      created: number;
      updated: number;
      skipped: number;
    }>(`/venues/import/csv${queryString({ kind })}`, {
      method: "POST",
      body: form
    });
  }
};

