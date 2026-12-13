import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { BarChart3, Coffee, Footprints, ListTodo, Pause, Pencil, Play, RotateCcw, Settings2, SkipForward, Timer } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { AppCombobox } from "@/components/ui/combobox";
import { api } from "@/lib/api";
import type { Task } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AppSegmentedControl } from "@/components/ui/button-group";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Tooltip } from "@/components/ui/tooltip";
import { AppSwitch } from "@/components/ui/switch";
import { useLocalDay } from "@/lib/use-local-day";
import { defaultPomodoroSettings, playPomodoroSound, unlockPomodoroSound, usePomodoro, type PomodoroMode } from "./pomodoro";

const PomodoroStatsDialog = lazy(() => import("./pomodoro-stats-dialog").then((module) => ({ default: module.PomodoroStatsDialog })));

function PomodoroSettingsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation(["dashboard", "common"]);
  const settings = usePomodoro((state) => state.settings);
  const configure = usePomodoro((state) => state.configure);
  const [draft, setDraft] = useState(settings);
  const [notificationError, setNotificationError] = useState(false);
  const inputs = ["focus", "break", "longBreak", "interval"] as const;
  return (
    <Dialog open title={t("timer.settings")} size="sm" onOpenChange={(open) => !open && onClose()}
      headerClassName="items-center px-4 py-2"
      bodyClassName="px-4 py-3"
      footerClassName="gap-1.5 px-3 py-2 sm:px-4"
      footer={<>
        <Button type="button" variant="ghost" size="sm" className="mr-auto px-2 text-[13px]" onClick={() => {
          setDraft(defaultPomodoroSettings);
          setNotificationError(false);
        }}>{t("timer.defaults")}</Button>
        <Button type="button" variant="ghost" size="sm" className="px-2 text-[13px]" onClick={onClose}>{t("common:actions.cancel")}</Button>
        <Button variant="primary" size="sm" className="text-[13px]" type="submit" form="pomodoro-settings">{t("common:actions.save")}</Button>
      </>}>
      <form id="pomodoro-settings" className="space-y-2.5" onSubmit={(event) => {
        event.preventDefault();
        configure(draft);
        onClose();
      }}>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2">
          {inputs.map((key) => (
            <Field key={key} className="space-y-1" htmlFor={`timer-${key}`} label={key === "interval" ? t("timer.interval") : t("timer.minutes", { mode: t(`timer.${key}`) })}>
              <Input id={`timer-${key}`} type="number" min={1} max={key === "interval" ? 12 : 120} step={1} required
                value={Number.isNaN(draft[key]) ? "" : draft[key]}
                onChange={(event) => setDraft({ ...draft, [key]: event.target.valueAsNumber })} />
            </Field>
          ))}
        </div>
        <div className="space-y-1 border-t border-line pt-2">
          <AppSwitch className="min-h-7" label={t("timer.autoStart")} checked={draft.autoStart}
            onCheckedChange={(autoStart) => setDraft((current) => ({ ...current, autoStart }))} />
          <AppSwitch className="min-h-7" label={t("timer.sound")} checked={draft.sound} onCheckedChange={async (sound) => {
            setDraft((current) => ({ ...current, sound }));
            if (sound) {
              await unlockPomodoroSound();
              playPomodoroSound();
            }
          }} />
          <AppSwitch className="min-h-7" label={t("timer.notifications")} checked={draft.notifications} onCheckedChange={async (enabled) => {
            let notifications = false;
            try {
              notifications = enabled && typeof Notification !== "undefined" &&
                (Notification.permission === "granted" || await Notification.requestPermission() === "granted");
            } catch { /* An in-app reminder remains available. */ }
            setNotificationError(enabled && !notifications);
            setDraft((current) => ({ ...current, notifications }));
          }} />
          {notificationError && <p role="status" className="text-sm text-secondary">{t("timer.notificationUnavailable")}</p>}
        </div>
      </form>
    </Dialog>
  );
}

