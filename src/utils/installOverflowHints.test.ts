// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { installOverflowHints } from "./installOverflowHints";

it("shows clipped text on demand, respects explicit hints and skips fields", () => {
  vi.useFakeTimers();
  const uninstall = installOverflowHints();
  const item = document.createElement("button");
  item.style.cssText = "overflow-x:hidden; text-overflow:ellipsis; white-space:nowrap";
  item.textContent = "完整的文件名";
  Object.defineProperty(item, "clientWidth", { value: 80 });
  let width = 80;
  Object.defineProperty(item, "scrollWidth", { get: () => width });
  document.body.append(item);
  const hover = () => {
    item.dispatchEvent(new MouseEvent("pointerover", { bubbles: true }));
    vi.runAllTimers();
    return document.querySelector('[role="tooltip"]');
  };
  try {
    expect(hover()).toBeNull();
    width = 160;
    expect(hover()?.textContent).toBe(item.textContent);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    item.title = "编辑";
    expect(hover()).toBeNull();
    item.removeAttribute("title");
    item.setAttribute("contenteditable", "true");
    expect(hover()).toBeNull();
  } finally {
    uninstall();
    item.remove();
    vi.useRealTimers();
  }
});
