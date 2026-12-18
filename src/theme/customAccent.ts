export const DEFAULT_CUSTOM_ACCENT = "#A78BFA";
export function normalizeCustomAccent(value: unknown): string | null {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toUpperCase() : null;
}
function rgb(hex: string) {
  return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
}
function hex(rgb: number[]) {
  return "#" + rgb.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("");
}
function luminance(channels: number[]) {
  const linear = channels.map((value) => value / 255).map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}
function contrast(a: number[], b: number[]) {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}
function hsl(channels: number[]) {
  const [r, g, b] = channels.map((value) => value / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  let angle = 0;
  if (d) angle = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  return `${(angle * 60).toFixed(2)} ${(s * 100).toFixed(2)}% ${(l * 100).toFixed(2)}%`;
}
/** Preserve the selected value; adapt the rendered accent only to meet contrast on the active theme. */
export function customAccentColors(value: unknown, theme: "light" | "dark") {
  const base = rgb(normalizeCustomAccent(value) ?? DEFAULT_CUSTOM_ACCENT);
  const background = theme === "light" ? [248, 248, 248] : [32, 32, 32];
  const target = theme === "light" ? 0 : 255;
  let adjusted = base;
  for (let i = 1; contrast(adjusted, background) < 4.5 && i <= 100; i++) {
    adjusted = base.map((channel) => Math.round(channel + (target - channel) * i / 100));
  }
  const foreground = contrast(adjusted, [0, 0, 0]) >= contrast(adjusted, [255, 255, 255]) ? [0, 0, 0] : [255, 255, 255];
  return { color: hex(adjusted), hsl: hsl(adjusted), foreground: hex(foreground), fgHsl: hsl(foreground) };
}
