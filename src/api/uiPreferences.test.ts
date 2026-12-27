import { expect, it, vi } from "vitest";
import { PREFS_DEFAULTS } from "@/theme/applyShellTheme";
import { WALLPAPER_DEFAULTS } from "@/theme/wallpaperPrefs";
import { fetchUiPreferences, miSansDownloadSize } from "./uiPreferences";
const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/api/http", () => ({ http: { get } }));
function result(prefs: Record<string, unknown>) {
  return { data: { ok: true, data: { initialized: true, revision: "1", prefs, wallpaper: { ...WALLPAPER_DEFAULTS, image: null } } } };
}
it("accepts legacy server with no custom accent and does not advertise support", async () => {
  const { customAccent, ...legacy } = PREFS_DEFAULTS;
  get.mockResolvedValue(result(legacy));
  expect(await fetchUiPreferences()).toMatchObject({ customAccentSupported: false, prefs: { customAccent } });
});
it("validates new custom accent before applying server data", async () => {
  get.mockResolvedValue(result({ ...PREFS_DEFAULTS, accentPreset: "custom", customAccent: "#12abcd" }));
  expect(await fetchUiPreferences()).toMatchObject({ customAccentSupported: true, prefs: { customAccent: "#12ABCD" } });
  get.mockResolvedValue(result({ ...PREFS_DEFAULTS, customAccent: "url(https://example.com)" }));
  await expect(fetchUiPreferences()).rejects.toThrow("强调色无效");
});

it("handles old server font fields without advertising synchronization", async () => {
  const { fontMode, customFontFamily, ...legacy } = PREFS_DEFAULTS;
  get.mockResolvedValue(result(legacy));
  expect(await fetchUiPreferences()).toMatchObject({ fontPreferencesSupported: false, prefs: { fontMode, customFontFamily } });
  get.mockResolvedValue(result({ ...PREFS_DEFAULTS, fontMode: "custom", customFontFamily: "Noto Sans" }));
  expect(await fetchUiPreferences()).toMatchObject({ fontPreferencesSupported: true, prefs: { fontMode: "custom", customFontFamily: "Noto Sans" } });
  get.mockResolvedValue(result({ ...PREFS_DEFAULTS, fontMode: "custom", customFontFamily: 'bad";color:red' }));
  await expect(fetchUiPreferences()).rejects.toThrow("字体偏好无效");
});

it("reports newer partial download size and preserves legacy estimates", () => {
  expect(miSansDownloadSize(15_000_000)).toBe("约 15 MB");
  expect(miSansDownloadSize()).toBe("约 228 MB");
  expect(miSansDownloadSize(-1)).toBe("约 228 MB");
});
