// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import type { PluginConfigField } from "@/api/console";
import DynamicConfigPanel from "./DynamicConfigPanel";

const field = (name: string, label: string): PluginConfigField => ({
  name, label, kind: "string", current: "", default: "", required: false, env_key: name,
  description: "",
});
const fields = [field("endpoint", "地址"), field("token", "访问令牌")];
afterEach(cleanup);

it("merges selected group overrides by default and replaces only on request", async () => {
  const change = vi.fn();
  const source = { repeater_answer_enabled: false };
  const target = { repeater_learn_enabled: false };
  const groups = { "11": source, "22": target, "33": target };
  renderPanel(<DynamicConfigPanel guided fields={[{
    ...field("repeater_group_overrides", "复读设置"), kind: "json", ui_widget: "repeater_groups",
  }]} fieldValues={{ repeater_group_overrides: JSON.stringify(groups) }} onFieldChange={change} />);
  await userEvent.click(screen.getByText("批量应用到其他群"));
  for (const replace of [false, true]) {
    await userEvent.click(screen.getByRole("combobox", { name: "目标群" }));
    await userEvent.click(await screen.findByRole("option", { name: "22" }));
    if (replace) await userEvent.click(screen.getByLabelText(/完整复制/));
    await userEvent.click(screen.getByRole("button", { name: "应用到 1 个群" }));
    expect(JSON.parse(change.mock.lastCall![1])).toEqual({
      ...groups, "22": replace ? source : { ...target, ...source },
    });
  }
});

it("previews inherited false and restart requirements without writing a draft", () => {
  const change = vi.fn();
  renderPanel(<DynamicConfigPanel guided fields={[{
    ...field("flag", "开关"), kind: "bool", current: true, can_inherit: true, restart_required: true,
    inherit_preview: { source: "process_env", value: false },
  }]} fieldValues={{ flag: "true" }} onFieldChange={change} />);
  expect(screen.getByText(/取消后：关闭 · 进程环境变量/)).toBeTruthy();
  expect(screen.getByText(/需重启 Bot/)).toBeTruthy();
  expect(change).not.toHaveBeenCalled();
});

it("matches informal multi-word searches and explains community uploads from the draft", () => {
  renderPanel(<DynamicConfigPanel guided search="隐私 上传聊天" fields={[
    field("community_contribute", "把新学到的回复上传到社区"), field("community_enabled", "社区接入"),
  ]} fieldValues={{ community_enabled: "true", community_contribute: "auto" }} onFieldChange={vi.fn()} />);
  expect(screen.getByText(/可能上传关键词和回复原文/)).toBeTruthy();
  expect(screen.queryByLabelText("社区接入")).toBeNull();
});

it("explains an inactive probability even when search hides its parent and preserves the value", () => {
  renderPanel(<DynamicConfigPanel guided search="随机概率" fields={[
    { ...field("master", "表情回应"), kind: "bool" },
    { ...field("random", "随机回应"), kind: "bool", ui_depends_on: { master: "true" } },
    { ...field("rate", "随机概率"), kind: "float", ui_widget: "percent", ui_depends_on: { random: "true" } },
  ]} fieldValues={{ master: "false", random: "true", rate: "12" }} onFieldChange={vi.fn()} />);
  const input = screen.getByRole("spinbutton", { name: "随机概率" }) as HTMLInputElement;
  expect(input.matches(":disabled")).toBe(true);
  expect(input.value).toBe("12");
  expect(screen.getByText(/开启「表情回应」后生效/, { selector: "p" })).toBeTruthy();
});

function renderPanel(panel: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { enabled: false } } });
  return render(<QueryClientProvider client={client}>{panel}</QueryClientProvider>);
}

it("uses named section headings for multiple groups without changing advanced collapse or field editing", async () => {
  const user = userEvent.setup();
  const onFieldChange = vi.fn();
  renderPanel(<DynamicConfigPanel fields={fields} fieldValues={{}} onFieldChange={onFieldChange} fieldGroups={[
    { id: "network", title: "连接设置", field_names: ["endpoint"] },
    { id: "advanced", title: "验证设置", field_names: ["token"], advanced: true },
  ]} />);
  const network = screen.getByRole("region", { name: "连接设置" });
  const advanced = screen.getByRole("region", { name: "验证设置" });
  expect(within(network).getByRole("heading", { name: "连接设置", level: 4 }).closest("button")).toBeNull();
  await user.type(within(network).getByRole("textbox", { name: "地址" }), "x");
  expect(onFieldChange).toHaveBeenLastCalledWith("endpoint", "x");
  expect(within(advanced).queryByRole("textbox", { name: "访问令牌" })).toBeNull();
  await user.click(within(advanced).getByRole("button", { name: "展开验证设置" }));
  expect(within(advanced).getByRole("textbox", { name: "访问令牌" })).toBeTruthy();
  await user.click(within(network).getByRole("button", { name: "收起连接设置" }));
  expect(within(network).queryByRole("textbox", { name: "地址" })).toBeNull();
});

