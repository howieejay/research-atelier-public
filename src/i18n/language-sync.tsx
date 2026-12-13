import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ApiError, api } from "@/lib/api";
import {
  changeAppLanguage,
  getStoredLanguage,
  type AppLanguage
} from "@/i18n";

export function LanguageSync() {
  const { i18n } = useTranslation();
  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: api.getSettings
  });

  useEffect(() => {
    if (!settingsQuery.data) return;
    const stored = getStoredLanguage();
    const preferred = (stored ??
      settingsQuery.data["appearance.language"] ??
      "zh-CN") as AppLanguage;
    if (i18n.resolvedLanguage !== preferred) {
      void changeAppLanguage(preferred);
    }
    if (stored && stored !== settingsQuery.data["appearance.language"]) {
      void api
        .updateSetting("appearance.language", stored)
        .catch((error: unknown) => {
          if (!(error instanceof ApiError)) throw error;
        });
    }
  }, [i18n, settingsQuery.data]);

  return null;
}
