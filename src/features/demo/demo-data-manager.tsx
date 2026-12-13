import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AppToast as toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { api } from "@/lib/api";
import {
  buildDemoDataPayload,
  DEMO_DATA_QUERY_KEY,
  useDemoStatus
} from "@/features/demo/demo-data";

export function DemoDataManager() {
  const { t, i18n } = useTranslation("settings");
  const queryClient = useQueryClient();
  const statusQuery = useDemoStatus();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const invalidateWorkspace = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      queryClient.invalidateQueries({ queryKey: ["projects"] }),
      queryClient.invalidateQueries({ queryKey: ["tasks"] }),
      queryClient.invalidateQueries({ queryKey: ["planner"] }),
      queryClient.invalidateQueries({ queryKey: DEMO_DATA_QUERY_KEY })
    ]);
  };

  const createMutation = useMutation({
    mutationFn: () => {
      const language = i18n.resolvedLanguage === "en-US" ? "en-US" : "zh-CN";
      return api.createDemoData(buildDemoDataPayload(t, language));
    },
    onSuccess: async () => {
      await invalidateWorkspace();
      toast.success(t("demo.created"));
    },
    onError: () => toast.error(t("demo.createFailed"))
  });

  const clearMutation = useMutation({
    mutationFn: api.clearDemoData,
    onSuccess: async () => {
      setConfirmOpen(false);
      await invalidateWorkspace();
      toast.success(t("demo.cleared"));
    },
    onError: () => toast.error(t("demo.clearFailed"))
  });

  const hasDemoData =
    (statusQuery.data?.demo_project_count ?? 0) > 0 ||
    (statusQuery.data?.demo_task_count ?? 0) > 0;

  return (
    <div className="mt-4 rounded-xl border border-line bg-subtle/55 p-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div>
          <p className="text-base font-semibold text-ink">{t("demo.title")}</p>
          <p className="mt-0.5 text-sm text-secondary" role="status">
            {hasDemoData
              ? t("demo.activeCount", {
                  projects: statusQuery.data?.demo_project_count ?? 0,
                  tasks: statusQuery.data?.demo_task_count ?? 0
                })
              : t("demo.none")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            loading={createMutation.isPending}
            disabled={!statusQuery.data?.can_create || hasDemoData}
            onClick={() => createMutation.mutate()}
            icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            {t("demo.create")}
          </Button>
          <Button
            variant="destructive"
            size="sm"
            disabled={!hasDemoData}
            onClick={() => setConfirmOpen(true)}
            icon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            {t("demo.clear")}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t("demo.clearTitle")}
        description={t("demo.clearDescription")}
        confirmLabel={t("demo.clearConfirm")}
        destructive
        loading={clearMutation.isPending}
        onConfirm={() => clearMutation.mutate()}
      />
    </div>
  );
}
