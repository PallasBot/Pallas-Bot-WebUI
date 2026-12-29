// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { copyTextToClipboard } from "./clipboard";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

it("copies all multiline text via native Clipboard API", async () => {
  const writeText = vi.fn(async () => {});
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  expect(await copyTextToClipboard("first\n  second")).toBe(true);
  expect(writeText).toHaveBeenCalledWith("first\n  second");
});

it("falls back, selects full text and removes the field even when copy throws", async () => {
  vi.stubGlobal("navigator", {});
  const button = document.createElement("button");
  document.body.append(button);
  button.focus();
  const execCommand = vi.fn(() => {
    const input = document.querySelector("textarea")!;
    expect(input.value).toBe("first\n  second");
    expect(input.selectionEnd).toBe(input.value.length);
    throw new Error("Clipboard denied");
  });
  Object.defineProperty(document, "execCommand", { configurable: true, value: execCommand });
  try {
    expect(await copyTextToClipboard("first\n  second")).toBe(false);
    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(document.querySelector("textarea")).toBeNull();
    expect(document.activeElement).toBe(button);
  } finally {
    Reflect.deleteProperty(document, "execCommand");
  }
});
