import { calendarTaskQuery, groupCalendarTasks } from "./calendar-tasks";
import {
  addDays,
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
import { CalendarDays, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { PriorityBadge, TaskStatusBadge } from "@/components/feature/status";
import { Button } from "@/components/ui/button";
import { AppSegmentedControl } from "@/components/ui/button-group";
import { DateNavigation } from "@/components/ui/date-navigation";
import { Card } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { TaskModal } from "@/features/tasks/task-modal";
import { api } from "@/lib/api";
import type { Task } from "@/lib/types";
import { cn, formatLocalDate, toIsoDate } from "@/lib/utils";

type CalendarView = "month" | "week" | "day";

function TaskMiniCard({ task, month = false }: { task: Task; month?: boolean }) {
  return (
    <span className={cn("flex min-w-0 items-center gap-x-1.5 gap-y-1 rounded-lg border border-line/80 bg-surface py-1", month ? "justify-center px-0.5 sm:px-2" : "flex-wrap px-2")}>
      <span className="min-w-0 truncate text-[13px] font-medium text-ink lg:text-sm">
        {task.title}
      </span>
      <PriorityBadge
        priority={task.priority}
        className={cn("h-auto min-h-5 max-w-full shrink-0 px-1.5 text-xs [overflow-wrap:anywhere]", month && "hidden lg:inline-flex")}
      />
    </span>
  );
}

export function CalendarPage() {
  const { t, i18n } = useTranslation(["tasks", "common"]);
  const locale = i18n.resolvedLanguage ?? "zh-CN";
  const [view, setView] = useState<CalendarView>("month");
  const [cursor, setCursor] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const today = new Date();
  const monthStart = startOfMonth(cursor);
  const monthEnd = endOfMonth(cursor);
  const gridDays = eachDayOfInterval({
    start: startOfWeek(monthStart, { weekStartsOn: 1 }),
    end: endOfWeek(monthEnd, { weekStartsOn: 1 })
  });
  const weekDays = eachDayOfInterval({
    start: startOfWeek(selectedDate, { weekStartsOn: 1 }),
    end: endOfWeek(selectedDate, { weekStartsOn: 1 })
  });
  const visibleDays = view === "month" ? gridDays : weekDays;
  const from = toIsoDate(visibleDays[0] ?? selectedDate);
  const to = toIsoDate(visibleDays.at(-1) ?? selectedDate);
  const tasksQuery = useQuery(calendarTaskQuery(from, to));
  const projectsQuery = useQuery({
    queryKey: ["projects", "calendar-options"],
    queryFn: () =>
      api.listProjects({ status: "all", limit: 200, sort: "name", order: "asc" })
  });

  const tasksByDate = useMemo(() => groupCalendarTasks(tasksQuery.data ?? []), [tasksQuery.data]);
  const selectedTasks = tasksByDate.get(toIsoDate(selectedDate)) ?? [];

  const shiftPeriod = (direction: -1 | 1) => {
    if (view === "month") setCursor(direction === 1 ? addMonths(cursor, 1) : subMonths(cursor, 1));
    if (view === "week") setSelectedDate(addDays(selectedDate, direction * 7));
    if (view === "day") setSelectedDate(addDays(selectedDate, direction));
  };

  const chooseDay = (day: Date) => {
    setSelectedDate(day);
    setCursor(day);
    if (view === "month") setView("day");
  };

  const title =
    view === "month"
      ? new Intl.DateTimeFormat(locale, { year: "numeric", month: "long" }).format(cursor)
      : view === "week"
        ? `${formatLocalDate(weekDays[0]!, locale, "short")} – ${formatLocalDate(weekDays[6]!, locale, "short")}`
        : formatLocalDate(selectedDate, locale, "long");

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("tasks:calendarPage.title")}
        actions={
          <Button
            variant="primary"
            icon={<Plus className="h-4 w-4" aria-hidden="true" />}
            onClick={() => setTaskModalOpen(true)}
          >
            {t("tasks:calendarPage.newTask")}
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="text-base font-semibold text-ink">{title}</h2>
            <DateNavigation
              previousLabel={t(`tasks:calendar.previous${view === "month" ? "Month" : view === "week" ? "Week" : "Day"}`)}
              nextLabel={t(`tasks:calendar.next${view === "month" ? "Month" : view === "week" ? "Week" : "Day"}`)}
              resetLabel={t(isSameDay(selectedDate, today) && (view !== "month" || isSameMonth(cursor, today))
                ? "common:actions.today" : "common:actions.backToToday")}
              onPrevious={() => shiftPeriod(-1)}
              onNext={() => shiftPeriod(1)}
              onReset={() => {
                const now = new Date();
                setCursor(now);
                setSelectedDate(now);
              }}
            />
          </div>
          <AppSegmentedControl
            value={view}
            onValueChange={setView}
            options={[
              { value: "month", label: t("tasks:calendarPage.month") },
              { value: "week", label: t("tasks:calendarPage.week") },
              { value: "day", label: t("tasks:calendarPage.day") }
            ]}
          />
        </div>

        {tasksQuery.isLoading ? (
          <div className="p-5">
            <Skeleton className="h-80" />
          </div>
        ) : view === "month" ? (
          <>
            <div className="grid grid-cols-7 border-b border-line bg-sidebar/55">
              {weekDays.map((day) => (
                <div key={toIsoDate(day)} className="px-1 py-2 text-center text-xs font-medium text-secondary sm:px-2 sm:text-sm">
                  {new Intl.DateTimeFormat(locale, { weekday: "short" }).format(day)}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {gridDays.map((day) => {
                const dayTasks = tasksByDate.get(toIsoDate(day)) ?? [];
                return (
                  <button
                    key={toIsoDate(day)}
                    type="button"
                    onClick={() => chooseDay(day)}
                    className={cn(
                      "flex min-h-16 min-w-0 flex-col border-b border-r border-line px-1 py-1.5 text-left transition hover:bg-primary-soft/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:px-2",
                      !dayTasks.length && "justify-center",
                      !isSameMonth(day, cursor) && "bg-sidebar/40 text-muted",
                      isSameDay(day, selectedDate) && "bg-primary-soft/35"
                    )}
                  >
                    <time
                      dateTime={toIsoDate(day)}
                      className={cn(
                        "inline-flex h-7 min-w-7 items-center justify-center self-center rounded-full px-1 text-base font-semibold tabular-nums",
                        isSameDay(day, today) && "bg-primary text-on-primary"
                      )}
                    >
                      {format(day, "d")}
                    </time>
                    {dayTasks.length > 0 && <span className="mt-1 block space-y-1">
                      {dayTasks.slice(0, 2).map((task) => (
                        <TaskMiniCard key={task.id} task={task} month />
                      ))}
                      {dayTasks.length > 2 ? (
                        <span className="block break-words text-xs text-secondary">
                          {t("tasks:calendar.more", { count: dayTasks.length - 2 })}
                        </span>
                      ) : null}
                    </span>}
                  </button>
                );
              })}
            </div>
          </>
        ) : view === "week" ? (
          <div className="grid gap-2 p-3 md:grid-cols-7">
            {weekDays.map((day) => {
              const dayTasks = tasksByDate.get(toIsoDate(day)) ?? [];
              return (
                <button
                  type="button"
                  key={toIsoDate(day)}
                  onClick={() => chooseDay(day)}
                  className={cn(
                    "flex min-h-24 min-w-0 flex-col rounded-xl border border-line bg-sidebar/35 p-2 text-left transition hover:border-primary/25",
                    isSameDay(day, selectedDate) && "border-primary/40 bg-primary-soft/30"
                  )}
                >
                  <span className="text-xs font-medium text-muted">
                    {new Intl.DateTimeFormat(locale, { weekday: "short" }).format(day)}
                  </span>
                  <span className="mt-0.5 text-base font-semibold tabular-nums text-ink">{format(day, "d")}</span>
                  <span className="mt-1.5 block w-full space-y-1.5">
                    {dayTasks.map((task) => (
                      <TaskMiniCard key={task.id} task={task} />
                    ))}
                    {!dayTasks.length ? (
                      <span className="block text-xs text-secondary">{t("tasks:calendarPage.noTasks")}</span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="p-5">
            <h3 className="mb-3 text-sm font-semibold text-ink">{t("tasks:calendarPage.dayTasks")}</h3>
            {selectedTasks.length ? (
              <div className="space-y-2">
                {selectedTasks.map((task) => (
                  <div key={task.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line p-3">
                    <div className="min-w-0 basis-full sm:flex-1">
                      <p className="break-words text-sm font-medium text-ink">{task.title}</p>
                      <p className="mt-1 break-words text-xs text-secondary">
                        {task.project_name ?? t("common:common.noProject")}
                      </p>
                    </div>
                    <TaskStatusBadge status={task.status} />
                    <PriorityBadge priority={task.priority} />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                compact
                icon={<CalendarDays className="h-5 w-5" aria-hidden="true" />}
                title={t("tasks:calendarPage.noTasks")}
              />
            )}
          </div>
        )}
      </Card>

      <TaskModal
        open={taskModalOpen}
        onOpenChange={setTaskModalOpen}
        projects={projectsQuery.data?.items ?? []}
        defaultDueDate={toIsoDate(selectedDate)}
      />
    </div>
  );
}
