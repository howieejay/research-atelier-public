import { describe, expect, it } from "vitest";
import { cn, formatBytes, formatLocalDate, toIsoDate } from "@/lib/utils";

describe("shared formatting helpers", () => {
  it("merges conflicting Tailwind classes predictably", () => {
    expect(cn("px-2", "px-4", "text-ink")).toBe("px-4 text-ink");
  });

  it("formats byte sizes without inventing precision", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(2 * 1024 * 1024)).toBe("2.0 MB");
  });

  it("uses stable ISO dates for calendar keys", () => {
    expect(toIsoDate(new Date(2026, 10, 10, 0, 30))).toBe("2026-11-10");
    expect(toIsoDate(new Date(2026, 10, 10, 23, 30))).toBe("2026-11-10");
  });

  it("formats dates with the selected locale", () => {
    expect(formatLocalDate(new Date(2026, 10, 10), "zh-CN")).toContain("2026");
    expect(formatLocalDate(new Date(2026, 10, 10), "en-US")).toContain("November");
  });
});

