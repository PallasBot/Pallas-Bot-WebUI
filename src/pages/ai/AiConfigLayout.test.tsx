// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import TaskRoutingOverview from "./TaskRoutingOverview";
import DialogueStrategyForm from "./sections/DialogueStrategyForm";

vi.mock("@/components/config/PluginConfigFieldShell", () => ({ default: () => null }));

it("keeps unavailable routes and backups visible in the task list", () => {
  render(<TaskRoutingOverview draft renderEditor={() => null} rows={[{
    task: "turn_decision", assignedProvider: "ds", skippedPrimary: false,
    candidates: [{ providerId: "ds", model: "flash", source: "任务主线路" }],
  }, {
    task: "llm_chat", assignedProvider: "offline", skippedPrimary: true,
    candidates: [
      { providerId: "a", model: "first", source: "任务备用" },
      { providerId: "b", model: "second", source: "全局备用" },
    ],
  }]} />);
  const list = within(screen.getByRole("list", { name: "常用任务" }));
  expect(list.queryAllByText(/^(已指定|沿用配置|高档|低档|独立配置)$/)).toHaveLength(0);
  expect(list.getByText("ds")).toBeTruthy();
  expect(list.getByText("a · 任务备用")).toBeTruthy();
  expect(list.getByText("主线路不可用")).toBeTruthy();
  expect(list.getByText("first")).toBeTruthy();
  expect(list.getByText("备用 1 个")).toBeTruthy();
});

it("keeps advanced dialogue settings reachable without a separate tab", () => {
  render(<DialogueStrategyForm fields={[{ name: "extra", kind: "str" }]} fieldValues={{}} onFieldChange={() => {}}
    llmUi={{ strategy_areas: [{ id: "advanced", label: "进阶设置" }] }} />);
  expect(screen.getByText("进阶设置").closest("details")?.open).toBe(false);
});
