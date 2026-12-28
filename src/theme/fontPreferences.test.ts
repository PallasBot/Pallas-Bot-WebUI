// @vitest-environment jsdom
import { waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { applyFontPreference, normalizeFontFamily, readFontState, SYSTEM_FONT_STACK, waitForInitialFont } from "./fontPreferences";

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
it("uses the deployed MiSans even when a local font is installed", async () => {
  setup(true, true);
  applyFontPreference("misans", "", true);
  const stack = document.documentElement.style.getPropertyValue("--font-sans");
  await waitFor(() => expect(readFontState().status).toBe("web"));
  expect(fontSet.load).toHaveBeenCalledTimes(1);
  expect(fontSet.add).not.toHaveBeenCalled();
  expect(document.documentElement.style.getPropertyValue("--font-sans")).toBe(stack);
});
it("offers MiSans on the first paint and does not change the stack when the web probe finishes", async () => {
  setup(true, false);
  let complete: (faces: unknown[]) => void = () => {};
  fontSet.load.mockReturnValueOnce(new Promise((resolve) => { complete = resolve; }));
  applyFontPreference("misans", "", true);
  const stack = document.documentElement.style.getPropertyValue("--font-sans");
  expect(readFontState().status).toBe("checking");
  expect(stack).toMatch(/^"Pallas MiSans", "MiSans VF", "MiSansVF", "MiSans", "Pallas Local UI Font", "Poppins"/);
  complete([{}]);
  await waitFor(() => expect(readFontState().status).toBe("web"));
  expect(document.documentElement.style.getPropertyValue("--font-sans")).toBe(stack);
});
it("keeps native MiSans candidates available when the probe cannot verify a face", async () => {
  setup(false, false);
  applyFontPreference("misans", "", true);
  const stack = document.documentElement.style.getPropertyValue("--font-sans");
  await waitFor(() => expect(readFontState().status).toBe("missing"));
  expect(document.documentElement.style.getPropertyValue("--font-sans")).toBe(stack);
  expect(stack).toContain('"MiSans"');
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

it("falls back to a local font when the hosted font cannot be loaded", async () => {
  setup(true, true);
  fontSet.load.mockRejectedValueOnce(new Error("font request failed"));
  applyFontPreference("misans", "", true);
  await waitFor(() => expect(readFontState().status).toBe("local"));
  expect(fontSet.add).toHaveBeenCalledTimes(1);
});

it("does not let a late hosted font probe replace a newer custom or system choice", async () => {
  setup(true, false);
  let resolve: (value: unknown[]) => void = () => {};
  fontSet.load.mockReturnValueOnce(new Promise((done) => { resolve = done; }));
  applyFontPreference("misans", "", true);
  await waitFor(() => expect(fontSet.load).toHaveBeenCalledTimes(1));
  applyFontPreference("system", "", true);
  resolve([{}]);
  await Promise.resolve();
  expect(readFontState().status).toBe("system");
  expect(document.documentElement.style.getPropertyValue("--font-sans")).toBe(SYSTEM_FONT_STACK);
});

it("checks the Bot stylesheet before probing the hosted face", async () => {
  setup(true, true);
  const meta = document.createElement("meta");
  meta.name = "pallas-font-css";
  meta.content = "/pallas/fonts/misans/font.css";
  document.head.append(meta);
  try {
    applyFontPreference("misans", "", true);
    const link = document.getElementById("pallas-font-css") as HTMLLinkElement;
    expect(link.getAttribute("href")).toBe(meta.content);
    expect(fontSet.load).not.toHaveBeenCalled();
    link.dispatchEvent(new Event("load"));
    await waitFor(() => expect(readFontState().status).toBe("web"));
    expect(fontSet.add).not.toHaveBeenCalled();
  } finally {
    meta.remove();
    document.getElementById("pallas-font-css")?.remove();
  }
});


it("reuses a ready stylesheet even on a forced recheck and switching back to MiSans", async () => {
  setup(true, false);
  const meta = document.createElement("meta");
  meta.name = "pallas-font-css";
  meta.content = "/pallas/fonts/misans/font.css";
  document.head.append(meta);
  try {
    applyFontPreference("misans", "", true);
    const link = document.getElementById("pallas-font-css")!;
    link.dispatchEvent(new Event("load"));
    await waitFor(() => expect(readFontState().status).toBe("web"));
    const stack = document.documentElement.style.getPropertyValue("--font-sans");
    applyFontPreference("misans", "", true);
    expect(document.getElementById("pallas-font-css")).toBe(link);
    expect(readFontState().status).toBe("web");
    expect(document.documentElement.style.getPropertyValue("--font-sans")).toBe(stack);
    applyFontPreference("system", "");
    applyFontPreference("misans", "");
    await waitFor(() => expect(readFontState().status).toBe("web"));
    expect(document.getElementById("pallas-font-css")).toBe(link);
  } finally {
    meta.remove();
    document.getElementById("pallas-font-css")?.remove();
  }
});

it("keeps the existing stylesheet attached while refreshing after installation", async () => {
  setup(false, false);
  const meta = document.createElement("meta");
  meta.name = "pallas-font-css";
  meta.content = "/pallas/fonts/misans/font.css";
  document.head.append(meta);
  try {
    applyFontPreference("misans", "", true);
    const old = document.getElementById("pallas-font-css")!;
    old.dispatchEvent(new Event("load"));
    await waitFor(() => expect(readFontState().status).toBe("missing"));
    fontSet.load.mockResolvedValue([{}]);
    applyFontPreference("misans", "", true);
    const replacement = Array.from(document.head.querySelectorAll('link[rel="stylesheet"]')).find(link => link !== old)!;
    expect(old.isConnected).toBe(true);
    replacement.dispatchEvent(new Event("load"));
    await waitFor(() => expect(readFontState().status).toBe("web"));
    expect(old.isConnected).toBe(false);
    expect(document.getElementById("pallas-font-css")).toBe(replacement);
  } finally {
    meta.remove();
    document.getElementById("pallas-font-css")?.remove();
  }
});

it("waits for a cached face before the first render", async () => {
  setup(true, false);
  let resolve!: (faces: unknown[]) => void;
  fontSet.load.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  applyFontPreference("misans", "", true);
  const ready = waitForInitialFont();
  await waitFor(() => expect(fontSet.load).toHaveBeenCalledTimes(1));
  resolve([{}]);
  await ready;
  expect(readFontState().status).toBe("web");
  expect(document.documentElement.style.getPropertyValue("--font-sans")).toContain('"Pallas MiSans"');
});

it("keeps a slow initial font from swapping visible text until explicitly applied", async () => {
  setup(true, false);
  let resolve!: (faces: unknown[]) => void;
  fontSet.load.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  applyFontPreference("misans", "", true);
  await waitForInitialFont(10);
  expect(document.documentElement.style.getPropertyValue("--font-sans")).toBe(SYSTEM_FONT_STACK);
  resolve([{}]);
  await waitFor(() => expect(readFontState().status).toBe("deferred"));
  expect(document.documentElement.style.getPropertyValue("--font-sans")).toBe(SYSTEM_FONT_STACK);
  applyFontPreference("misans", "", true);
  await waitFor(() => expect(readFontState().status).toBe("web"));
  expect(document.documentElement.style.getPropertyValue("--font-sans")).toContain('"Pallas MiSans"');
});
