import { create } from "zustand";
import { persist } from "zustand/middleware";
import { toIsoDate } from "@/lib/utils";

export type PomodoroMode = "focus" | "break" | "longBreak";
export interface PomodoroSettings {
  focus: number;
  break: number;
  longBreak: number;
  interval: number;
  autoStart: boolean;
  sound: boolean;
  notifications: boolean;
}
export const defaultPomodoroSettings: PomodoroSettings = {
  focus: 25, break: 5, longBreak: 15, interval: 4,
  autoStart: false, sound: true, notifications: false
};
export type FocusSubject = { kind: "task"; id: string; title: string } | { kind: "event"; title: string };

export interface FocusRecord {
  startedAt: number | null;
  endedAt: number;
  minutes: number;
  title: string;
}

interface Session {
  mode: PomodoroMode;
  phase: "ready" | "running" | "paused";
  remaining: number;
  total: number;
  end: number | null;
  startedAt?: number;
  custom?: boolean;
}

function sessionFor(mode: PomodoroMode, settings: PomodoroSettings, startAt?: number): Session {
  const seconds = settings[mode] * 60;
  return {
    mode,
    phase: startAt === undefined ? "ready" : "running",
    remaining: seconds,
    total: seconds,
    startedAt: startAt,
    end: startAt === undefined ? null : startAt + seconds * 1000
  };
}

interface PomodoroState {
  session: Session;
  settings: PomodoroSettings;
  cycle: number;
  days: Record<string, number>;
  subject: FocusSubject | null;
  history: FocusRecord[];
  setSubject: (subject: FocusSubject | null) => void;
  setSessionMinutes: (minutes: number) => void;
  select: (mode: PomodoroMode) => void;
  toggle: (now: number) => void;
  reset: () => void;
  advance: (now: number, completed: boolean) => PomodoroMode | undefined;
  configure: (settings: PomodoroSettings) => void;
}

export const usePomodoro = create<PomodoroState>()(persist((set, get) => ({
  session: sessionFor("focus", defaultPomodoroSettings),
  settings: defaultPomodoroSettings,
  cycle: 0,
  days: {},
  subject: null,
  history: [],
  setSubject: (subject) => set(({ session }) => session.mode === "focus" ? { subject } : {}),
  setSessionMinutes: (minutes) => {
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) return;
    set(({ session }) => {
      if (session.phase !== "ready") return {};
      const seconds = minutes * 60;
      return { session: { ...session, total: seconds, remaining: seconds, custom: true } };
    });
  },
  select: (mode) => set(({ session, settings }) => session.mode === mode ? {} : { session: sessionFor(mode, settings) }),
  toggle: (now) => set(({ session }) => {
    if (session.end === null) {
      return { session: {
        ...session,
        phase: "running",
        startedAt: session.startedAt ?? (session.phase === "ready" ? now : undefined),
        end: now + session.remaining * 1000
      } };
    }
    if (now >= session.end) return {};
    return { session: { ...session, phase: "paused", end: null, remaining: Math.ceil((session.end - now) / 1000) } };
  }),
  reset: () => set(({ session }) => ({
    session: { ...session, phase: "ready", end: null, startedAt: undefined, remaining: session.total }
  })),
  advance: (now, completed) => {
    const { session, settings, cycle, days, history, subject } = get();
    if (completed && (session.end === null || session.end > now)) return;
    const focusCompleted = completed && session.mode === "focus";
    const endedAt = session.end ?? now;
    const day = toIsoDate(new Date(endedAt));
    const count = cycle + Number(focusCompleted);
    const next = session.mode === "focus" ? (count >= settings.interval ? "longBreak" : "break") : "focus";
    const nextDays = focusCompleted
      ? Object.fromEntries(Object.entries({ ...days, [day]: (days[day] ?? 0) + 1 })
          .sort(([a], [b]) => a.localeCompare(b)).slice(-90))
      : days;
    const nextHistory = focusCompleted
      ? [{
          startedAt: session.startedAt ?? null,
          endedAt,
          minutes: session.total / 60,
          title: subject?.title.trim() ?? ""
        }, ...history.filter((record) => toIsoDate(new Date(record.endedAt)) in nextDays)]
      : history;
    set({
      cycle: session.mode === "longBreak" ? 0 : count,
      days: nextDays,
      history: nextHistory,
      session: sessionFor(next, settings, completed && settings.autoStart ? now : undefined)
    });
    return session.mode;
  },
  configure: (settings) => set(({ session }) => ({
    settings, session: session.phase === "ready" && !session.custom ? sessionFor(session.mode, settings) : session
  }))
}), {
  name: "research-atelier.pomodoro",
  partialize: ({ session, settings, cycle, days, subject, history }) => ({ session, settings, cycle, days, subject, history })
}));

let audio: AudioContext | undefined;
export async function unlockPomodoroSound() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") await audio.resume();
  } catch { /* Audio availability is controlled by the browser. */ }
}

export function playPomodoroSound() {
  if (audio?.state !== "running") return;
  const now = audio.currentTime;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.frequency.setValueAtTime(659, now);
  oscillator.frequency.setValueAtTime(880, now + 0.17);
  gain.gain.setValueAtTime(0.09, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.45);
}
