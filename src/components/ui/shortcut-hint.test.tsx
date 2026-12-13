import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ShortcutHint } from "@/components/ui/shortcut-hint";

describe("ShortcutHint", () => {
  it("renders the Windows shortcut as readable text", () => {
    render(<ShortcutHint keys={["Ctrl", "K"]} ariaLabel="Ctrl + K" />);

    expect(screen.getByLabelText("Ctrl + K")).toBeTruthy();
    expect(screen.getByText("Ctrl")).toBeTruthy();
    expect(screen.getByText("K")).toBeTruthy();
    expect(screen.queryByText("⌘")).toBeNull();
  });
});
