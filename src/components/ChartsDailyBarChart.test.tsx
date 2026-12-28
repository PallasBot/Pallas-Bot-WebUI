// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import ChartsDailyBarChart from "@/components/ChartsDailyBarChart";

afterEach(cleanup);

it("switches between empty and populated ranges without remounting the chart", () => {
  const { rerender } = render(<ChartsDailyBarChart points={[]} />);
  expect(screen.getByText("所选范围暂无数据")).toBeTruthy();
  rerender(<ChartsDailyBarChart points={[{ date: "2026-12-28", value: 1 }]} />);
  expect(screen.getByRole("img")).toBeTruthy();
  rerender(<ChartsDailyBarChart points={[]} />);
  expect(screen.queryByRole("img")).toBeNull();
});
