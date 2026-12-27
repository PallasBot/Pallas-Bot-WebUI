// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import GsDualAxisTrendChart from "./GsDualAxisTrendChart";
import ChartsNamedSeriesTrend from "./ChartsNamedSeriesTrend";

afterEach(cleanup);

function paths(container: HTMLElement) {
  const group = container.querySelector(".chart-enter--trend");
  const line = group?.querySelector(".gs-trend-chart__line");
  const area = group?.querySelector(".gs-trend-chart__area");
  expect(group).not.toBeNull();
  expect(line).not.toBeNull();
  expect(area).not.toBeNull();
  return { group: group!, line: line!, area: area! };
}

it("keeps daily trend paths mounted on data refresh", () => {
  const rows = [
    { date: "2026-12-20", self_id: "10001", received: 12, sent: 8, matcher_runs: 2 },
    { date: "2026-12-21", self_id: "10001", received: 30, sent: 10, matcher_runs: 5 },
  ];
  const view = render(<GsDualAxisTrendChart rows={rows} />);
  const before = paths(view.container);
  const d = before.line.getAttribute("d");
  view.rerender(<GsDualAxisTrendChart rows={[{ ...rows[0], sent: 3 }, rows[1]]} />);
  const after = paths(view.container);
  expect(after.group).toBe(before.group);
  expect(after.line).toBe(before.line);
  expect(after.area).toBe(before.area);
  expect(after.line.getAttribute("d")).not.toBe(d);
});

it("keeps named trend paths mounted on data refresh", () => {
  const series = [{ id: "calls", label: "Calls", points: [{ at: 1766200000, total: 7 }, { at: 1766286400, total: 19 }] }];
  const view = render(<ChartsNamedSeriesTrend series={series} />);
  const before = paths(view.container);
  const d = before.line.getAttribute("d");
  view.rerender(<ChartsNamedSeriesTrend series={[{ ...series[0], points: [{ at: 1766200000, total: 2 }, series[0].points[1]] }]} />);
  const after = paths(view.container);
  expect(after.group).toBe(before.group);
  expect(after.line).toBe(before.line);
  expect(after.area).toBe(before.area);
  expect(after.line.getAttribute("d")).not.toBe(d);
});
