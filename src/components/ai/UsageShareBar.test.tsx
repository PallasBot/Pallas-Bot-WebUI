// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import UsageShareBar from "./UsageShareBar";

const row = (key: string, value: number) => ({ key, value });
const props = { labelFor: (key: string) => key, groupLabel: "任务", totalLabel: "已归类 Token", formatValue: String, emptyText: "暂无按任务数据" };

afterEach(cleanup);

describe("UsageShareBar", () => {
  it("ranks by count and calculates every percentage against all positive rows", () => {
    render(<UsageShareBar rows={[
      row("尾项", 1), row("决策", 100), row("对话", 500), row("摘要", 100),
      row("识图", 100), row("检索", 100), row("其他任务", 99), row("零用量", 0),
    ]} {...props} />);
    const list = within(screen.getByRole("list", { name: "按任务分布" }));
    expect(list.getAllByRole("listitem")).toHaveLength(5);
    expect(list.getAllByRole("listitem")[0]?.textContent).toContain("对话");
    expect(list.getByText("50%")).toBeTruthy();
    const other = screen.getByText("其余任务（2 项）").closest("details")!;
    expect(other.textContent).toContain("10%");
    expect(other.textContent).toContain("0.1%");
    expect(screen.queryByText("零用量")).toBeNull();
  });

  it("does not draw a bar for an empty period", () => {
    render(<UsageShareBar rows={[row("空", 0)]} {...props} />);
    expect(screen.getByText("暂无按任务数据")).toBeTruthy();
    expect(screen.queryByRole("figure")).toBeNull();
  });
});
