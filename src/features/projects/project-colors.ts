export const DEFAULT_PROJECT_COLOR = "#A8CBAF";

export function normalizeHex(value: string): string | null {
  const digits = value.trim().replace(/^#/, "");
  return /^[0-9A-Fa-f]{6}$/.test(digits) ? `#${digits.toUpperCase()}` : null;
}

export type ColorChannels = [number, number, number];

export function hexToRgb(hex: string): ColorChannels {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16)
  ];
}

export function rgbToHex(rgb: ColorChannels): string {
  return "#" + rgb.map((level) => Math.round(level).toString(16).padStart(2, "0")).join("").toUpperCase();
}

export function hexToHsl(hex: string): ColorChannels {
  const [red, green, blue] = hexToRgb(hex).map((level) => level / 255) as ColorChannels;
  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  const delta = maximum - minimum;
  const lightness = (maximum + minimum) / 2;
  if (delta === 0) return [0, 0, lightness * 100];

  const sector = maximum === red ? (green - blue) / delta
    : maximum === green ? (blue - red) / delta + 2
    : (red - green) / delta + 4;
  const hue = (sector * 60 + 360) % 360;
  const saturation = delta / (1 - Math.abs(2 * lightness - 1));
  return [hue, saturation * 100, lightness * 100];
}

export function hslToHex([hue, saturation, lightness]: ColorChannels): string {
  const light = lightness / 100;
  const chroma = (saturation / 100) * Math.min(light, 1 - light);
  const channel = (offset: number) => {
    const sector = (offset + hue / 30) % 12;
    return 255 * (light - chroma * Math.max(-1, Math.min(sector - 3, 9 - sector, 1)));
  };
  return rgbToHex([channel(0), channel(8), channel(4)]);
}

function luminance(color: string) {
  const linear = (level: number) => {
    const srgb = level / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  const [red, green, blue] = hexToRgb(color);
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
}

export function projectDotColor(value: string, theme: "light" | "dark") {
  const color = normalizeHex(value) ?? DEFAULT_PROJECT_COLOR;
  // The hover surfaces have less contrast than the regular card surfaces.
  const surface = luminance(theme === "light" ? "#ECF2EE" : "#252E29");
  const readable = (candidate: string) => {
    const fill = luminance(candidate);
    return (Math.max(fill, surface) + 0.05) / (Math.min(fill, surface) + 0.05) >= 3.2;
  };
  if (readable(color)) return color;

  const [hue, saturation, lightness] = hexToHsl(color);
  const direction = theme === "dark" ? 2 : -2;
  for (let next = lightness + direction; next > 0 && next < 100; next += direction) {
    const adjusted = hslToHex([hue, saturation, next]);
    if (readable(adjusted)) return adjusted;
  }
  return theme === "dark" ? "#FFFFFF" : "#000000";
}