it("keeps a single group flat with the shared section label", () => {
  renderPanel(<DynamicConfigPanel fields={fields} fieldValues={{}} onFieldChange={() => {}} />);
  expect(screen.getByRole("heading", { name: "配置项" }).classList.contains("config-section-heading__label")).toBe(true);
  expect(screen.getByRole("region", { name: "配置项" }).closest(".plugin-config-group-card")).toBeNull();
  expect(screen.getByRole("textbox", { name: "地址" })).toBeTruthy();
});


it("renders all-switch groups as described switch rows and small enums as choice chips", async () => {
  const user = userEvent.setup();
  const onFieldChange = vi.fn();
  const rowFields: PluginConfigField[] = [
    {
      ...field("flag_a", "开关一"),
      kind: "bool",
      current: true,
      default: true,
      description: "控制第一项功能",
    },
    {
      ...field("flag_b", "开关二"),
      kind: "bool",
      current: false,
      default: false,
      description: "控制第二项功能",
    },
    {
      ...field("mode", "处理方式"),
      kind: "enum",
      choices: ["fast", "safe", "auto"],
      choice_labels: { fast: "快速", safe: "安全", auto: "自动" },
      current: "auto",
      default: "auto",
    },
  ];
  renderPanel(
    <DynamicConfigPanel
      fields={rowFields}
      fieldValues={{ flag_a: "true", flag_b: "false", mode: "auto" }}
      onFieldChange={onFieldChange}
      fieldGroups={[
        { id: "switches", title: "开关设置", field_names: ["flag_a", "flag_b"] },
        { id: "choice", title: "方式", field_names: ["mode"] },
      ]}
    />,
  );

  const switches = screen.getByRole("region", { name: "开关设置" });
  expect(within(switches).getByRole("checkbox", { name: "开关一" })).toBeTruthy();
  expect(within(switches).getByText("控制第一项功能")).toBeTruthy();
  await user.click(within(switches).getByRole("checkbox", { name: "开关二" }));
  expect(onFieldChange).toHaveBeenLastCalledWith("flag_b", "true");

  const choice = screen.getByRole("group", { name: "处理方式" });
  await user.click(within(choice).getByRole("button", { name: "安全" }));
  expect(onFieldChange).toHaveBeenLastCalledWith("mode", "safe");
});

it("marks only compact scalar controls for the adaptive mobile grid, preserving group order and desktop spans", () => {
  const configFields: PluginConfigField[] = [
    { ...field("enabled", "启用"), kind: "bool" },
    { ...field("quota", "每日免费次数"), kind: "int" },
    { ...field("timeout", "超时"), kind: "float" },
    { ...field("mode", "级别"), kind: "enum", choices: ["1", "2", "3", "4", "5"] },
    { ...field("long_mode", "处理策略"), kind: "enum", choices: ["1", "2", "3", "4", "5"], choice_labels: { "1": "包含特别长的完整处理策略名称" } },
    { ...field("chips", "类型"), kind: "enum", choices: ["fast", "safe", "auto"] },
    { ...field("send_bot_id", "发送账号"), kind: "int" },
    { ...field("endpoint", "服务地址") },
    { ...field("secret", "访问密钥"), secret: true },
    { ...field("prompt", "提示词"), multiline: true },
    { ...field("json", "结构化参数"), kind: "json", current: ["a"], default: [] },
  ];
  const { container } = renderPanel(<DynamicConfigPanel
    fields={configFields}
    fieldValues={Object.fromEntries(configFields.map(f => [f.name, f.kind === "json" ? '["a"]' : ""]))}
    fieldGroups={[{ id: "mixed", title: "运行参数", field_names: configFields.map(f => f.name) }]}
    onFieldChange={() => {}}
  />);
  const grid = container.querySelector(".plugin-config-form-grid--adaptive-mobile")!;
  const cells = [...grid.children];
  const title = (cell: Element) => cell.querySelector(".ui-field__label-text")?.textContent;
  expect(cells.filter(cell => !cell.classList.contains("plugin-config-form-item--mobile-wide") && !cell.classList.contains("col-span-full")).map(title))
    .toEqual(["启用", "级别", "每日免费次数", "超时"]);
  expect(cells.filter(cell => cell.classList.contains("plugin-config-form-item--mobile-wide")).map(title))
    .toEqual(["处理策略", "类型", "发送账号", "服务地址", "访问密钥"]);
  expect(cells.filter(cell => cell.classList.contains("col-span-full")).map(title))
    .toEqual(["提示词", "结构化参数"]);
});
