// @vitest-environment jsdom
import { waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { applyFontPreference, normalizeFontFamily, readFontState, SYSTEM_FONT_STACK } from "./fontPreferences";

const fontSet = { load: vi.fn(), add: vi.fn(), delete: vi.fn() };
function setup(deployed: boolean, installed: boolean) {
  fontSet.load.mockResolvedValue(deployed ? [{}] : []);
  vi.stubGlobal("FontFace", class {
    constructor(readonly family: string, readonly source: string) {}
    async load() { if (!installed) throw new Error("not found"); return this; }
  });
  Object.defineProperty(document, "fonts", { value: fontSet, configurable: true });
}
afterEach(() => {
  applyFontPreference("system", "", true);
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
it("prioritizes the deployed font and does not query installed aliases", async () => {
  setup(true, true);
  applyFontPreference("misans", "", true);
  await waitFor(() => expect(readFontState().status).toBe("web"));
  expect(document.documentElement.style.getPropertyValue("--font-sans")).toContain('"Pallas MiSans"');
  expect(fontSet.add).not.toHaveBeenCalled();
});
it("registers the actual local face under an applied alias and removes it when switching", async () => {
  setup(false, true);
  applyFontPreference("misans", "", true);
  await waitFor(() => expect(readFontState().status).toBe("local"));
  expect(fontSet.add).toHaveBeenCalledTimes(1);
  expect(document.documentElement.style.getPropertyValue("--font-sans")).toContain('"Pallas Local UI Font"');
  applyFontPreference("system", "", true);
  expect(fontSet.delete).toHaveBeenCalledTimes(1);
  expect(document.documentElement.style.getPropertyValue("--font-sans")).toBe(SYSTEM_FONT_STACK);
});
it("rejects CSS and uses system fallback for a missing custom font", async () => {
  setup(false, false);
  for (const name of ["a,b", "url(https://a)", "a; b", 'a"b', "a\n", "a".repeat(81)]) {
    expect(normalizeFontFamily(name)).toBeNull();
  }
  // Parentheses are permitted for installed font names, but CSS function syntax
  // cannot pass because single font name validation rejects braces and quotes.
  expect(normalizeFontFamily(" 思源黑体 ")).toBe("思源黑体");
  applyFontPreference("custom", "Missing Font", true);
  await waitFor(() => expect(readFontState().status).toBe("missing"));
  expect(document.documentElement.style.getPropertyValue("--font-sans")).toBe(SYSTEM_FONT_STACK);
});
it("late local load cannot replace a newer system choice", async () => {
  let resolve: (value: unknown) => void = () => {};
  setup(false, false);
  vi.stubGlobal("FontFace", class {
    load() { return new Promise((done) => { resolve = done; }); }
  });
  applyFontPreference("custom", "Slow Font", true);
  applyFontPreference("system", "", true);
  resolve({});
  await Promise.resolve();
  expect(readFontState().status).toBe("system");
  expect(fontSet.add).not.toHaveBeenCalled();
});
