// @vitest-environment jsdom
import { expect, it } from "vitest";
import { installFocusModality } from "./installFocusModality";

it("preserves pointer modality when editing, but restores keyboard focus indication on Tab", () => {
  const uninstall = installFocusModality();
  const root = document.documentElement;
  const input = document.createElement("input");
  document.body.append(input);
  try {
    input.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(root.dataset.consoleFocus).toBe("pointer");
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    expect(root.dataset.consoleFocus).toBe("pointer");
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true }));
    expect(root.dataset.consoleFocus).toBeUndefined();
    input.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(root.dataset.consoleFocus).toBe("pointer");
  } finally {
    uninstall();
    input.remove();
  }
  expect(root.dataset.consoleFocus).toBeUndefined();
});
