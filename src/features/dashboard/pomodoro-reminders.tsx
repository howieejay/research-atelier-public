import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { AppToast as toast } from "@/components/ui/toast";
import { playPomodoroSound, usePomodoro } from "./pomodoro";

export function PomodoroReminders() {
  const { t } = useTranslation("dashboard");
  const end = usePomodoro((state) => state.session.end);
  useEffect(() => {
    if (end === null) return;
    const finish = () => {
      const { settings, advance, subject } = usePomodoro.getState();
      const mode = advance(Date.now(), true);
      if (!mode) return;
      const title = mode === "focus" ? subject?.title.trim() : "";
      const message = title
        ? t("timer.focusFinished", { title })
        : t("timer.finished", { mode: t(`timer.${mode}`) });
      toast.success(message);
      if (settings.sound) playPomodoroSound();
      if (settings.notifications && typeof Notification !== "undefined" && Notification.permission === "granted") {
        try { new Notification(t("timer.title"), { body: message, tag: "research-atelier-pomodoro" }); } catch { /* In-app feedback is already shown. */ }
      }
    };
    const timeout = window.setTimeout(finish, Math.max(0, end - Date.now()));
    window.addEventListener("focus", finish);
    document.addEventListener("visibilitychange", finish);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("focus", finish);
      document.removeEventListener("visibilitychange", finish);
    };
  }, [end, t]);
  useEffect(() => {
    const synchronize = (event: StorageEvent) => {
      if (event.key === usePomodoro.persist.getOptions().name) void usePomodoro.persist.rehydrate();
    };
    window.addEventListener("storage", synchronize);
    return () => window.removeEventListener("storage", synchronize);
  }, []);
  return null;
}
