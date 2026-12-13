import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/lib/api";
import type { DemoDataCreate } from "@/lib/types";

export const DEMO_DATA_QUERY_KEY = ["demo-data"] as const;

export function buildDemoDataPayload(
  t: (key: string) => string,
  language: "zh-CN" | "en-US"
): DemoDataCreate {
  return {
    language,
    project: {
      name: t("demo.projectName"),
      description: t("demo.projectDescription"),
      category: t("demo.category")
    },
    tasks: [
      {
        title: t("demo.taskQuestion"),
        description: t("demo.taskQuestionDescription"),
        status: "completed",
        priority: "high",
        due_in_days: 0,
        tags: [t("demo.planningTag")]
      },
      {
        title: t("demo.taskLiterature"),
        description: t("demo.taskLiteratureDescription"),
        status: "in_progress",
        priority: "medium",
        due_in_days: 1,
        tags: [t("demo.literatureTag")]
      },
      {
        title: t("demo.taskData"),
        description: t("demo.taskDataDescription"),
        status: "todo",
        priority: "high",
        due_in_days: 3,
        tags: [t("demo.dataTag")]
      },
      {
        title: t("demo.taskSummary"),
        description: t("demo.taskSummaryDescription"),
        status: "todo",
        priority: "low",
        due_in_days: 5,
        tags: [t("demo.analysisTag")]
      }
    ]
  };
}

export function useDemoStatus() {
  return useQuery({
    queryKey: DEMO_DATA_QUERY_KEY,
    queryFn: api.getDemoStatus
  });
}

export function useDemoBootstrap() {
  const { t, i18n } = useTranslation("settings");
  const queryClient = useQueryClient();
  const attempted = useRef(false);
  const statusQuery = useDemoStatus();
  const mutation = useMutation({
    mutationFn: (payload: DemoDataCreate) => api.bootstrapDemoData(payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
        queryClient.invalidateQueries({ queryKey: ["tasks"] }),
        queryClient.invalidateQueries({ queryKey: ["planner"] }),
        queryClient.invalidateQueries({ queryKey: DEMO_DATA_QUERY_KEY })
      ]);
    }
  });

  useEffect(() => {
    if (!statusQuery.data?.can_bootstrap || attempted.current) return;
    attempted.current = true;
    const language = i18n.resolvedLanguage === "en-US" ? "en-US" : "zh-CN";
    mutation.mutate(buildDemoDataPayload(t, language));
  }, [i18n.resolvedLanguage, mutation, statusQuery.data?.can_bootstrap, t]);
}
