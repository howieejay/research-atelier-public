import { parseISO } from "date-fns";
import ReactEChartsCore from "echarts-for-react/lib/core";
import * as echarts from "echarts/core";
import { LineChart } from "echarts/charts";
import {
  GridComponent,
  LegendComponent,
  TooltipComponent
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { ActivityPoint } from "@/lib/types";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/theme-context";

echarts.use([
  LineChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  CanvasRenderer
]);

export default function ActivityChart({
  activity
}: {
  activity: ActivityPoint[];
}) {
  const { t, i18n } = useTranslation("dashboard");
  const { resolvedTheme } = useTheme();
  const locale = i18n.resolvedLanguage ?? "zh-CN";
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string) => `rgb(${styles.getPropertyValue(name).trim()})`;
  const colors = {
    primary: token("--primary"),
    mint: token("--mint"),
    surface: token("--surface"),
    line: token("--line"),
    ink: token("--ink"),
    secondary: token("--secondary")
  };
  const option = {
    animationDuration: reduceMotion ? 0 : 260,
    grid: { left: 16, right: 16, top: 28, bottom: 4, containLabel: true },
    tooltip: {
      trigger: "axis",
      backgroundColor: colors.surface,
      borderColor: colors.line,
      textStyle: { color: colors.ink, fontSize: 13 }
    },
    legend: {
      top: 0,
      right: 0,
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: colors.secondary, fontSize: 12 }
    },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: activity.map((point) =>
        new Intl.DateTimeFormat(locale, { weekday: "short" }).format(
          parseISO(point.date)
        )
      ),
      axisLine: { lineStyle: { color: colors.line } },
      axisTick: { show: false },
      axisLabel: { color: colors.secondary, fontSize: 12 }
    },
    yAxis: {
      type: "value",
      minInterval: 1,
      splitLine: { lineStyle: { color: colors.line } },
      axisLabel: { color: colors.secondary, fontSize: 12 }
    },
    series: [
      {
        name: t("activity.tasks"),
        type: "line",
        smooth: true,
        symbol: "circle",
        symbolSize: 5,
        data: activity.map((point) => point.task_completed),
        lineStyle: { color: colors.primary, width: 2 },
        itemStyle: { color: colors.primary },
        areaStyle: { color: colors.primary, opacity: 0.08 }
      },
      {
        name: t("activity.projects"),
        type: "line",
        smooth: true,
        symbol: "circle",
        symbolSize: 5,
        data: activity.map((point) => point.project_created),
        lineStyle: { color: colors.mint, width: 2 },
        itemStyle: { color: colors.mint }
      }
    ]
  };

  return (
    <ReactEChartsCore
      echarts={echarts}
      key={resolvedTheme}
      option={option}
      style={{ height: "auto", minHeight: 144, flexGrow: 1 }}
      notMerge
    />
  );
}

