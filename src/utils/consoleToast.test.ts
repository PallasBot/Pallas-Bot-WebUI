import { afterEach, expect, it, vi } from "vitest";
import { dismissConsoleToast, getConsoleToastItems, pauseConsoleToast, pushConsoleToast, resumeConsoleToast } from "./consoleToast";

afterEach(() => {
  for (const item of getConsoleToastItems()) dismissConsoleToast(item.id);
  vi.useRealTimers();
});

it("does not show a blank failure as a success and leaves more time to read it", () => {
  vi.useFakeTimers();
  pushConsoleToast("保存成功");
  pushConsoleToast("", "err");
  expect(getConsoleToastItems().map(({ message, level }) => [message, level])).toEqual([
    ["保存成功", "ok"], ["操作失败，请重试", "err"],
  ]);
  vi.advanceTimersByTime(4200);
  expect(getConsoleToastItems()).toHaveLength(1);
  vi.advanceTimersByTime(3300);
  expect(getConsoleToastItems()).toHaveLength(0);
});

it("pauses actionable notices while either hovered or focused", () => {
  vi.useFakeTimers();
  pushConsoleToast("已移入回收区", "ok", 9000, { label: "撤销", onClick: vi.fn() });
  const id = getConsoleToastItems()[0].id;
  vi.advanceTimersByTime(3000);
  pauseConsoleToast(id, "pointer");
  pauseConsoleToast(id, "focus");
  vi.advanceTimersByTime(10_000);
  resumeConsoleToast(id, "pointer");
  vi.advanceTimersByTime(10_000);
  expect(getConsoleToastItems()).toHaveLength(1);
  resumeConsoleToast(id, "focus");
  vi.advanceTimersByTime(5999);
  expect(getConsoleToastItems()).toHaveLength(1);
  vi.advanceTimersByTime(1);
  expect(getConsoleToastItems()).toHaveLength(0);
});
