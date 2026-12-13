import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PropsWithChildren
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { SettingsRecord } from "@/lib/types";
import {
  isThemeMode,
  readStoredThemeMode,
  resolveTheme,
  THEME_STORAGE_KEY,
  type ResolvedTheme,
  type ThemeMode
} from "@/theme/theme";
import { ThemeContext } from "@/theme/theme-context";

function systemPrefersDark() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function applyTheme(mode: ThemeMode, resolved: ResolvedTheme) {
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.themeMode = mode;
  root.style.colorScheme = resolved;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", resolved === "dark" ? "#101411" : "#EDF0EE");
}

export function ThemeProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const initialPreference = useRef<ThemeMode | null>(readStoredThemeMode());
  const [mode, setModeState] = useState<ThemeMode>(initialPreference.current ?? "light");
  const [prefersDark, setPrefersDark] = useState(systemPrefersDark);
  const transitionTimer = useRef<number | null>(null);
  const resolvedTheme = resolveTheme(mode, prefersDark);
  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: api.getSettings
  });

  useLayoutEffect(() => {
    applyTheme(mode, resolvedTheme);
  }, [mode, resolvedTheme]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = (event: MediaQueryListEvent) => {
      setPrefersDark(event.matches);
      applyTheme(mode, resolveTheme(mode, event.matches));
    };
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, [mode]);

  useEffect(() => {
    if (initialPreference.current) {
      window.localStorage.setItem(THEME_STORAGE_KEY, initialPreference.current);
    }
  }, []);

  useEffect(() => {
    if (!settingsQuery.data) return;
    if (initialPreference.current) {
      if (settingsQuery.data["appearance.theme"] !== initialPreference.current) {
        void api
          .updateSetting("appearance.theme", initialPreference.current)
          .catch(() => undefined);
      }
      return;
    }

    const backendTheme = settingsQuery.data["appearance.theme"];
    if (isThemeMode(backendTheme)) {
      applyTheme(backendTheme, resolveTheme(backendTheme, prefersDark));
      setModeState(backendTheme);
      window.localStorage.setItem(THEME_STORAGE_KEY, backendTheme);
    }
  }, [prefersDark, settingsQuery.data]);

  const setMode = useCallback(
    async (nextMode: ThemeMode) => {
      const root = document.documentElement;
      root.classList.add("theme-transition");
      if (transitionTimer.current !== null) {
        window.clearTimeout(transitionTimer.current);
      }
      transitionTimer.current = window.setTimeout(() => {
        root.classList.remove("theme-transition");
      }, 220);

      applyTheme(nextMode, resolveTheme(nextMode, prefersDark));
      setModeState(nextMode);
      window.localStorage.setItem(THEME_STORAGE_KEY, nextMode);
      queryClient.setQueryData<SettingsRecord>(["settings"], (current) =>
        current ? { ...current, "appearance.theme": nextMode } : current
      );
      try {
        await api.updateSetting("appearance.theme", nextMode);
      } catch {
        // The local preference remains authoritative while the backend is offline.
      }
    },
    [prefersDark, queryClient]
  );

  const toggleTheme = useCallback(async () => {
    await setMode(resolvedTheme === "dark" ? "light" : "dark");
  }, [resolvedTheme, setMode]);

  useEffect(
    () => () => {
      if (transitionTimer.current !== null) {
        window.clearTimeout(transitionTimer.current);
      }
    },
    []
  );

  return (
    <ThemeContext.Provider value={{ mode, resolvedTheme, setMode, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
