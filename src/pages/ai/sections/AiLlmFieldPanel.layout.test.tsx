// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Shield } from "lucide-react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import AiLlmFieldPanel from "./AiLlmFieldPanel";

const api = vi.hoisted(() => ({ fetchCommonConfig: vi.fn(), putCommonConfig: vi.fn() }));
vi.mock("@/api/console", () => api);
vi.mock("@/hooks/useBotFavorites", () => ({
  useBotFavorites: () => ({ favorites: new Set(), toggleFavorite: vi.fn() }),
}));

const fields = [
  {
    name: "flag_a",
    label: "开关一",
    kind: "bool",
    required: false,
    description: "用途：控制第一项功能\n填写：开=启用",
    env_key: "FLAG_A",
    default: true,
    current: true,
  },
  {
    name: "flag_b",
    label: "开关二",
    kind: "bool",
    required: false,
    description: "用途：控制第二项功能",
    env_key: "FLAG_B",
    default: false,
    current: false,
  },
  {
    name: "secret_note",
    label: "说明文本",
    kind: "string",
    required: false,
    description: "",
    env_key: "SECRET_NOTE",
    default: "",
    current: "",
  },
];

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AiLlmFieldPanel
        icon={Shield}
        title="策略"
        lead="测试"
        detailKeys={["flag_a", "flag_b", "secret_note"]}
        savedMessage="已保存"
        panelId="memory"
        fieldGroupHeading="section"
        fieldGroupLayout="grid"
        fieldGroups={[
          { id: "switches", title: "开关设置", field_names: ["flag_a", "flag_b"], tier: "essential" },
          { id: "advanced", title: "高级选项", description: "默认收起", field_names: ["secret_note"], tier: "advanced" },
        ]}
      />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchCommonConfig.mockResolvedValue({ fields });
  api.putCommonConfig.mockResolvedValue({ application: { saved: true, runtime_status: "applied" } });
});
afterEach(cleanup);

it("renders all-switch groups as described switch rows", async () => {
  const user = userEvent.setup();
  renderPanel();
  const switches = await screen.findByRole("region", { name: "开关设置" });
  const first = within(switches).getByRole("checkbox", { name: "开关一" });
  expect((first as HTMLInputElement).checked).toBe(true);
  expect(within(switches).getByText("用途：控制第一项功能")).toBeTruthy();
  expect(within(switches).getByText("用途：控制第二项功能")).toBeTruthy();

  await user.click(within(switches).getByRole("checkbox", { name: "开关二" }));
  expect((within(switches).getByRole("checkbox", { name: "开关二" }) as HTMLInputElement).checked).toBe(true);
  expect(await screen.findByText(/待保存 1 项/)).toBeTruthy();
});

it("collapses metadata-advanced groups until expanded", async () => {
  const user = userEvent.setup();
  renderPanel();
  await screen.findByRole("region", { name: "开关设置" });
  expect(screen.queryByLabelText("说明文本")).toBeNull();
  await user.click(screen.getByText("高级选项", { selector: "h4" }));
  expect(screen.getByLabelText("说明文本")).toBeTruthy();
  await user.click(screen.getByText("高级选项", { selector: "h4" }));
  expect(screen.queryByLabelText("说明文本")).toBeNull();
});

it("shows only the matching quick preset and applies a new preset to draft without saving", async () => {
  api.fetchCommonConfig.mockResolvedValue({
    fields,
    llm_ui: { presets: [
      { id: "light", panel: "memory", label: "轻量", values: { flag_a: "false", flag_b: "false" } },
      { id: "standard", panel: "memory", label: "标准", values: { flag_a: "true", flag_b: "false" } },
      { id: "sticky", panel: "memory", label: "长记性", description: "更长记忆", values: { flag_a: "true", flag_b: "true" } },
    ] },
  });
  const user = userEvent.setup();
  renderPanel();
  const tabs = await screen.findByRole("tablist", { name: "策略快速预设" });
  const standard = within(tabs).getByRole("tab", { name: "标准" });
  const light = within(tabs).getByRole("tab", { name: "轻量" });
  expect(standard.getAttribute("aria-selected")).toBe("true");
  expect(light.getAttribute("aria-selected")).toBe("false");
  const longMemory = within(tabs).getByRole("tab", { name: "长记性" });
  expect(longMemory.getAttribute("title")).toBe("更长记忆");
  await user.click(light);
  expect(light.getAttribute("aria-selected")).toBe("true");
  expect(api.putCommonConfig).not.toHaveBeenCalled();
  await user.click(screen.getByRole("checkbox", { name: "开关二" }));
  expect(screen.getByText("自定义")).toBeTruthy();
  expect(within(tabs).getAllByRole("tab").every((tab) => tab.getAttribute("aria-selected") === "false")).toBe(true);
  expect(api.putCommonConfig).not.toHaveBeenCalled();
  await user.click(longMemory);
  expect(longMemory.getAttribute("aria-selected")).toBe("true");
  expect(api.putCommonConfig).not.toHaveBeenCalled();
});
