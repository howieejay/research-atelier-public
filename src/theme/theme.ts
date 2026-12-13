export const THEME_STORAGE_KEY = "research-atelier-theme";
export const LEGACY_UI_STORAGE_KEY = "research-atelier-ui";

export type ThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark" || value === "system";
}

export function readStoredThemeMode(): ThemeMode | null {
  try {
    const direct = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemeMode(direct)) return direct;

    const legacy = window.localStorage.getItem(LEGACY_UI_STORAGE_KEY);
    if (!legacy) return null;
    const parsed = JSON.parse(legacy) as { state?: { theme?: unknown } };
    return isThemeMode(parsed.state?.theme) ? parsed.state.theme : null;
  } catch {
    return null;
  }
}

export function resolveTheme(
  mode: ThemeMode,
  systemPrefersDark: boolean
): ResolvedTheme {
  if (mode === "system") return systemPrefersDark ? "dark" : "light";
  return mode;
}
