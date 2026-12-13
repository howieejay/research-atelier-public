import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/app/app-shell";
import { Providers } from "@/app/providers";
import { researchResourcesLanding, researchToolsLanding } from "@/components/layout/nav-config";
import { DashboardPage } from "@/features/dashboard/dashboard-page";
import { AttachmentsPage } from "@/features/attachments/attachments-page";
import { CalendarPage } from "@/features/calendar/calendar-page";
import { NotFoundPage } from "@/features/planned/not-found-page";
import { LegacyTrashEntry } from "@/components/feature/record-trash";
import { NotesPage } from "@/features/notes/notes-page";
import { ResearchHeatmap } from "@/features/planner/research-heatmap";
import { PlannedPage } from "@/features/planned/planned-page";
import { ProjectDetailPage } from "@/features/projects/project-detail-page";
import { ProjectsPage } from "@/features/projects/projects-page";
import { ResourceOverviewPage } from "@/features/resources/resource-overview-page";
import { AiModelsSettings } from "@/features/settings/ai-models-settings";
import { AppearanceSettings } from "@/features/settings/appearance-settings";
import { BackupSettings } from "@/features/settings/backup-settings";
import { GeneralSettings } from "@/features/settings/general-settings";
import { IdeSettings } from "@/features/settings/ide-settings";
import { LogsSettings } from "@/features/settings/logs-settings";
import { PythonSettings } from "@/features/settings/python-settings";
import { SecuritySettings } from "@/features/settings/security-settings";
import { SettingsLayout } from "@/features/settings/settings-layout";
import { StorageSettings } from "@/features/settings/storage-settings";
import { TasksPage } from "@/features/tasks/tasks-page";
import { VenuesPage } from "@/features/venues/venues-page";
import { DailyPlannerPage } from "@/features/planner/daily-planner-page";
import { PlannerOverviewPage } from "@/features/planner/planner-overview-page";
import { ReportsPage } from "@/features/planner/reports-page";
import { WeeklyPlannerPage } from "@/features/planner/weekly-planner-page";
import { WorkAnalyticsPage } from "@/features/planner/work-analytics-page";
import { WorkLogPage } from "@/features/planner/work-log-page";

export function App() {
  return (
    <Providers>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<DashboardPage />} />
            <Route path="projects" element={<ProjectsPage />} />
            <Route path="projects/:projectId" element={<ProjectDetailPage />} />
            <Route path="tasks" element={<TasksPage />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="planner" element={<PlannerOverviewPage />} />
            <Route path="planner/daily" element={<DailyPlannerPage />} />
            <Route path="planner/weekly" element={<WeeklyPlannerPage />} />
            <Route path="planner/logs" element={<WorkLogPage />} />
            <Route path="planner/reports" element={<ReportsPage />} />
            <Route path="planner/analytics" element={<WorkAnalyticsPage />} />
            <Route path={researchResourcesLanding} element={<ResourceOverviewPage />} />
            <Route path="research-tools" element={<Navigate to={researchToolsLanding} replace />} />
            <Route path="attachments" element={<AttachmentsPage />} />
            <Route path="literature" element={<PlannedPage />} />
            <Route path="venues" element={<VenuesPage />} />
            <Route path="data-library" element={<PlannedPage />} />
            <Route path={researchToolsLanding} element={<PlannedPage />} />
            <Route path="python-lab" element={<PlannedPage />} />
            <Route path="ai-lab" element={<PlannedPage />} />
            <Route path="trash" element={<LegacyTrashEntry />} />
            <Route path="notes" element={<NotesPage />} />
            <Route path="knowledge-base" element={<PlannedPage />} />
            <Route path="writing" element={<PlannedPage />} />
            <Route path="ai-assistant" element={<PlannedPage />} />
            <Route path="research-analytics" element={<ResearchHeatmap standalone />} />
            <Route path="settings" element={<SettingsLayout />}>
              <Route index element={<Navigate to="general" replace />} />
              <Route path="general" element={<GeneralSettings />} />
              <Route path="appearance" element={<AppearanceSettings />} />
              <Route path="storage" element={<StorageSettings />} />
              <Route path="python" element={<PythonSettings />} />
              <Route path="ide" element={<IdeSettings />} />
              <Route path="ai-models" element={<AiModelsSettings />} />
              <Route path="security" element={<SecuritySettings />} />
              <Route path="backup" element={<BackupSettings />} />
              <Route path="logs" element={<LogsSettings />} />
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </Providers>
  );
}

