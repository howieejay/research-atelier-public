import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import zhCommon from "@/i18n/locales/zh-CN/common.json";
import zhDashboard from "@/i18n/locales/zh-CN/dashboard.json";
import zhProjects from "@/i18n/locales/zh-CN/projects.json";
import zhTasks from "@/i18n/locales/zh-CN/tasks.json";
import zhLiterature from "@/i18n/locales/zh-CN/literature.json";
import zhDatasets from "@/i18n/locales/zh-CN/datasets.json";
import zhAnalysis from "@/i18n/locales/zh-CN/analysis.json";
import zhPython from "@/i18n/locales/zh-CN/python.json";
import zhAi from "@/i18n/locales/zh-CN/ai.json";
import zhSettings from "@/i18n/locales/zh-CN/settings.json";
import zhVenues from "@/i18n/locales/zh-CN/venues.json";
import zhPlanner from "@/i18n/locales/zh-CN/planner.json";
import enCommon from "@/i18n/locales/en-US/common.json";
import enDashboard from "@/i18n/locales/en-US/dashboard.json";
import enProjects from "@/i18n/locales/en-US/projects.json";
import enTasks from "@/i18n/locales/en-US/tasks.json";
import enLiterature from "@/i18n/locales/en-US/literature.json";
import enDatasets from "@/i18n/locales/en-US/datasets.json";
import enAnalysis from "@/i18n/locales/en-US/analysis.json";
import enPython from "@/i18n/locales/en-US/python.json";
import enAi from "@/i18n/locales/en-US/ai.json";
import enSettings from "@/i18n/locales/en-US/settings.json";
import enVenues from "@/i18n/locales/en-US/venues.json";
import enPlanner from "@/i18n/locales/en-US/planner.json";

export const SUPPORTED_LANGUAGES = ["zh-CN", "en-US"] as const;
export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number];
export const LANGUAGE_STORAGE_KEY = "research-atelier-language";

function readStoredLanguage(): AppLanguage {
  const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  return stored === "en-US" ? "en-US" : "zh-CN";
}

void i18n.use(initReactI18next).init({
  resources: {
    "zh-CN": {
      common: zhCommon,
      dashboard: zhDashboard,
      projects: zhProjects,
      tasks: zhTasks,
      literature: zhLiterature,
      datasets: zhDatasets,
      analysis: zhAnalysis,
      python: zhPython,
      ai: zhAi,
      settings: zhSettings,
      venues: zhVenues,
      planner: zhPlanner
    },
    "en-US": {
      common: enCommon,
      dashboard: enDashboard,
      projects: enProjects,
      tasks: enTasks,
      literature: enLiterature,
      datasets: enDatasets,
      analysis: enAnalysis,
      python: enPython,
      ai: enAi,
      settings: enSettings,
      venues: enVenues,
      planner: enPlanner
    }
  },
  lng: readStoredLanguage(),
  fallbackLng: "zh-CN",
  defaultNS: "common",
  ns: [
    "common",
    "dashboard",
    "projects",
    "tasks",
    "literature",
    "datasets",
    "analysis",
    "python",
    "ai",
    "settings",
    "venues",
    "planner"
  ],
  interpolation: { escapeValue: false },
  initAsync: false,
  returnNull: false
});

document.documentElement.lang = i18n.resolvedLanguage ?? "zh-CN";

export async function changeAppLanguage(language: AppLanguage) {
  window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  await i18n.changeLanguage(language);
  document.documentElement.lang = language;
}

export function getStoredLanguage(): AppLanguage | null {
  const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  return stored === "zh-CN" || stored === "en-US" ? stored : null;
}

export default i18n;
