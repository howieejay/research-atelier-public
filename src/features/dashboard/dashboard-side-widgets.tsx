import {
  ArrowRight,
  Bot,
  CircleDot
} from "lucide-react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths
} from "date-fns";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { TaskStatusBadge } from "@/components/feature/status";
import { Button } from "@/components/ui/button";
import { DateNavigation } from "@/components/ui/date-navigation";
import { Card } from "@/components/ui/card";
import { calendarTaskQuery, groupCalendarTasks } from "@/features/calendar/calendar-tasks";
import { useQuery } from "@tanstack/react-query";
import { cn, formatLocalDate, toIsoDate } from "@/lib/utils";

export function ResearchCalendar() {
  const { t, i18n } = useTranslation(["dashboard", "common"]);
  const locale = i18n.resolvedLanguage ?? "zh-CN";
  const navigate = useNavigate();
  const [month, setMonth] = useState(new Date());
  const [selected, setSelected] = useState(new Date());
  const today = new Date();
  const gridStart = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
  const gridEnd = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });
  const query = useQuery(calendarTaskQuery(toIsoDate(gridStart), toIsoDate(gridEnd)));
  const tasksByDate = useMemo(() => groupCalendarTasks(query.data ?? []), [query.data]);

  const weekdayLabels = eachDayOfInterval({
    start: new Date(2024, 0, 1),
    end: new Date(2024, 0, 7)
  }).map((day) =>
    new Intl.DateTimeFormat(locale, { weekday: "narrow" }).format(day)
  );
  const selectedTasks = tasksByDate.get(toIsoDate(selected)) ?? [];

  return (
    <Card className="flex h-full min-h-0 flex-col p-4" data-dashboard-calendar>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2">
        <h2 className="text-base font-semibold text-ink">{t("dashboard:calendar.title")}</h2>
        <Button
          variant="ghost"
          className="h-8 gap-1 px-2 text-primary hover:text-primary"
          onClick={() => navigate("/calendar")}
        >
          {t("dashboard:calendar.viewAll")}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <p className="text-sm font-semibold text-ink">
          {new Intl.DateTimeFormat(locale, {
            year: "numeric",
            month: "long"
          }).format(month)}
        </p>
        <DateNavigation
          previousLabel={t("dashboard:calendar.previousMonth")}
          nextLabel={t("dashboard:calendar.nextMonth")}
          resetLabel={t(isSameMonth(month, today) && isSameDay(selected, today) ? "common:actions.today" : "common:actions.backToToday")}
          onPrevious={() => setMonth(subMonths(month, 1))}
          onNext={() => setMonth(addMonths(month, 1))}
          onReset={() => {
            const now = new Date();
            setMonth(now);
            setSelected(now);
          }}
        />
      </div>

      <div className="mt-3 grid grid-cols-7 gap-x-1 gap-y-1">
        {weekdayLabels.map((label, index) => (
          <span
            key={`${label}-${index}`}
            className="flex h-5 items-center justify-center text-xs font-medium text-muted"
            data-calendar-weekday
          >
            {label}
          </span>
        ))}
        {days.map((day) => {
          const dateKey = toIsoDate(day);
          const hasTasks = tasksByDate.has(dateKey);
          const isSelected = isSameDay(day, selected);
          const isToday = isSameDay(day, today);
          return (
            <button
              key={dateKey}
              type="button"
              onClick={() => setSelected(day)}
              className={cn(
                "relative mx-auto grid h-8 w-full max-w-8 place-items-center rounded-md text-sm tabular-nums text-secondary transition hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                !isSameMonth(day, month) && "opacity-30",
                isToday && !isSelected && "font-semibold text-primary ring-1 ring-inset ring-primary/30",
                isSelected && "bg-primary font-semibold text-on-primary hover:bg-primary"
              )}
              aria-label={new Intl.DateTimeFormat(locale, {
                dateStyle: "long"
              }).format(day)}
              aria-pressed={isSelected}
              aria-current={isToday ? "date" : undefined}
              data-calendar-day
            >
              <span className="leading-none">{format(day, "d")}</span>
              {hasTasks ? (
                <span
                  className={cn(
                    "absolute bottom-0.5 h-1 w-1 rounded-full",
                    isSelected ? "bg-on-primary" : "bg-mint"
                  )}
                  aria-hidden="true"
                />
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="mt-2">
        <p className="text-[13px] font-medium text-secondary">
          {t("dashboard:calendar.selectedDay", {
            date: formatLocalDate(toIsoDate(selected), locale, "short")
          })}
        </p>
        {selectedTasks.length ? (
          <div className="mt-1.5 max-h-24 space-y-1.5 overflow-y-auto pr-0.5">
            {selectedTasks.map((task) => (
              <div
                key={task.id}
                className="flex items-center gap-2 rounded-md bg-primary-soft/55 px-2 py-1.5"
              >
                <CircleDot className="h-2.5 w-2.5 shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{task.title}</span>
                <TaskStatusBadge status={task.status} />
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-1.5 rounded-md bg-sidebar/55 px-3 py-2 text-[13px] text-secondary">
            {t(query.isError ? "common:errors.requestFailed" : query.isLoading ? "common:states.loading" : "dashboard:calendar.noTasks")}
          </div>
        )}
      </div>
    </Card>
  );
}

export function AiAssistantCard() {
  const { t } = useTranslation("dashboard");
  const navigate = useNavigate();

  return (
    <Card className="space-y-4 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary-soft text-primary">
            <Bot className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <h2 className="text-[13px] font-semibold text-ink">{t("ai.title")}</h2>
        </div>
        <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-secondary">
          {t("ai.status")}
        </span>
      </div>

      <Button
        size="sm"
        variant="secondary"
        onClick={() => navigate("/settings/ai-models")}
      >
        {t("ai.start")}
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
    </Card>
  );
}
