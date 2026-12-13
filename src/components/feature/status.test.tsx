import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  PriorityBadge,
  ProjectStatusBadge,
  TaskStatusBadge
} from "@/components/feature/status";

describe("status badges", () => {
  it("renders project status as readable text, not color alone", () => {
    render(<ProjectStatusBadge project={{ status: "on_hold", archive_previous_status: null }} />);
    expect(screen.getByText("已暂停")).toBeTruthy();
  });

  it("renders progress-oriented task states", () => {
    render(<TaskStatusBadge status="in_progress" />);
    expect(screen.getByText("进行中")).toBeTruthy();
  });

  it("renders priority text", () => {
    render(<PriorityBadge priority="high" />);
    expect(screen.getByText("高")).toBeTruthy();
  });
});

