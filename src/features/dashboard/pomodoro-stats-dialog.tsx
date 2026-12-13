import { eachDayOfInterval, isSameDay, parseISO, subDays } from "date-fns";
import { useState } from "react";
import { ChartNoAxesCombined } from "lucide-react";
import { useTranslation } from "react-i18next";
import { FocusDurationChart } from "@/components/charts/planner-analytics-chart";
import { Button } from "@/components/ui/button";
import { AppSegmentedControl } from "@/components/ui/button-group";
import { Dialog } from "@/components/ui/dialog";
import { useLocalDay } from "@/lib/use-local-day";
import { toIsoDate } from "@/lib/utils";
import { usePomodoro } from "./pomodoro";

const historyPageSize = 6;

export function PomodoroStatsDialog({ onClose, returnFocus }: { onClose: () => void; returnFocus: () => void }) {
  const { t, i18n } = useTranslation(["dashboard", "common"]);
  const [range, setRange] = useState<"7" | "30">("7");
  const [page, setPage] = useState(0);
  const history = usePomodoro((state) => state.history);
  const day = parseISO(useLocalDay());
  const start = subDays(day, Number(range) - 1);
  const firstDate = toIsoDate(start);
  const lastDate = toIsoDate(day);
  const days = eachDayOfInterval({ start, end: day });
  const dateLabel = new Intl.DateTimeFormat(i18n.resolvedLanguage, { month: "short", day: "numeric" });
  const axisDateLabel = new Intl.DateTimeFormat(i18n.resolvedLanguage, { month: "numeric", day: "numeric" });
  const timeLabel = new Intl.DateTimeFormat(i18n.resolvedLanguage, { hour: "2-digit", minute: "2-digit" });
  const minutesByDay = new Map<string, number>();
  const records = history.filter((record) => {
    const key = toIsoDate(new Date(record.endedAt));
    if (key < firstDate || key > lastDate) return false;
    minutesByDay.set(key, (minutesByDay.get(key) ?? 0) + record.minutes);
    return true;
  });
  const total = records.reduce((sum, record) => sum + record.minutes, 0);
  const points = days.map((date) => ({
    date: dateLabel.format(date),
    axisLabel: axisDateLabel.format(date),
    minutes: minutesByDay.get(toIsoDate(date)) ?? 0
  }));
  const end = Math.max(0, Math.ceil(records.length / historyPageSize) - 1);
  const currentPage = Math.min(page, end);
  return (
    <Dialog open title={t("timer.stats.title")}
      onOpenChange={(open) => !open && onClose()}
      onCloseAutoFocus={(event) => { event.preventDefault(); returnFocus(); }}
      headerClassName="items-center px-4 py-2"
      bodyClassName="space-y-3 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="text-sm tabular-nums text-secondary">{dateLabel.formatRange(start, day)}</p>
        <AppSegmentedControl value={range} options={[
          { value: "7", label: t("timer.stats.last7") },
          { value: "30", label: t("timer.stats.last30") }
        ]} onValueChange={(value) => { setRange(value); setPage(0); }} />
      </div>
      <dl className="grid grid-cols-2 divide-x divide-line rounded-xl border border-line bg-sidebar/45">
        <div className="min-w-0 px-3 py-2.5">
          <dt className="text-sm text-secondary">{t("timer.stats.totalTime")}</dt>
          <dd className="mt-1 flex items-baseline gap-1.5 text-2xl font-semibold tabular-nums text-primary">
            {total.toLocaleString(i18n.resolvedLanguage)}
            <span className="text-sm font-medium text-secondary">{t("timer.minuteUnit")}</span>
          </dd>
        </div>
        <div className="min-w-0 px-3 py-2.5">
          <dt className="text-sm text-secondary">{t("timer.stats.rounds")}</dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums text-ink">{records.length}</dd>
        </div>
      </dl>
      <section aria-label={t("timer.stats.chart")} className="rounded-xl border border-line px-3 py-3">
        <h3 className="text-sm font-semibold text-ink">{t("timer.stats.chartTitle")}</h3>
        {records.length ? (
          <FocusDurationChart points={points} seriesLabel={t("timer.stats.chart")} minuteUnit={t("timer.minuteUnit")} />
        ) : (
          <div className="flex min-h-24 flex-col items-center justify-center gap-2 text-center text-sm text-secondary">
            <ChartNoAxesCombined className="size-6 text-muted" aria-hidden="true" />
            <p>{t("timer.stats.empty")}</p>
          </div>
        )}
      </section>
      {records.length > 0 && (
        <section>
          <h3 className="mb-1 text-sm font-semibold">{t("timer.stats.sessions")}</h3>
          <ul className="divide-y divide-line">
            {records.slice(currentPage * historyPageSize, (currentPage + 1) * historyPageSize).map((record) => {
              const ended = new Date(record.endedAt);
              const started = record.startedAt === null ? null : new Date(record.startedAt);
              const finished = `${dateLabel.format(ended)} ${timeLabel.format(ended)}`;
              const timing = started
                ? `${dateLabel.format(started)} ${timeLabel.format(started)} – ${isSameDay(started, ended) ? timeLabel.format(ended) : finished}`
                : finished;
              return (
                <li key={record.endedAt} className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium">{record.title || t("timer.stats.untitled")}</p>
                    <p className="mt-0.5 text-[13px] text-secondary">{timing}</p>
                  </div>
                  <span className="shrink-0 text-sm tabular-nums text-secondary">{record.minutes} {t("timer.minuteUnit")}</span>
                </li>
              );
            })}
          </ul>
          {end > 0 && (
            <div className="mt-2 flex justify-end gap-2">
              <Button size="sm" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>{t("common:actions.previous")}</Button>
              <Button size="sm" disabled={currentPage === end} onClick={() => setPage(currentPage + 1)}>{t("common:actions.next")}</Button>
            </div>
          )}
        </section>
      )}
    </Dialog>
  );
}
