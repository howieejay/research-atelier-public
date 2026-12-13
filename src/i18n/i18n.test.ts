import { describe, expect, it } from "vitest";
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
import i18n, { changeAppLanguage } from "@/i18n";

function flattenKeys(value: object, prefix = ""): string[] {
  return Object.entries(value).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (child && typeof child === "object" && !Array.isArray(child)) {
      return flattenKeys(child as object, path);
    }
    return [path];
  });
}

const pairs = [
  ["common", zhCommon, enCommon],
  ["dashboard", zhDashboard, enDashboard],
  ["projects", zhProjects, enProjects],
  ["tasks", zhTasks, enTasks],
  ["literature", zhLiterature, enLiterature],
  ["datasets", zhDatasets, enDatasets],
  ["analysis", zhAnalysis, enAnalysis],
  ["python", zhPython, enPython],
  ["ai", zhAi, enAi],
  ["settings", zhSettings, enSettings],
  ["venues", zhVenues, enVenues]
] as const;

describe("i18n resources", () => {
  it.each(pairs)("%s has matching Chinese and English keys", (_namespace, zh, en) => {
    expect(flattenKeys(en).sort()).toEqual(flattenKeys(zh).sort());
  });

  it("switches language without reloading the module", async () => {
    await changeAppLanguage("en-US");
    expect(i18n.t("status.project.active")).toBe("Active");
    await changeAppLanguage("zh-CN");
    expect(i18n.t("status.project.active")).toBe("进行中");
  });
});
