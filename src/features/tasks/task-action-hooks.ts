import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { AppToast as toast } from "@/components/ui/toast";
import { api } from "@/lib/api";

function useTaskInvalidation() {
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["record-trash"] }),
      queryClient.invalidateQueries({ queryKey: ["tasks"] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      queryClient.invalidateQueries({ queryKey: ["planner"] }),
      queryClient.invalidateQueries({ queryKey: ["projects"] }),
      queryClient.invalidateQueries({ queryKey: ["project"] }),
      queryClient.invalidateQueries({ queryKey: ["search"] }),
      queryClient.invalidateQueries({ queryKey: ["operation-logs"] })
    ]);
  };
}

export function useArchiveTask(onSuccess?: () => void) {
  const { t } = useTranslation("tasks");
  const invalidate = useTaskInvalidation();
  return useMutation({
    mutationFn: api.archiveTask,
    onSuccess: async () => {
      await invalidate();
      toast.success(t("toast.archived"));
      onSuccess?.();
    },
    onError: () => toast.error(t("toast.archiveFailed"))
  });
}

export function useRestoreArchivedTask() {
  const { t } = useTranslation("tasks");
  const invalidate = useTaskInvalidation();
  return useMutation({
    mutationFn: api.restoreArchivedTask,
    onSuccess: async () => {
      await invalidate();
      toast.success(t("toast.restoredFromArchive"));
    },
    onError: () => toast.error(t("toast.restoreFailed"))
  });
}

export function useTrashTask(onSuccess?: () => void) {
  const { t } = useTranslation("tasks");
  const invalidate = useTaskInvalidation();
  return useMutation({
    mutationFn: api.trashTask,
    onSuccess: async () => {
      await invalidate();
      toast.success(t("toast.movedToTrash"));
      onSuccess?.();
    },
    onError: () => toast.error(t("toast.trashFailed"))
  });
}
