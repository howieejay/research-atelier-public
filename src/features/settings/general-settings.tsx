import { useEffect, useState } from "react";
import { FolderSearch, Save } from "lucide-react";
import { AppToast as toast } from "@/components/ui/toast";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, Skeleton } from "@/components/ui/feedback";
import { Field } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { SettingsPanel } from "@/features/settings/settings-layout";
import { useSettingsQuery, useUpdateSetting } from "@/features/settings/hooks";
import { DemoDataManager } from "@/features/demo/demo-data-manager";
import { api } from "@/lib/api";

export function GeneralSettings() {
  const { t } = useTranslation(["settings", "common"]);
  const settingsQuery = useSettingsQuery();
  const updateSetting = useUpdateSetting();
  const [displayName, setDisplayName] = useState("");
  const [projectRoot, setProjectRoot] = useState("");
  const [browsing, setBrowsing] = useState(false);

  useEffect(() => {
    if (!settingsQuery.data) return;
    setDisplayName(settingsQuery.data["general.display_name"]);
    setProjectRoot(settingsQuery.data["general.default_project_root"]);
  }, [settingsQuery.data]);

  if (settingsQuery.isError) {
    return (
      <ErrorState
        description={t("common.loadFailed")}
        onRetry={() => settingsQuery.refetch()}
      />
    );
  }

  if (settingsQuery.isLoading) return <Skeleton className="h-96" />;

  const save = async () => {
    try {
      await Promise.all([
        updateSetting.mutateAsync({
          key: "general.display_name",
          value: displayName
        }),
        updateSetting.mutateAsync({
          key: "general.default_project_root",
          value: projectRoot
        })
      ]);
      toast.success(t("common.saved"));
    } catch {
      // Individual mutation errors are surfaced by the shared hook.
    }
  };

  const browse = async () => {
    setBrowsing(true);
    try {
      const selected = await api.pickDirectory();
      setProjectRoot(selected.path);
      toast.success(t("general.folderSelected"));
    } catch {
      toast.error(t("general.folderFailed"));
    } finally {
      setBrowsing(false);
    }
  };

  return (
    <SettingsPanel
      title={t("general.title")}
      action={
        <Button
          variant="primary"
          icon={<Save className="h-4 w-4" aria-hidden="true" />}
          loading={updateSetting.isPending}
          onClick={save}
        >
          {t("common.saveChanges")}
        </Button>
      }
    >
      <Card className="p-4">
        <label className="mb-4 flex cursor-pointer items-center gap-3 text-sm">
          <input type="checkbox" className="size-4 accent-primary" checked={settingsQuery.data?.["general.auto_archive_completed"] ?? true}
            disabled={updateSetting.isPending}
            onChange={(event) => updateSetting.mutate({ key: "general.auto_archive_completed", value: event.target.checked })} />
          {t("general.autoArchiveCompleted")}
        </label>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
          <Field
            label={t("general.displayName")}
            htmlFor="settings-display-name"
          >
            <Input
              id="settings-display-name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </Field>
          <Field
            label={t("general.projectRoot")}
            htmlFor="settings-project-root"
          >
            <div className="flex flex-wrap gap-2">
              <Input
                id="settings-project-root"
                value={projectRoot}
                containerClassName="min-w-0 flex-1 basis-44"
                onChange={(event) => setProjectRoot(event.target.value)}
                placeholder={t("general.projectRootPlaceholder")}
              />
              <Button
                variant="secondary"
                loading={browsing}
                onClick={browse}
                icon={<FolderSearch className="h-4 w-4" aria-hidden="true" />}
              >
                {t("common:actions.browse")}
              </Button>
            </div>
          </Field>
        </div>
        <DemoDataManager />
      </Card>
    </SettingsPanel>
  );
}

