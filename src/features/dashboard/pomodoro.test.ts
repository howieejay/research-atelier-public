import { beforeEach, describe, expect, it } from "vitest";
import { toIsoDate } from "@/lib/utils";
import { usePomodoro } from "./pomodoro";

describe("focus history", () => {
  beforeEach(() => {
    usePomodoro.setState(usePomodoro.getInitialState(), true);
  });

  it("records the selected subject and credits scheduled focus minutes excluding pauses", () => {
    const start = new Date(2026, 11, 13, 10).getTime();
    const { setSessionMinutes, toggle, setSubject, advance } = usePomodoro.getState();
    setSessionMinutes(1);
    toggle(start);
    setSubject({ kind: "task", title: "Read paper", id: "paper" });
    toggle(start + 10_000);
    toggle(start + 70_000);
    expect(advance(start + 110_000, true)).toBeUndefined();
    expect(advance(start + 200_000, true)).toBe("focus");
    expect(usePomodoro.getState().history).toEqual([{
      title: "Read paper", startedAt: start, endedAt: start + 120_000, minutes: 1
    }]);
    expect(usePomodoro.getState().days[toIsoDate(new Date(start))]).toBe(1);
  });

  it("does not count a reset, a skipped round, or a completed break", () => {
    const start = new Date(2026, 11, 13, 10).getTime();
    const { setSessionMinutes, toggle, reset, advance } = usePomodoro.getState();
    setSessionMinutes(1);
    toggle(start);
    reset();
    expect(advance(start + 120_000, true)).toBeUndefined();
    toggle(start + 120_000);
    advance(start + 125_000, false);
    toggle(start + 125_000);
    expect(advance(start + 500_000, true)).toBe("break");
    expect(usePomodoro.getState().history).toEqual([]);
    expect(usePomodoro.getState().days).toEqual({});
  });
});
