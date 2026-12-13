import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArchiveRestore,
  DatabaseBackup,
  Download,
  FileArchive,
  RefreshCw
} from "lucide-react";
import { useState } from "react";
import { AppToast as toast } from "@/components/ui/toast";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { AppAlert, EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { SettingsPanel } from "@/features/settings/settings-layout";
import { api } from "@/lib/api";
import type { Backup } from "@/lib/types";
import { formatBytes, relativeTime } from "@/lib/utils";

export function BackupSettings() {
  const { t } = useTranslation(["settings", "common"]);
  const queryClient = useQueryClient();
  const [restoreTarget, setRestoreTarget] = useState<Backup | null>(null);
  const backupsQuery = useQuery({
    queryKey: ["backups"],
    queryFn: api.listBackups
  });
  const pathInfoQuery = useQuery({
    queryKey: ["path-info"],
    queryFn: api.getPathInfo
  });

  const createMutation = useMutation({
    mutationFn: api.createBackup,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["backups"] });
      toast.success(t("settings:backup.created"));
    },
    onError: () => {
      toast.error(t("settings:backup.backupFailed"));
    }
  });

  const restoreMutation = useMutation({
    mutationFn: (id: string) => api.restoreBackup(id),
    onSuccess: async () => {
      setRestoreTarget(null);
      await queryClient.invalidateQueries();
      toast.success(t("settings:backup.restored"));
    },
    onError: () => {
      toast.error(t("settings:backup.restoreFailed"));
    }
  });

  return (
    <SettingsPanel
      title={t("settings:backup.title")}
      action={
        <Button
          variant="primary"
          icon={<DatabaseBackup className="h-4 w-4" aria-hidden="true" />}
          loading={createMutation.isPending}
          onClick={() => createMutation.mutate()}
        >
          {t("settings:backup.create")}
        </Button>
      }
    >
      <AppAlert
        tone="warning"
        title={
          <span className="flex items-center gap-2">
            <FileArchive className="h-4 w-4" aria-hidden="true" />
            {t("settings:backup.databaseOnly")}
          </span>
        }
      >
        <p>{t("settings:backup.databaseOnlyDescription")}</p>
        <p className="mt-1 break-all font-mono text-[13px] text-secondary">
          {pathInfoQuery.data?.backup_directory ?? t("common:states.loading")}
        </p>
      </AppAlert>

      {backupsQuery.isError ? (
        <ErrorState
          description={t("common:errors.loadSettings")}
          onRetry={() => backupsQuery.refetch()}
        />
      ) : backupsQuery.isLoading ? (
        <Skeleton className="h-56" />
      ) : backupsQuery.data?.length ? (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div>
              <h2 className="text-base font-semibold text-ink">
                {t("settings:backup.recent")}
              </h2>
              <p className="mt-0.5 text-[13px] text-secondary">
                {t("settings:backup.available", { count: backupsQuery.data.length })}
              </p>
            </div>
            <Button
              variant="icon"
              onClick={() => backupsQuery.refetch()}
              aria-label={t("settings:backup.refresh")}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
          <div className="divide-y divide-line">
            {backupsQuery.data.map((backup) => (
              <div
                key={backup.id}
                className="flex flex-col justify-between gap-3 px-4 py-3 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                    <Download className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-mono text-sm text-ink">{backup.filename}</p>
                    <p className="mt-1 text-[13px] text-secondary">
                      {relativeTime(backup.created_at)} · {formatBytes(backup.size_bytes)}
                    </p>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => setRestoreTarget(backup)}
                >
                  {t("common:actions.restore")}
                </Button>
              </div>
            ))}
          </div>
        </Card>
      ) : (
        <Card className="p-6">
          <EmptyState
            icon={<DatabaseBackup className="h-5 w-5" aria-hidden="true" />}
            title={t("settings:backup.emptyTitle")}
            compact
          />
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        onOpenChange={(open) => !open && setRestoreTarget(null)}
        title={t("settings:backup.restoreTitle")}
        description={t("settings:backup.restoreDescription", {
          filename: restoreTarget?.filename ?? t("settings:backup.recent")
        })}
        confirmLabel={t("settings:backup.restoreConfirm")}
        destructive
        loading={restoreMutation.isPending}
        onConfirm={() =>
          restoreTarget && restoreMutation.mutate(restoreTarget.id)
        }
      />
    </SettingsPanel>
  );
}

