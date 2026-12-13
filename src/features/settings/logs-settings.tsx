import { useQuery } from "@tanstack/react-query";
import { History, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { SettingsPanel } from "@/features/settings/settings-layout";
import { api } from "@/lib/api";
import { relativeTime } from "@/lib/utils";

export function LogsSettings() {
  const { t } = useTranslation(["settings", "common"]);
  const logsQuery = useQuery({
    queryKey: ["operation-logs", 200],
    queryFn: () => api.operationLogs(200)
  });

  return (
    <SettingsPanel
      title={t("settings:logs.title")}
      action={
        <Button
          variant="secondary"
          icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
          loading={logsQuery.isFetching}
          onClick={() => logsQuery.refetch()}
        >
          {t("common:actions.refresh")}
        </Button>
      }
    >
      {logsQuery.isError ? (
        <ErrorState
          description={t("settings:logs.loadFailed")}
          onRetry={() => logsQuery.refetch()}
        />
      ) : logsQuery.isLoading ? (
        <Skeleton className="h-80" />
      ) : logsQuery.data?.length ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-sidebar/60 text-[15px] text-ink">
                  <th scope="col" className="px-4 py-3 font-semibold">{t("settings:logs.time")}</th>
                  <th scope="col" className="px-4 py-3 font-semibold">{t("settings:logs.action")}</th>
                  <th scope="col" className="px-4 py-3 font-semibold">{t("settings:logs.entity")}</th>
                  <th scope="col" className="px-4 py-3 font-semibold">{t("settings:logs.summary")}</th>
                  <th scope="col" className="px-4 py-3 font-semibold">{t("settings:logs.actor")}</th>
                </tr>
              </thead>
              <tbody>
                {logsQuery.data.map((log) => (
                  <tr
                    key={log.id}
                    className="border-b border-line last:border-b-0 hover:bg-surface-hover"
                  >
                    <td className="whitespace-nowrap px-4 py-3 text-[13px] text-secondary">
                      {relativeTime(log.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone="blue" className="text-[13px]">{log.action}</Badge>
                    </td>
                    <td className="px-4 py-3 text-[13px] text-secondary">
                      {log.entity_type}
                    </td>
                    <td className="max-w-md px-4 py-3 text-sm text-ink">
                      {log.summary}
                    </td>
                    <td className="px-4 py-3 text-[13px] text-secondary">{log.actor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card className="p-6">
          <EmptyState
            icon={<History className="h-5 w-5" aria-hidden="true" />}
            title={t("settings:logs.emptyTitle")}
            compact
          />
        </Card>
      )}
    </SettingsPanel>
  );
}

