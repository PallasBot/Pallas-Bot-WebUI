// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import TaskRoutingOverview from "./TaskRoutingOverview";
import { summarizeTaskRouting } from "@/utils/llmRoutingOverview";
import { ConfigTargetContext } from "@/hooks/useConfigTargetReveal";
import DialogueStrategyForm from "./sections/DialogueStrategyForm";

vi.mock("@/components/config/PluginConfigFieldShell", () => ({ default: () => null }));

it("keeps unavailable routes and backups visible in the task list", () => {
  render(<TaskRoutingOverview draft saving={false} canSave={false} onSave={async () => true} renderEditor={() => null} rows={[{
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
  expect(list.getByText("a")).toBeTruthy();
  expect(list.getByText("任务备用")).toBeTruthy();
  expect(list.getByText("主线路不可用")).toBeTruthy();
  expect(list.getByText("first")).toBeTruthy();
  expect(list.getByText("second")).toBeTruthy();
  expect(list.getByText("全局备用")).toBeTruthy();
});

it("renders 无备用 for a saved task after its backup has been cleared", () => {
  const rows = summarizeTaskRouting({
    providers: [{ id: "cpa", kind: "remote", enabled: true, base_url: "https://example.test",
      api_key_env: "", default_model: "gpt-6-luna", task_models: {} }],
    routing: {
      route_source: "tasks",
      tasks: { llm_chat: "cpa", drunk: "cpa" }, chain_fallback: ["cpa"],
      task_backups: { drunk: "cpa" }, task_backup_models: { drunk: "deepseek/deepseek-flash" },
      tier_backups: { high: "cpa" }, tier_backup_models: { high: "deepseek/deepseek-flash" },
    },
  }, {});
  const { container } = render(<TaskRoutingOverview draft={false} saving={false} canSave={false} onSave={async () => true} renderEditor={() => null} rows={rows} />);
  const chat = within(container).getByText("对话回复").closest("li")!;
  expect(within(chat).getByText("无备用")).toBeTruthy();
  expect(within(chat).queryByText("deepseek/deepseek-flash")).toBeNull();
  const drunk = within(container).getByText("酒后聊天").closest("li")!;
  expect(within(drunk).getByText("deepseek/deepseek-flash")).toBeTruthy();
});

it("keeps advanced dialogue settings reachable without a separate tab", () => {
  render(<DialogueStrategyForm fields={[{ name: "extra", kind: "str" }]} fieldValues={{}} onFieldChange={() => {}}
    llmUi={{ strategy_areas: [{ id: "advanced", label: "进阶设置" }] }} />);
  expect(screen.getByText("进阶设置").closest("details")?.open).toBe(false);
});

it("uses draft-matched dialogue presets and manual keyboard activation", async () => {
  const onFieldChange = vi.fn();
  const user = userEvent.setup();
  const llmUi = {
    strategy_groups: [{ id: "speak-tuning", title: "主动接话", area: "timing", field_names: ["rate", "budget"] }],
    strategy_areas: [{ id: "timing", label: "时间" }],
    presets: [
      { id: "quiet", group: "speak-tuning", label: "安静", values: { rate: "0.02", budget: "1" } },
      { id: "standard", group: "speak-tuning", label: "标准", values: { rate: "0.08", budget: "2" } },
      { id: "lively", group: "speak-tuning", label: "活泼", values: { rate: "0.18", budget: "5" } },
    ],
  };
  const fields = [{ name: "rate", kind: "float" }, { name: "budget", kind: "int" }];
  const { rerender } = render(<DialogueStrategyForm fields={fields} fieldValues={{ rate: "0.02", budget: "1" }} onFieldChange={onFieldChange} llmUi={llmUi} />);
  const quiet = screen.getByRole("tab", { name: "安静" });
  const standard = screen.getByRole("tab", { name: "标准" });
  expect(quiet.getAttribute("aria-selected")).toBe("true");
  quiet.focus();
  await user.keyboard("{ArrowRight}");
  expect(document.activeElement).toBe(standard);
  expect(onFieldChange).not.toHaveBeenCalled();
  await user.keyboard("{Enter}");
  expect(onFieldChange.mock.calls).toEqual([["rate", "0.08"], ["budget", "2"]]);
  rerender(<DialogueStrategyForm fields={fields} fieldValues={{ rate: "0.08", budget: "3" }} onFieldChange={onFieldChange} llmUi={llmUi} />);
  expect(screen.getByText("自定义")).toBeTruthy();
  expect(standard.getAttribute("aria-selected")).toBe("false");
});

it("selects the actual dialogue tab from a configuration search result", () => {
  const fields = [{ name: "rate", kind: "float" }, { name: "queue_limit", kind: "int" }];
  render(<ConfigTargetContext.Provider value={{field:"queue_limit",anchor:"queue-group",visit:"search"}}>
    <DialogueStrategyForm fields={fields} fieldValues={{}} onFieldChange={() => {}} llmUi={{
      strategy_areas: [{ id: "timing", label: "时间" }, { id: "queue", label: "排队" }],
      strategy_groups: [
        { id: "timing-group", title: "接话时机", area: "timing", field_names: ["rate"] },
        { id: "queue-group", title: "队列控制", area: "queue", field_names: ["queue_limit"] },
      ],
    }} />
  </ConfigTargetContext.Provider>);
  expect(screen.getByRole("tab", { name: "排队" }).getAttribute("aria-selected")).toBe("true");
  expect(screen.getByText("队列控制")).toBeTruthy();
});
