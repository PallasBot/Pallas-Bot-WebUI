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

it("does not style a bare single group as a document subdivision", () => {
  renderPanel(<DynamicConfigPanel fields={fields} fieldValues={{}} onFieldChange={() => {}} />);
  expect(screen.getByRole("heading", { name: "配置项" }).classList.contains("plugin-config-group-card__title")).toBe(true);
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
      description: "控制第一项功能。",
    },
    {
      ...field("flag_b", "开关二"),
      kind: "bool",
      current: false,
      default: false,
      description: "控制第二项功能。",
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
  expect(within(switches).getByText("控制第一项功能。")).toBeTruthy();
  await user.click(within(switches).getByRole("checkbox", { name: "开关二" }));
  expect(onFieldChange).toHaveBeenLastCalledWith("flag_b", "true");

  const choice = screen.getByRole("group", { name: "处理方式" });
  await user.click(within(choice).getByRole("button", { name: "安全" }));
  expect(onFieldChange).toHaveBeenLastCalledWith("mode", "safe");
});
