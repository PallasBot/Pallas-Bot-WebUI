import { afterEach, expect, it, vi } from "vitest";
import { dismissConsoleToast, getConsoleToastItems, pushConsoleToast } from "./consoleToast";

afterEach(() => {
  for (const item of getConsoleToastItems()) dismissConsoleToast(item.id);
  vi.useRealTimers();
});

it("does not show a blank failure as a success and leaves more time to read it", () => {
  vi.useFakeTimers();
  pushConsoleToast("保存成功");
  pushConsoleToast("", "err");
  expect(getConsoleToastItems().map(({ message, level }) => [message, level])).toEqual([
    ["保存成功", "ok"], ["操作失败，请重试。", "err"],
  ]);
  vi.advanceTimersByTime(4200);
  expect(getConsoleToastItems()).toHaveLength(1);
  vi.advanceTimersByTime(3300);
  expect(getConsoleToastItems()).toHaveLength(0);
});
