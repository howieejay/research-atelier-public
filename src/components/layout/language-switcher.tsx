import { Languages } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { AppToast as toast } from "@/components/ui/toast";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from "@/components/ui/dropdown";
import { changeAppLanguage, type AppLanguage } from "@/i18n";
import { api } from "@/lib/api";
import type { SettingsRecord } from "@/lib/types";

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const switchingRef = useRef(false);
  const language = (i18n.resolvedLanguage ?? "zh-CN") as AppLanguage;

  const chooseLanguage = async (next: AppLanguage) => {
    if (next === i18n.resolvedLanguage || switchingRef.current) return;
    switchingRef.current = true;
    try {
      queryClient.setQueryData<SettingsRecord>(["settings"], (current) =>
        current ? { ...current, "appearance.language": next } : current
      );
      await changeAppLanguage(next);
      await api.updateSetting("appearance.language", next);
    } catch {
      // The local preference still applies when the backend is offline.
    } finally {
      switchingRef.current = false;
    }
    toast.success(t("language.changed"));
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-9 gap-1.5 rounded-full border border-line bg-surface px-2 text-secondary hover:text-primary sm:px-3"
          aria-label={t("language.switch")}
        >
          <Languages className="h-4 w-4" aria-hidden="true" />
          <span className="hidden text-[11px] font-semibold sm:inline">
            {t("language.display")}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel>{t("language.switch")}</DropdownMenuLabel>
        <DropdownMenuItem
          onSelect={() => void chooseLanguage("zh-CN")}
          className={language === "zh-CN" ? "bg-primary-soft text-primary" : ""}
        >
          <span className="font-medium">{t("language.zhCN")}</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => void chooseLanguage("en-US")}
          className={language === "en-US" ? "bg-primary-soft text-primary" : ""}
        >
          <span className="font-medium">{t("language.enUS")}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
