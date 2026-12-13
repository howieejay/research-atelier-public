import { beforeEach, describe, expect, it } from "vitest";
import {
  LEGACY_UI_STORAGE_KEY,
  readStoredThemeMode,
  resolveTheme,
  THEME_STORAGE_KEY
} from "@/theme/theme";

describe("theme preferences", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("reads the current theme key first", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    expect(readStoredThemeMode()).toBe("dark");
  });

  it("migrates the previous Zustand theme preference", () => {
    window.localStorage.setItem(
      LEGACY_UI_STORAGE_KEY,
      JSON.stringify({ state: { theme: "system" }, version: 0 })
    );
    expect(readStoredThemeMode()).toBe("system");
  });

  it("resolves system mode from the operating system preference", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
});