function FocusSubjectField() {
  const { t } = useTranslation("dashboard");
  const { subject, setSubject, session } = usePomodoro();
  const ready = session.phase === "ready";
  const [subjectEditing, setSubjectEditing] = useState(false);
  const editing = ready || subjectEditing || !subject?.title.trim();
  const custom = subject?.kind === "event";
  const tasks = useQuery({
    queryKey: ["tasks", "pomodoro-options"],
    enabled: editing && !custom,
    queryFn: async ({ signal }) => {
      const rows: Task[] = [];
      while (true) {
        const page = await api.listTasks({ scope: "active", status: "pending", offset: rows.length, limit: 500 }, signal);
        rows.push(...page.items);
        if (rows.length >= page.total || !page.items.length) return rows;
      }
    }
  });
  if (!editing) {
    return (
      <div className="flex min-h-10 items-center gap-2 rounded-lg bg-primary-soft/45 px-3 py-2 text-sm leading-5">
        <ListTodo className="size-4 shrink-0 text-primary" aria-hidden="true" />
        <span className="shrink-0 text-secondary">{t("timer.focusing")}</span>
        <span className="min-w-0 flex-1 break-words font-medium text-ink">{subject?.title.trim()}</span>
        <Button variant="ghost" size="sm" className="px-1.5" onClick={() => setSubjectEditing(true)}>{t("timer.changeSubject")}</Button>
      </div>
    );
  }
  const selectedId = subject?.kind === "task" ? subject.id : "";
  const options = (tasks.data ?? []).map((task) => ({
    value: task.id, label: task.title, description: [task.project_name, task.due_date].filter(Boolean).join(" · ")
  }));
  if (subject?.kind === "task" && !options.some((option) => option.value === selectedId)) {
    options.unshift({ value: subject.id, label: subject.title, description: "" });
  }
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-[9rem] flex-1">
          {custom ? (
            <Input value={subject.title} onChange={(event) => setSubject({ kind: "event", title: event.target.value })}
              maxLength={160} aria-label={t("timer.focusEvent")} placeholder={t("timer.focusEvent")} />
          ) : (
            <AppCombobox value={selectedId} placeholderValue="" aria-label={t("timer.pickTask")} placeholder={t("timer.pickTask")}
              options={[{ value: "", label: t("timer.clearSubject") }, ...options]}
              onValueChange={(id) => {
                const option = options.find((item) => item.value === id);
                setSubject(option ? { kind: "task", id, title: option.label } : null);
                setSubjectEditing(false);
              }} />
          )}
        </div>
        <Button variant="ghost" icon={custom ? <ListTodo className="size-4" /> : <Pencil className="size-4" />}
          onClick={() => {
            setSubjectEditing(true);
            setSubject(custom ? null : { kind: "event", title: "" });
          }}>
          {t(custom ? "timer.pickTask" : "timer.customFocus")}
        </Button>
        {!ready && custom && subject.title.trim() && (
          <Button variant="secondary" size="sm" onClick={() => setSubjectEditing(false)}>{t("timer.confirmSubject")}</Button>
        )}
      </div>
      {!custom && tasks.isError && <p className="mt-2 text-sm text-danger" role="status">{t("timer.taskLoadFailed")}</p>}
    </div>
  );
}

