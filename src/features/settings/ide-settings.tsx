import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { AppToast as toast } from "@/components/ui/toast";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AppAlert, Skeleton } from "@/components/ui/feedback";
import { Field } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/ui/select";
import { SettingsPanel } from "@/features/settings/settings-layout";
import { useSettingsQuery, useUpdateSetting } from "@/features/settings/hooks";

export function IdeSettings() {
  const { t } = useTranslation("settings");
  const settingsQuery = useSettingsQuery();
  const updateSetting = useUpdateSetting();
  const [vscodePath, setVscodePath] = useState("");
  const [pycharmPath, setPycharmPath] = useState("");
  const [defaultIde, setDefaultIde] = useState<"vscode" | "pycharm">("vscode");

  useEffect(() => {
    if (!settingsQuery.data) return;
    setVscodePath(settingsQuery.data["ide.vscode_path"]);
    setPycharmPath(settingsQuery.data["ide.pycharm_path"]);
    setDefaultIde(settingsQuery.data["ide.default_ide"]);
  }, [settingsQuery.data]);

  if (settingsQuery.isLoading) return <Skeleton className="h-80" />;

  const save = async () => {
    try {
      await Promise.all([
        updateSetting.mutateAsync({ key: "ide.vscode_path", value: vscodePath }),
        updateSetting.mutateAsync({ key: "ide.pycharm_path", value: pycharmPath }),
        updateSetting.mutateAsync({ key: "ide.default_ide", value: defaultIde })
      ]);
      toast.success(t("ide.saved"));
    } catch {
      // Shared hook reports field-level save failure.
    }
  };

  return (
    <SettingsPanel
      title={t("ide.title")}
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
      <Card className="p-5">
        <div className="grid gap-4 lg:grid-cols-2">
          <Field
            label={t("ide.vscode")}
            htmlFor="vscode-path"
          >
            <Input
              id="vscode-path"
              value={vscodePath}
              onChange={(event) => setVscodePath(event.target.value)}
              placeholder={t("ide.vscodePlaceholder")}
            />
          </Field>
          <Field
            label={t("ide.pycharm")}
            htmlFor="pycharm-path"
          >
            <Input
              id="pycharm-path"
              value={pycharmPath}
              onChange={(event) => setPycharmPath(event.target.value)}
              placeholder={t("ide.pycharmPlaceholder")}
            />
          </Field>
          <Field label={t("ide.defaultIde")} htmlFor="default-ide">
            <AppSelect
              id="default-ide"
              value={defaultIde}
              onValueChange={(value) =>
                setDefaultIde(value as "vscode" | "pycharm")
              }
              options={[
                { value: "vscode", label: "VS Code" },
                { value: "pycharm", label: "PyCharm" }
              ]}
            />
          </Field>
        </div>
      </Card>
      <AppAlert tone="info">{t("ide.laterHint")}</AppAlert>
    </SettingsPanel>
  );
}

