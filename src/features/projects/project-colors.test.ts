import { describe, expect, it } from "vitest";
import { DEFAULT_PROJECT_COLOR, hexToHsl, hexToRgb, hslToHex, normalizeHex, projectDotColor, rgbToHex } from "./project-colors";

describe("project color formats", () => {
  it("normalizes six-digit hex input", () => {
    expect(normalizeHex(" a8cbaf ")).toBe("#A8CBAF");
    expect(normalizeHex("#FA3")).toBeNull();
    expect(normalizeHex("rgb(3, 8, 2)")).toBeNull();
  });

  it.each(["#000000", "#FFFFFF", "#808080", "#FF0000", "#00FF00", "#0000FF", "#A8CBAF", "#0102FE", "#FAFBFA"])(
    "round-trips %s through RGB and HSL",
    (color) => {
      expect(rgbToHex(hexToRgb(color))).toBe(color);
      expect(hslToHex(hexToHsl(color))).toBe(color);
    }
  );

  it("treats 360 degrees as red and zero saturation as gray", () => {
    expect(hslToHex([360, 100, 50])).toBe("#FF0000");
    expect(hslToHex([180, 0, 50])).toBe("#808080");
  });

  it("adapts a low-contrast color only for the theme that needs it", () => {
    expect(projectDotColor(DEFAULT_PROJECT_COLOR, "dark")).toBe(DEFAULT_PROJECT_COLOR);
    expect(projectDotColor(DEFAULT_PROJECT_COLOR, "light")).not.toBe(DEFAULT_PROJECT_COLOR);
    expect(projectDotColor("#000000", "dark")).not.toBe("#000000");
    expect(projectDotColor("#000000", "light")).toBe("#000000");
  });
});
