// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import CommunityDeploymentVersions from "./CommunityDeploymentVersions";

afterEach(cleanup);

it("measures reported installs by version, merging repeated names and exposing percentages", () => {
  render(<CommunityDeploymentVersions rows={[
    { version: "v1", count: 6 }, { version: "v2", count: 2 },
    { version: "v1 ", count: 1 }, { version: "", count: 1 }, { version: "invalid", count: -2 },
  ]} />);
  expect(screen.getByRole("button", { name: /版本统计口径/ })).toBeTruthy();
  expect(screen.getByText("计入版本分布")).not.toBeNull();
  expect(screen.getByText("10 套")).not.toBeNull();
  const rows = within(screen.getByRole("list", { name: "按版本分布" })).getAllByRole("listitem");
  expect(rows.map((row) => row.textContent)).toEqual([
    expect.stringContaining("v1"),
    expect.stringContaining("v2"),
    expect.stringContaining("未标注版本"),
  ]);
  expect(within(rows[0]).getByText("70%")).not.toBeNull();
  expect(screen.queryByText("invalid")).toBeNull();
});

it("keeps absent version data apart from loading or unavailable stats", () => {
  const pane = render(<CommunityDeploymentVersions />);
  expect(screen.getByText("当前没有版本上报记录")).not.toBeNull();
  pane.rerender(<CommunityDeploymentVersions pending />);
  expect(screen.getByRole("status")).not.toBeNull();
  pane.rerender(<CommunityDeploymentVersions unavailable />);
  expect(screen.getByText("社区统计暂不可用")).not.toBeNull();
});
