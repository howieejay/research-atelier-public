import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { AppSelect } from "@/components/ui/select";
import { AppToast as toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import type { Project, ProjectWorkingStatus } from "@/lib/types";

const workingStatuses: ProjectWorkingStatus[] = ["planning", "active", "on_hold", "completed"];

export function ProjectArchiveRestoreDialog({
  project,
  onClose,
  onRestored
}: {
  project: Project;
  onClose: () => void;
  onRestored?: (project: Project) => void;
}) {
  const { t } = useTranslation(["projects", "common"]);
  const queryClient = useQueryClient();
  const [selectedStatus, setSelectedStatus] = useState<ProjectWorkingStatus | "">("");
  const status = project.archive_previous_status ?? selectedStatus;
  const restore = useMutation({
    mutationFn: (status: ProjectWorkingStatus) => api.restoreProjectArchive(project.id, status),
    onSuccess: async (restored) => {
      queryClient.setQueryData(["project", restored.id], restored);
      onRestored?.(restored);
      onClose();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["project-venues", restored.id] }),
        ...["projects", "dashboard", "planner", "search", "operation-logs", "demo-data"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] })
        )
      ]);
      toast.success(t("restore.success"));
    },
    onError: () => toast.error(t("restore.failed"))
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !restore.isPending && onClose()}
      title={t("restore.title")}
      description={project.archive_previous_status
        ? t("restore.savedStatus", {
            name: project.name,
            status: t(`common:status.project.${project.archive_previous_status}`)
          })
        : t("restore.chooseStatus", { name: project.name })}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={restore.isPending}>
            {t("common:actions.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={!status}
            loading={restore.isPending}
            onClick={() => status && restore.mutate(status)}
          >
            {t("restore.action")}
          </Button>
        </>
      }
    >
      {project.archive_previous_status ? null : (
        <AppSelect
          aria-label={t("restore.statusLabel")}
          placeholder={t("restore.selectStatus")}
          value={selectedStatus}
          disabled={restore.isPending}
          onValueChange={(value) => setSelectedStatus(value as ProjectWorkingStatus)}
          options={workingStatuses.map((value) => ({
            value,
            label: t(`common:status.project.${value}`)
          }))}
        />
      )}
    </Dialog>
  );
}
