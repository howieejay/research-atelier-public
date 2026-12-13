import { clsx, type ClassValue } from "clsx";
import { format, parseISO } from "date-fns";
import { twMerge } from "tailwind-merge";
import i18n from "@/i18n";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function relativeTime(value: string | null) {
  if (!value) return i18n.t("time.notSet");
  const target = parseISO(value).getTime();
  const diffSeconds = Math.round((target - Date.now()) / 1000);
  const locale = i18n.resolvedLanguage ?? "zh-CN";
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["week", 604_800],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
    ["second", 1]
  ];
  for (const [unit, seconds] of units) {
    if (Math.abs(diffSeconds) >= seconds || unit === "second") {
      return formatter.format(Math.round(diffSeconds / seconds), unit);
    }
  }
  return i18n.t("time.justNow");
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function toIsoDate(date: Date) {
  return format(date, "yyyy-MM-dd");
}

export function formatLocalDate(
  value: string | Date,
  locale = i18n.resolvedLanguage ?? "zh-CN",
  style: "short" | "long" | "current-year" = "long"
) {
  const date = typeof value === "string" ? parseISO(value) : value;
  const useShortDate = style === "short" || (style === "current-year" && date.getFullYear() === new Date().getFullYear());
  return new Intl.DateTimeFormat(locale, useShortDate
    ? { month: "short", day: "numeric" }
    : { year: "numeric", month: "long", day: "numeric" }).format(date);
}

