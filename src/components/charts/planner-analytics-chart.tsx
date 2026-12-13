import ReactEChartsCore from "echarts-for-react/lib/core";
import * as echarts from "echarts/core";
import { BarChart, LineChart, PieChart } from "echarts/charts";
import {
  GridComponent,
  LegendComponent,
  TooltipComponent
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/theme-context";
import type { WorkAnalyticsTrendPoint } from "@/lib/types";

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  CanvasRenderer
]);

function useChartColors() {
  const { resolvedTheme } = useTheme();
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string) => `rgb(${styles.getPropertyValue(name).trim()})`;
  return {
    resolvedTheme,
    primary: token("--primary"),
    mint: token("--mint"),
    cream: token("--cream"),
    pink: token("--pink"),
    surface: token("--surface"),
    line: token("--line"),
    ink: token("--ink"),
    secondary: token("--secondary"),
    muted: token("--muted")
  };
}

export function PlannerTrendsChart({
  points,
  height = 230
}: {
  points: WorkAnalyticsTrendPoint[];
  height?: number;
}) {
  const { t } = useTranslation("planner");
  const colors = useChartColors();
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const option = {
    animationDuration: reduceMotion ? 0 : 180,
    grid: { left: 4, right: 8, top: 24, bottom: 4, containLabel: true },
    tooltip: {
      trigger: "axis",
      backgroundColor: colors.surface,
      borderColor: colors.line,
      textStyle: { color: colors.ink, fontSize: 11 }
    },
    legend: {
      top: 0,
      right: 0,
      type: "scroll",
      itemWidth: 11,
      itemHeight: 11,
      itemGap: 14,
      textStyle: { color: colors.secondary, fontSize: 10 }
    },
    xAxis: {
      type: "category",
      data: points.map((point) => point.period.slice(5)),
      axisLine: { lineStyle: { color: colors.line } },
      axisTick: { show: false },
      axisLabel: { color: colors.muted, fontSize: 9 }
    },
    yAxis: {
      type: "value",
      minInterval: 1,
      splitLine: { lineStyle: { color: colors.line } },
      axisLabel: { color: colors.muted, fontSize: 9 }
    },
    series: [
      {
        name: t("analytics.completed"),
        type: "line",
        smooth: true,
        symbolSize: 5,
        data: points.map((point) => point.tasks_completed),
        lineStyle: { color: colors.primary, width: 2 },
        itemStyle: { color: colors.primary },
        areaStyle: { color: colors.primary, opacity: 0.08 }
      },
      {
        name: t("overview.weekLogs"),
        type: "line",
        smooth: true,
        symbolSize: 5,
        data: points.map((point) => point.logs_created),
        lineStyle: { color: colors.mint, width: 2 },
        itemStyle: { color: colors.mint }
      }
    ]
  };
  return (
    <ReactEChartsCore
      echarts={echarts}
      key={colors.resolvedTheme}
      option={option}
      style={{ height }}
      notMerge
    />
  );
}

export function PlannerDistributionChart({
  values,
  labelResolver,
  height = 210
}: {
  values: Record<string, number>;
  labelResolver: (key: string) => string;
  height?: number;
}) {
  const colors = useChartColors();
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const option = {
    animationDuration: reduceMotion ? 0 : 180,
    tooltip: {
      trigger: "item",
      backgroundColor: colors.surface,
      borderColor: colors.line,
      textStyle: { color: colors.ink, fontSize: 11 }
    },
    legend: {
      bottom: 0,
      left: "center",
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: colors.ink, fontSize: 14 }
    },
    color: [
      colors.primary,
      colors.mint,
      colors.cream,
      colors.pink,
      "#8B5CF6",
      "#0EA5E9",
      "#F97316",
      "#14B8A6"
    ],
    series: [
      {
        type: "pie",
        radius: ["48%", "72%"],
        center: ["50%", "43%"],
        avoidLabelOverlap: true,
        itemStyle: { borderColor: colors.surface, borderWidth: 2 },
        label: { show: false },
        data: Object.entries(values).map(([key, value]) => ({
          name: labelResolver(key),
          value
        }))
      }
    ]
  };
  return (
    <ReactEChartsCore
      echarts={echarts}
      key={colors.resolvedTheme}
      option={option}
      style={{ height }}
      notMerge
    />
  );
}


export function FocusDurationChart({ points, seriesLabel, minuteUnit }: {
  points: { date: string; axisLabel: string; minutes: number }[];
  seriesLabel: string;
  minuteUnit: string;
}) {
  const colors = useChartColors();
  const axisLabels = new Map(points.map((point) => [point.date, point.axisLabel]));
  const option = {
    animation: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    grid: { left: 6, right: 12, top: 14, bottom: 2, containLabel: true },
    tooltip: {
      trigger: "axis",
      confine: true,
      backgroundColor: colors.surface,
      borderColor: colors.line,
      textStyle: { color: colors.ink, fontSize: 12 },
      valueFormatter: (value: number) => `${value} ${minuteUnit}`
    },
    xAxis: {
      type: "category",
      boundaryGap: true,
      data: points.map((point) => point.date),
      axisTick: { show: false },
      axisLine: { lineStyle: { color: colors.line } },
      axisPointer: { lineStyle: { color: colors.muted, type: "dashed" } },
      axisLabel: {
        color: colors.secondary, margin: 10, fontSize: 12, hideOverlap: true,
        showMinLabel: true, showMaxLabel: true,
        formatter: (value: string) => axisLabels.get(value) ?? value,
        interval: points.length > 7
          ? (index: number) => index === points.length - 1 || (index % 7 === 0 && index < points.length - 4)
          : "auto"
      }
    },
    yAxis: {
      type: "value",
      min: 0,
      splitNumber: 3,
      minInterval: 1,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: colors.secondary, margin: 8, fontSize: 12 },
      splitLine: { lineStyle: { color: colors.line, type: "dashed" } }
    },
    series: [{
      name: seriesLabel,
      type: "line",
      showSymbol: false,
      symbol: "circle",
      symbolSize: 7,
      data: points.map((point) => point.minutes),
      lineStyle: { width: 2.5, color: colors.primary },
      itemStyle: { color: colors.primary },
      areaStyle: { color: colors.primary, opacity: 0.11 }
    }]
  };
  return (
    <ReactEChartsCore echarts={echarts} key={colors.resolvedTheme} option={option}
      className="mt-1 w-full" style={{ height: 182 }} notMerge />
  );
}
