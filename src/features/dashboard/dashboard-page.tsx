import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  DashboardError,
  ProjectProgressCard,
  QuickActions,
  StatsCards,
  TodayTasksCard,
  WelcomeBanner
} from "@/features/dashboard/dashboard-widgets";
import {
  ResearchActivityCard,
  ResearchRecordsCard,
  UpcomingDeadlinesCard
} from "@/features/dashboard/dashboard-extended-widgets";
import {
  AiAssistantCard,
  ResearchCalendar
} from "@/features/dashboard/dashboard-side-widgets";
import { PlannerDashboardCard } from "@/features/planner/planner-dashboard-card";
import { ResearchHeatmap } from "@/features/planner/research-heatmap";
import { api } from "@/lib/api";
import type { OperationLog } from "@/lib/types";
import { useLocalDay } from "@/lib/use-local-day";
import { PomodoroCard } from "./pomodoro-card";

const activityEntityTypes = new Set([
  "project",
  "task",
  "literature",
  "dataset",
  "experiment",
  "note"
]);

export function DashboardPage() {
  const { i18n } = useTranslation("dashboard");
  const today = useLocalDay();
  const dashboardQuery = useQuery({
    queryKey: ["dashboard"],
    refetchInterval: 15_000,
    queryFn: api.dashboard
  });
  const dailyQuery = useQuery({
    queryKey: ["planner", "daily", today],
    refetchInterval: 15_000,
    queryFn: () => api.dailyPlanner(today)
  });
  const plannerQuery = useQuery({
    queryKey: ["planner", "overview", today],
    refetchInterval: 15_000,
    queryFn: () => api.plannerOverview(today)
  });
  const activityQuery = useQuery({
    queryKey: ["operation-logs", "dashboard"],
    queryFn: () => api.operationLogs(40)
  });

  if (dashboardQuery.isError) {
    return <DashboardError retry={() => void dashboardQuery.refetch()} />;
  }

  const data = dashboardQuery.data;
  const activityLogs: OperationLog[] = (activityQuery.data ?? []).filter(
    (log) => activityEntityTypes.has(log.entity_type)
  );

  return (
    <div className="min-w-0 space-y-3">
      <WelcomeBanner language={i18n.resolvedLanguage ?? "zh-CN"} date={today} />
      <div className="grid min-w-0 gap-3 xl:grid-cols-[minmax(0,1.3fr)_minmax(22rem,1fr)]">
        <TodayTasksCard
          date={today}
          tasks={dailyQuery.data?.tasks}
          failed={dailyQuery.isError}
          onRetry={() => void dailyQuery.refetch()}
        />
        <UpcomingDeadlinesCard
          tasks={plannerQuery.data?.upcoming_tasks}
          failed={plannerQuery.isError}
          onRetry={() => void plannerQuery.refetch()}
        />
        <ProjectProgressCard projects={data?.recent_projects ?? []} loading={dashboardQuery.isLoading} />
        <PomodoroCard />
      </div>
      <QuickActions />
      <StatsCards dashboard={data} />
      <div className={plannerQuery.isError ? "min-w-0" : "grid min-w-0 gap-3 xl:grid-cols-2"}>
        <ResearchHeatmap compact />
        {!plannerQuery.isError && <PlannerDashboardCard data={plannerQuery.data} />}
      </div>

      <AiAssistantCard />
      <div className="grid min-w-0 gap-3 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-7">
          <ResearchActivityCard
            activity={data?.activity ?? []}
            hasActivity={data?.has_activity ?? false}
            logs={activityLogs}
            loading={dashboardQuery.isLoading || activityQuery.isLoading}
            error={activityQuery.isError}
          />
        </div>
        <div className="min-w-0 xl:col-span-5">
          <ResearchCalendar />
        </div>
      </div>
      <ResearchRecordsCard
        literature={data?.recent_literature ?? []}
        datasets={data?.recent_datasets ?? []}
        experiments={data?.recent_experiments ?? []}
      />
    </div>
  );
}
