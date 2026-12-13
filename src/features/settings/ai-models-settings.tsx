import { Cloud, Laptop, Orbit } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SettingsPanel } from "@/features/settings/settings-layout";

export function AiModelsSettings() {
  const { t } = useTranslation("settings");
  const navigate = useNavigate();
  return (
    <SettingsPanel
      title={t("aiModels.title")}
      action={<Button variant="secondary" icon={<Orbit className="size-4" aria-hidden="true" />} onClick={() => navigate("/ai-lab")}>{t("aiModels.viewLab")}</Button>}
    >
      <Card className="divide-y divide-line px-4">
        <section className="flex items-start gap-3 py-3">
          <Cloud className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-ink">{t("aiModels.cloud")}</h2>
            <p className="mt-0.5 text-sm leading-5 text-secondary">{t("aiModels.securityDependency")}</p>
          </div>
        </section>
        <section className="flex items-start gap-3 py-3">
          <Laptop className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-ink">{t("aiModels.local")}</h2>
            <p className="mt-0.5 text-sm leading-5 text-secondary">{t("aiModels.noService")}</p>
          </div>
        </section>
      </Card>
    </SettingsPanel>
  );
}