export function PomodoroCard() {
  const { t } = useTranslation("dashboard");
  const { session, settings, days, select, setSessionMinutes, toggle, reset, advance } = usePomodoro();
  const day = useLocalDay();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const statsTrigger = useRef<HTMLButtonElement>(null);
  const [now, setNow] = useState(Date.now);
  const running = session.phase === "running";
  const remaining = session.end === null ? session.remaining : Math.min(session.total, Math.max(0, Math.ceil((session.end - now) / 1000)));
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [running, session.end]);
  const modes: PomodoroMode[] = ["focus", "break", "longBreak"];

  return (
    <Card data-pomodoro className="flex min-w-0 flex-col gap-3 p-4">
      <div className="flex min-w-0 items-center gap-x-1.5 sm:gap-x-2">
        <h2 className="flex shrink-0 items-center gap-1.5 text-sm font-semibold sm:text-base"><Timer className="size-4 text-primary sm:size-5" aria-hidden="true" />{t("timer.title")}</h2>
        <Tooltip label={t("timer.stats.title")}>
          <Button ref={statsTrigger} variant="ghost" className="size-8 gap-1.5 p-0 sm:h-9 sm:w-auto sm:px-2"
            aria-haspopup="dialog" aria-label={t("timer.stats.title")} onClick={() => setStatsOpen(true)}>
            <BarChart3 className="size-[18px]" aria-hidden="true" />
            <span className="hidden sm:inline">{t("timer.stats.shortLabel")}</span>
          </Button>
        </Tooltip>
        <span className="ml-auto min-w-0 text-right text-xs leading-tight text-secondary sm:text-[13px]">{t("timer.todayCount", { count: days[day] ?? 0 })}</span>
        <Tooltip label={t("timer.settings")}>
          <Button variant="icon" className="size-8 sm:size-9" aria-haspopup="dialog" aria-label={t("timer.settings")} onClick={() => setSettingsOpen(true)}>
            <Settings2 className="size-[18px]" aria-hidden="true" />
          </Button>
        </Tooltip>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <AppSegmentedControl className="w-fit max-w-full [&_button]:px-2 [&_button:hover]:bg-surface-hover [&_button:hover]:text-ink sm:[&_button]:px-3" value={session.mode} onValueChange={select}
          options={modes.map((mode) => ({ value: mode, label: t(`timer.${mode}`) }))} />
        {session.phase === "ready" && (
          <label className="flex items-center gap-1.5 text-sm text-secondary">
            <Input key={`${session.mode}-${session.total}`} type="number" min={1} max={120} step={1}
              containerClassName="w-[4.25rem]" className="px-2 text-sm tabular-nums"
              aria-label={t("timer.sessionMinutes")} defaultValue={session.total / 60}
              onBlur={(event) => {
                const minutes = event.target.valueAsNumber;
                if (event.target.validity.valid && Number.isInteger(minutes)) {
                  if (minutes !== session.total / 60) setSessionMinutes(minutes);
                } else event.target.value = String(session.total / 60);
              }}
              onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
            {t("timer.minuteUnit")}
          </label>
        )}
      </div>
      {session.mode === "focus" ? <FocusSubjectField /> : (
        <div className="flex min-h-10 items-center gap-2 rounded-lg bg-primary-soft/45 px-3 py-2 text-sm leading-5 text-secondary">
          {session.mode === "break" ? <Coffee className="size-4 shrink-0 text-primary" aria-hidden="true" /> : <Footprints className="size-4 shrink-0 text-primary" aria-hidden="true" />}
          <p>{t(session.mode === "break" ? "timer.shortBreakPrompt" : "timer.longBreakPrompt")}</p>
        </div>
      )}
      <div className="space-y-3 rounded-xl border border-line bg-sidebar/60 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
          <span role="timer" className="text-5xl font-semibold tracking-tight text-primary tabular-nums">
            {String(Math.floor(remaining / 60)).padStart(2, "0")}:{String(remaining % 60).padStart(2, "0")}
          </span>
          <div className="flex items-center gap-1.5">
            <Button variant="primary" onClick={() => {
              if (!running && settings.sound) void unlockPomodoroSound();
              const now = Date.now();
              setNow(now);
              toggle(now);
            }} icon={running ? <Pause className="size-4" /> : <Play className="size-4" />}>
              {t(running ? "timer.pause" : session.phase === "paused" ? "timer.resume" : "timer.start")}
            </Button>
            <Tooltip label={t("timer.reset")}>
              <Button variant="icon" className="size-9" aria-label={t("timer.reset")} onClick={reset}>
                <RotateCcw className="size-[18px]" aria-hidden="true" />
              </Button>
            </Tooltip>
            <Tooltip label={t("timer.skip")}>
              <Button variant="icon" className="size-9" aria-label={t("timer.skip")} onClick={() => advance(Date.now(), false)}>
                <SkipForward className="size-[18px]" aria-hidden="true" />
              </Button>
            </Tooltip>
          </div>
        </div>
        <progress aria-label={t("timer.progress")} className="block h-1.5 w-full overflow-hidden rounded-full bg-line [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-primary" max={session.total} value={session.total - remaining} />
      </div>
      {settingsOpen && <PomodoroSettingsDialog onClose={() => setSettingsOpen(false)} />}
      {statsOpen && (
        <Suspense fallback={null}>
          <PomodoroStatsDialog onClose={() => setStatsOpen(false)} returnFocus={() => statsTrigger.current?.focus()} />
        </Suspense>
      )}
    </Card>
  );
}
