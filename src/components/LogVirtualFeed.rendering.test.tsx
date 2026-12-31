// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { LogEntry } from "@/api/pallasTypes";
import LogVirtualFeed from "@/components/LogVirtualFeed";
import { formatLogDisplayTime } from "@/utils/logDisplay";

vi.mock("@/utils/logDisplay", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/utils/logDisplay")>();
  return { ...original, formatLogDisplayTime: vi.fn(original.formatLogDisplayTime) };
});

afterEach(cleanup);

function logRow(id: number): LogEntry {
  return { id, time: "2026-10-03 12:00:00", level: "info", scope: "hub/core", message: `fixture row ${id}` };
}

it("only renders the appended row when a live batch rebuilds existing row objects", () => {
  const rows = Array.from({ length: 200 }, (_, index) => logRow(index + 1));
  const view = render(<LogVirtualFeed rows={rows} followTail={false} />);
  const appended = logRow(201);
  vi.mocked(formatLogDisplayTime).mockClear();

  view.rerender(<LogVirtualFeed rows={[...rows.map((row) => ({ ...row })), appended]} followTail={false} />);

  expect(screen.getByRole("button", { name: /fixture row 201/ })).toBeTruthy();
  expect(formatLogDisplayTime).toHaveBeenCalledTimes(1);
});

it("keeps pin toggles and continuation updates working for memoized rows", () => {
  const first = logRow(1);
  const second = logRow(2);
  const view = render(<LogVirtualFeed rows={[first, second]} followTail={false} />);
  const getRow = (id: number) => screen.getByRole("button", { name: new RegExp(`fixture row ${id}`) });
  fireEvent.click(getRow(1));
  fireEvent.keyDown(getRow(2), { key: "Enter" });
  expect(getRow(1).getAttribute("aria-pressed")).toBe("false");
  expect(getRow(2).getAttribute("aria-pressed")).toBe("true");

  const continued = { ...second, message: `${second.message}\n    trace line` };
  view.rerender(<LogVirtualFeed rows={[{ ...first }, continued]} followTail={false} />);
  expect(view.container.querySelector(".log-virtual-feed__detail-body")?.textContent).toBe(continued.message);
  expect(getRow(2).getAttribute("aria-pressed")).toBe("true");

  fireEvent.click(screen.getByRole("button", { name: "取消固定" }));
  fireEvent.click(getRow(1));
  fireEvent.keyDown(getRow(1), { key: " " });
  expect(view.container.querySelector(".log-virtual-feed__detail-body")).toBeNull();
});
