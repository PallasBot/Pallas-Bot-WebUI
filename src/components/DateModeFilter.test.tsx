// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { format, subDays } from "date-fns";
import DateModeFilter from "./DateModeFilter";

class TestResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => vi.stubGlobal("ResizeObserver", TestResizeObserver));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderFilter(disabledDay?: string) {
  const start = vi.fn();
  const end = vi.fn();
  render(
    <DateModeFilter
      start="2025-01-06"
      end="2025-01-14"
      onStartChange={start}
      onEndChange={end}
      isDayDisabled={disabledDay ? (day) => day === disabledDay : undefined}
    />,
  );
  return { start, end };
}

it("opens a single calendar and applies an inclusive range only after both dates are chosen", async () => {
  const user = userEvent.setup();
  const { start, end } = renderFilter();
  const trigger = screen.getByRole("button", { name: /选择日期范围/ });

  await user.click(trigger);
  const popup = within(screen.getByRole("dialog", { name: "日期范围日历" }));
  await user.click(popup.getByRole("gridcell", { name: "2025-01-22" }));
  expect(start).not.toHaveBeenCalled();
  expect(end).not.toHaveBeenCalled();

  await user.click(popup.getByRole("gridcell", { name: "2025-01-12" }));
  expect(start).toHaveBeenCalledExactlyOnceWith("2025-01-12");
  expect(end).toHaveBeenCalledExactlyOnceWith("2025-01-22");
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("does not replace the range on dismissal; the same date twice selects one day", async () => {
  const user = userEvent.setup();
  const { start, end } = renderFilter("2025-01-09");
  const trigger = screen.getByRole("button", { name: /选择日期范围/ });
  await user.click(trigger);
  expect((screen.getByRole("gridcell", { name: "2025-01-09" }) as HTMLButtonElement).disabled).toBe(true);

  await user.click(screen.getByRole("gridcell", { name: "2025-01-10" }));
  await user.keyboard("{Escape}");
  expect(start).not.toHaveBeenCalled();
  expect(end).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(trigger);

  await user.click(trigger);
  const day = screen.getByRole("gridcell", { name: "2025-01-13" });
  await user.click(day);
  expect(end).not.toHaveBeenCalled();
  await user.click(day);
  expect(start).toHaveBeenCalledExactlyOnceWith("2025-01-13");
  expect(end).toHaveBeenCalledExactlyOnceWith("2025-01-13");
});


it.each([["昨日", 1, 1], ["14天", 13, 0]] as const)("applies the inclusive %s preset", async (label, startOffset, endOffset) => {
  const user = userEvent.setup();
  const { start, end } = renderFilter();
  const now = new Date();
  const iso = (offset: number) => format(subDays(now, offset), "yyyy-MM-dd");
  await user.click(screen.getByRole("button", { name: label }));
  expect(start).toHaveBeenCalledExactlyOnceWith(iso(startOffset));
  expect(end).toHaveBeenCalledExactlyOnceWith(iso(endOffset));
});
