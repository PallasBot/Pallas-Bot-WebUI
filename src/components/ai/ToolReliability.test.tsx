// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import ToolReliability from "./ToolReliability";

afterEach(cleanup);

it("flags repeated unsuccessful retries while keeping low samples neutral", () => {
  const by_tool = { fetch: { retry_failed: 5 }, search: { retry_failed: 1 } };
  const rows = [{date: "2026-12-03", bot: {source: "bot", day_key: "2026-12-03", by_task: {}, totals: {}, by_tool}}];
  render(<ToolReliability rows={rows} start="2026-12-03" end="2026-12-03" />);
  expect(screen.getAllByText(/建议查看失败轨迹/)).toHaveLength(1);
});

it("combines daily outcomes in range without counting retries as new calls", () => {
  const day = (date: string, first_ok: number, retry_ok: number, retry_failed: number) => ({
    date, bot: { source: "bot", day_key: date, by_task: {}, totals: {}, by_tool: { "web.search": { first_ok, retry_ok, retry_failed } } },
  });
  render(<ToolReliability rows={[day("2026-12-01", 99, 0, 0), day("2026-12-02", 2, 1, 0), day("2026-12-03", 0, 0, 1)]}
    start="2026-12-02" end="2026-12-03" />);
  expect(screen.getByText("web.search")).toBeTruthy();
  expect(screen.getByText("50.0%")).toBeTruthy();
  expect(screen.getByText("75.0%")).toBeTruthy();
  expect(screen.getByText("1 / 2")).toBeTruthy();
});
