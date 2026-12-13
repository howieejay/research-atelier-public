import { useQuery } from "@tanstack/react-query";
import {
  Ban,
  FileCheck2,
  FolderLock,
  History,
  LockKeyhole,
  Network
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AppAlert } from "@/components/ui/feedback";
import { SettingsPanel } from "@/features/settings/settings-layout";
import { api } from "@/lib/api";

export function SecuritySettings() {
  const { t } = useTranslation(["settings", "common"]);
  const navigate = useNavigate();
  const logsQuery = useQuery({
    queryKey: ["operation-logs", 200],
    queryFn: () => api.operationLogs(200)
  });
  const safeguards = [
    {
      title: t("settings:security.loopback"),
      description: t("settings:security.loopbackDescription"),
      icon: Network
    },
    {
      title: t("settings:security.paths"),
      description: t("settings:security.pathsDescription"),
      icon: FolderLock
    },
    {
      title: t("settings:security.files"),
      description: t("settings:security.filesDescription"),
      icon: FileCheck2
    },
    {
      title: t("settings:security.commands"),
      description: t("settings:security.commandsDescription"),
      icon: Ban
    },
    {
      title: t("settings:security.history"),
      description: t("settings:security.historyDescription"),
      icon: History
    },
    {
      title: t("settings:security.secrets"),
      description: t("settings:security.secretsDescription"),
      icon: LockKeyhole
    }
  ];

  return (
    <SettingsPanel
      title={t("settings:security.title")}
    >
      <div className="grid gap-3 md:grid-cols-2">
        {safeguards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.title} className="p-4">
              <div className="flex gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-mint/15 text-mint-strong dark:text-mint">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-ink">{item.title}</h2>
                  <p className="mt-1 text-sm leading-6 text-secondary">{item.description}</p>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-ink">
              {t("settings:security.operationHistory")}
            </h2>
            <p className="mt-1 text-sm leading-6 text-secondary">
              {logsQuery.data
                ? t("settings:security.operationCount", {
                    count: logsQuery.data.length
                  })
                : t("common:states.loading")}
            </p>
          </div>
          <Button
            variant="secondary"
            icon={<History className="h-4 w-4" aria-hidden="true" />}
            onClick={() => navigate("/settings/logs")}
          >
            {t("settings:security.openLogs")}
          </Button>
        </div>
      </Card>

      <AppAlert tone="error" title={t("settings:security.sandboxTitle")}>
        {t("settings:security.sandboxDescription")}
      </AppAlert>
    </SettingsPanel>
  );
}
