// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, Link, Route, RouterProvider, Routes } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DraftProtectionProvider } from "@/components/DraftProtection";
import { AiConfigChromeProvider, useAiConfigChromeSlots } from "@/components/ai/AiConfigChromeContext";
import type { LlmProviderRow, LlmProvidersConfig } from "@/api/console";
import LlmProvidersForm from "@/pages/ai/LlmProvidersForm";

const api = vi.hoisted(() => ({
  toast: vi.fn(),
  fetchLlmLocalRoutingConfig: vi.fn(),
  fetchLlmProviderModels: vi.fn(),
  fetchLlmProvidersConfig: vi.fn(),
  postLlmProviderTest: vi.fn(),
  putLlmLocalRoutingConfig: vi.fn(),
  putLlmProvider: vi.fn(),
  putLlmProvidersConfig: vi.fn(),
  renameLlmProvider: vi.fn(),
}));

vi.mock("@/api/console", () => api);
vi.mock("@/utils/consoleToast", () => ({ pushConsoleToast: api.toast }));
vi.mock("@/pages/ai/sections/AiModelAdminPanel", () => ({ default: () => null }));

function initialConfig(): LlmProvidersConfig {
  return {
    providers: [
      {
        id: "openai",
        kind: "remote",
        enabled: true,
        base_url: "https://api.openai.com/v1",
        default_model: "gpt-4o",
        api_key: "",
        api_keys: [],
        api_key_set: true,
        api_keys_count: 1,
        api_key_hints: ["sk-…1234"],
        api_key_env: "",
        capabilities: ["text"],
        models: [],
        task_models: {},
        model_effort: "",
        model_pricing: {},
        request_method: "chat_completions",
      } as LlmProviderRow,
    ],
    routing: { chain_fallback: [], tasks: {}, cost_currency: "" },
    providers_file: "llm_providers.json",
    file_exists: true,
  };
}

let serverConfig: LlmProvidersConfig;
let resolveProviderSave: (() => void) | null;

function ChromeControls() {
  const slots = useAiConfigChromeSlots();
  return (
    <>
      <button type="button" onClick={() => slots.onRefresh?.()}>refresh config</button>
      {slots.middle}
      {slots.trailing}
    </>
  );
}

function EditPage({ workspace = false }: { workspace?: boolean }) {
  return (
    <AiConfigChromeProvider search="" setSearch={() => undefined}>
      <ChromeControls />
      <Link to="/away">leave page</Link>
      <LlmProvidersForm workspaceNavigation={workspace} />
    </AiConfigChromeProvider>
  );
}

function TestRoot({ workspace = false }: { workspace?: boolean }) {
  return (
    <DraftProtectionProvider>
      <Routes>
        <Route path="/edit" element={<EditPage workspace={workspace} />} />
        <Route path="/away" element={<p>away</p>} />
      </Routes>
    </DraftProtectionProvider>
  );
}

function renderPage(workspace = false, initial = "/edit") {
  const router = createMemoryRouter([{ path: "*", element: <TestRoot workspace={workspace} /> }], {
    initialEntries: [initial],
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

async function selectTab(user: ReturnType<typeof userEvent.setup>, label: RegExp) {
  const trigger = screen.getAllByRole("combobox")[0] as HTMLElement;
  trigger.focus();
  await user.keyboard("{Enter}");
  await user.click(await screen.findByRole("option", { name: label }));
}

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
  serverConfig = initialConfig();
  resolveProviderSave = null;
  api.fetchLlmProvidersConfig.mockImplementation(async () => structuredClone(serverConfig));
  api.fetchLlmLocalRoutingConfig.mockResolvedValue({ llm_model: "llama3" });
  api.fetchLlmProviderModels.mockResolvedValue({ ok: true, models: [] });
  api.postLlmProviderTest.mockResolvedValue({ reachable: true });
  api.putLlmLocalRoutingConfig.mockImplementation(async (value) => value);
  api.putLlmProvidersConfig.mockImplementation(async (value) => {
    serverConfig = structuredClone(value);
    return { providers_file: "llm_providers.json" };
  });
  api.renameLlmProvider.mockResolvedValue(undefined);
  api.putLlmProvider.mockImplementation((row: LlmProviderRow) => new Promise<void>((resolve) => {
    resolveProviderSave = () => {
      serverConfig.providers = serverConfig.providers.map((item) => item.id === row.id ? structuredClone(row) : item);
      resolve();
    };
  }));
});

afterEach(async () => {
  cleanup();
  // Drain preserveShellMainScroll's delayed restores before jsdom teardown.
  await new Promise((resolve) => setTimeout(resolve, 200));
});

it("confirms dirty refresh and route exit, preserving edits made while a provider save is pending", async () => {
  const user = userEvent.setup();
  renderPage();
  await screen.findByText("openai");
  await user.click(screen.getByText("openai"));
  await screen.findByLabelText("API 基础 URL");
  await user.clear(screen.getByLabelText("API 基础 URL"));
  await user.type(screen.getByLabelText("API 基础 URL"), "https://submitted.example/v1");
  const fetchesBeforeRefresh = api.fetchLlmProvidersConfig.mock.calls.length;

  await user.click(screen.getByRole("button", { name: "refresh config" }));
  expect(await screen.findByRole("alertdialog")).not.toBeNull();
  expect(screen.getByText("刷新并丢弃未保存草稿？")).not.toBeNull();
  await user.click(screen.getByRole("button", { name: "取消" }));
  expect(api.fetchLlmProvidersConfig).toHaveBeenCalledTimes(fetchesBeforeRefresh);
  expect((screen.getByLabelText("API 基础 URL") as HTMLInputElement).value).toBe("https://submitted.example/v1");

  await user.click(screen.getByRole("button", { name: "保存服务商" }));
  await waitFor(() => expect(resolveProviderSave).toBeTypeOf("function"));
  await user.clear(screen.getByLabelText("API 基础 URL"));
  await user.type(screen.getByLabelText("API 基础 URL"), "https://edited-during-save.example/v1");
  resolveProviderSave?.();
  await waitFor(() => expect((screen.getByLabelText("API 基础 URL") as HTMLInputElement).value).toBe("https://edited-during-save.example/v1"));

  await user.click(screen.getByRole("link", { name: "leave page" }));
  expect(await screen.findByRole("alertdialog")).not.toBeNull();
  expect(screen.getByText("有未保存的配置草稿")).not.toBeNull();
  await user.click(screen.getByRole("button", { name: "取消" }));
  expect((screen.getByLabelText("API 基础 URL") as HTMLInputElement).value).toBe("https://edited-during-save.example/v1");
});

it("keeps provider and Ollama drafts independent when the local draft is saved", async () => {
  const user = userEvent.setup();
  renderPage();
  await screen.findByText("openai");
  await user.click(screen.getByText("openai"));
  const providerUrl = await screen.findByLabelText("API 基础 URL");
  await user.clear(providerUrl);
  await user.type(providerUrl, "https://provider-draft.example/v1");

  await selectTab(user, /Ollama 分档/);
  await user.click(screen.getByRole("checkbox", { name: "启用 Ollama 多模型" }));
  await user.click(screen.getByRole("button", { name: "保存 Ollama 分档" }));
  await waitFor(() => expect(api.putLlmLocalRoutingConfig).toHaveBeenCalledTimes(1));

  await selectTab(user, /服务商/);
  expect((await screen.findByLabelText("API 基础 URL") as HTMLInputElement).value).toBe("https://provider-draft.example/v1");
  await user.click(screen.getByRole("link", { name: "leave page" }));
  expect(await screen.findByRole("alertdialog")).not.toBeNull();
  expect(screen.getByText("有未保存的配置草稿")).not.toBeNull();
});

it("keeps the provider draft after a failed save", async () => {
  const user = userEvent.setup();
  api.putLlmProvider.mockRejectedValueOnce(new Error("offline"));
  renderPage();
  await screen.findByText("openai");
  await user.click(screen.getByText("openai"));
  const providerUrl = await screen.findByLabelText("API 基础 URL");
  await user.clear(providerUrl);
  await user.type(providerUrl, "https://failed-save.example/v1");

  await user.click(screen.getByRole("button", { name: "保存服务商" }));

  expect(await screen.findByText("配置保存结果未能确认；草稿已保留；请刷新核对后再继续")).not.toBeNull();
  expect((screen.getByLabelText("API 基础 URL") as HTMLInputElement).value).toBe("https://failed-save.example/v1");
});

it("reports a confirmed rename and failed upsert without exposing backend text or losing the new ID draft", async () => {
  const user = userEvent.setup();
  api.putLlmProvider.mockRejectedValueOnce(Object.assign(new Error("untrusted error"), {
    isAxiosError: true,
    response: {
      status: 500,
      data: {
        ok: false,
        error: "untrusted envelope",
        detail: {
          code: "LLM_CONFIG_SAVE_UNCONFIRMED",
          save_state: "partial",
          write_state: "unknown",
          saved_steps: [],
          failed_step: "providers_write",
          message: "untrusted detail text",
        },
      },
    },
  }));
  renderPage();
  await screen.findByText("openai");
  await user.click(screen.getByText("openai"));
  const id = await screen.findByLabelText("配置名称");
  await user.clear(id);
  await user.type(id, "renamed-provider");
  await user.click(screen.getByRole("button", { name: "保存服务商" }));

  expect(await screen.findByText(/名称.*更改|改名.*完成/)).not.toBeNull();
  expect(screen.queryByText("untrusted envelope")).toBeNull();
  expect(screen.queryByText("untrusted detail text")).toBeNull();
  expect((screen.getByLabelText("配置名称") as HTMLInputElement).value).toBe("renamed-provider");
  expect(api.renameLlmProvider).toHaveBeenCalledWith("openai", "renamed-provider");
});

it("blocks ordinary retry when rename saved providers but the Embedding reference step failed", async () => {
  const user = userEvent.setup();
  api.renameLlmProvider.mockImplementationOnce(async (_oldId: string, newId: string) => {
    serverConfig.providers[0].id = newId;
    throw Object.assign(new Error("untrusted error"), {
    response: {
      data: {
        detail: {
          code: "LLM_CONFIG_SAVE_UNCONFIRMED",
          save_state: "partial",
          write_state: "written",
          saved_steps: ["providers"],
          failed_step: "embedding_provider",
          message: "untrusted backend details",
        },
      },
    },
    });
  });
  api.putLlmProvider.mockResolvedValue(undefined);
  renderPage();
  await screen.findByText("openai");
  await user.click(screen.getByText("openai"));
  const id = await screen.findByLabelText("配置名称");
  await user.clear(id);
  await user.type(id, "renamed-provider");
  await user.click(screen.getByRole("button", { name: "保存服务商" }));

  expect(await screen.findByText(/服务商名称已改.*Embedding 引用未确认/)).not.toBeNull();
  expect(screen.queryByText("untrusted backend details")).toBeNull();
  expect((screen.getByLabelText("配置名称") as HTMLInputElement).value).toBe("renamed-provider");
  expect(screen.queryByText("openai", { exact: true })).toBeNull();
  expect(screen.getByText("renamed-provider")).not.toBeNull();
  expect(screen.getByRole("link", { name: "在新标签页核对 Embedding 线路" }).getAttribute("target")).toBe("_blank");
  expect(screen.getByRole("button", { name: "保存服务商" })).toHaveProperty("disabled", true);

  await user.click(screen.getByRole("button", { name: "保存服务商" }));
  expect(api.renameLlmProvider).toHaveBeenCalledTimes(1);
  expect(api.putLlmProvider).not.toHaveBeenCalled();
  expect(screen.getByText(/Embedding 引用未确认/)).not.toBeNull();

  cleanup();
  renderPage();
  await screen.findByText("renamed-provider");
  await user.click(screen.getByText("renamed-provider"));
  expect(screen.getByText(/服务商名称已改，但 Embedding 引用未确认/)).not.toBeNull();
  expect(screen.getByRole("button", { name: "保存服务商" })).toHaveProperty("disabled", true);
  await user.click(screen.getByRole("button", { name: "已核对 Embedding 线路" }));
  expect(screen.queryByText(/服务商名称已改，但 Embedding 引用未确认/)).toBeNull();

  const baseUrl = await screen.findByLabelText("API 基础 URL");
  await user.clear(baseUrl);
  await user.type(baseUrl, "https://checked.example/v1");
  await user.click(screen.getByRole("button", { name: "保存服务商" }));
  await waitFor(() => expect(api.putLlmProvider).toHaveBeenCalledTimes(1));
});

it("maps only the contract's fixed saved steps and failed step", async () => {
  const user = userEvent.setup();
  api.putLlmProvider.mockRejectedValueOnce(Object.assign(new Error("untrusted error"), {
    response: {
      data: {
        detail: {
          code: "LLM_CONFIG_SAVE_UNCONFIRMED",
          save_state: "partial",
          write_state: "written",
          saved_steps: ["providers", "embedding_provider"],
          failed_step: "runtime_model",
          message: "untrusted text",
        },
      },
    },
  }));
  renderPage();
  await screen.findByText("openai");
  await user.click(screen.getByText("openai"));
  const baseUrl = await screen.findByLabelText("API 基础 URL");
  await user.clear(baseUrl);
  await user.type(baseUrl, "https://partial.example/v1");
  await user.click(screen.getByRole("button", { name: "保存服务商" }));

  expect(await screen.findByText(/已完成：服务商配置、Embedding 配置；运行时模型应用未完成/)).not.toBeNull();
  expect(screen.queryByText("untrusted text")).toBeNull();
  expect((screen.getByLabelText("API 基础 URL") as HTMLInputElement).value).toBe("https://partial.example/v1");
});

it.each(["unknown", undefined] as const)("reports a successful provider save without an ambiguous runtime notice (%s)", async (runtimeStatus) => {
  const user = userEvent.setup();
  api.putLlmProvider.mockImplementationOnce(async (row: LlmProviderRow) => {
    serverConfig.providers[0] = structuredClone(row);
    return runtimeStatus ? { application: { saved: true, runtime_status: runtimeStatus, message: "运行状态未知" } } : {};
  });
  renderPage(true);
  await user.click(within(await screen.findByRole("list", { name: "服务商列表" })).getByRole("button", { name: /openai/ }));
  await user.click(await screen.findByRole("tab", { name: "连接与密钥" }));
  const baseUrl = await screen.findByLabelText("API 基础 URL");
  await user.clear(baseUrl);
  await user.type(baseUrl, "https://saved.example/v1");
  await user.click(screen.getByRole("button", { name: "保存服务商" }));
  await waitFor(() => expect(api.toast).toHaveBeenCalledWith("服务商已保存", "ok"));
  expect(screen.queryByText("服务商已保存")).toBeNull();
  expect(screen.queryByText(/运行状态未知/)).toBeNull();
  expect(api.postLlmProviderTest).not.toHaveBeenCalled();
  await waitFor(() => expect((screen.getByRole("button", { name: "保存服务商" }) as HTMLButtonElement).disabled).toBe(true));
});

it("does not confirm refreshed provider settings when the readback omits the saved provider", async () => {
  const user = userEvent.setup();
  renderPage();
  await user.click(await screen.findByText("openai"));
  const baseUrl = await screen.findByLabelText("API 基础 URL");
  await user.clear(baseUrl);
  await user.type(baseUrl, "https://saved.example/v1");
  api.putLlmProvider.mockResolvedValueOnce({ application: { saved: true, runtime_status: "unknown" } });
  api.fetchLlmProvidersConfig.mockResolvedValueOnce({ ...initialConfig(), providers: [] });
  await user.click(screen.getByRole("button", { name: "保存服务商" }));
  expect(await screen.findByText(/已写入.*刷新核对失败/)).toBeTruthy();
  expect(screen.queryByText("服务商已保存")).toBeNull();
  expect((screen.getByLabelText("API 基础 URL") as HTMLInputElement).value).toBe("https://saved.example/v1");
});

it("reports a confirmed provider write separately when the follow-up GET fails", async () => {
  const user = userEvent.setup();
  renderPage();
  await screen.findByText("openai");
  await user.click(screen.getByText("openai"));
  const baseUrl = await screen.findByLabelText("API 基础 URL");
  await user.clear(baseUrl);
  await user.type(baseUrl, "https://saved.example/v1");
  api.putLlmProvider.mockImplementationOnce(async (row: LlmProviderRow) => {
    serverConfig.providers[0] = structuredClone(row);
  });
  api.fetchLlmProvidersConfig.mockRejectedValueOnce(new Error("untrusted GET detail"));
  await user.click(screen.getByRole("button", { name: "保存服务商" }));

  expect(await screen.findByText(/已写入.*刷新核对失败/)).not.toBeNull();
  expect(screen.queryByText("保存失败")).toBeNull();
  expect(screen.queryByText("untrusted GET detail")).toBeNull();
  expect((screen.getByLabelText("API 基础 URL") as HTMLInputElement).value).toBe("https://saved.example/v1");
});

it("limits provider IDs to 64 characters before starting any save request", async () => {
  const user = userEvent.setup();
  renderPage();
  await screen.findByText("openai");
  await user.click(screen.getByText("openai"));
  const id = await screen.findByLabelText("配置名称");
  expect((id as HTMLInputElement).maxLength).toBe(64);
  fireEvent.change(id, { target: { value: "x".repeat(65) } });
  await user.click(screen.getByRole("button", { name: "保存服务商" }));

  expect(await screen.findByText("服务商 ID 最多 64 个字符")).not.toBeNull();
  expect(api.renameLlmProvider).not.toHaveBeenCalled();
  expect(api.putLlmProvider).not.toHaveBeenCalled();
  expect(api.putLlmProvidersConfig).not.toHaveBeenCalled();
});

it("allows saving an unchanged legacy provider ID longer than 64 characters", async () => {
  const user = userEvent.setup();
  const legacyId = "legacy-provider-" + "x".repeat(60);
  serverConfig = initialConfig();
  serverConfig.providers[0].id = legacyId;
  renderPage();
  await screen.findByText(legacyId);
  await user.click(screen.getByText(legacyId));
  const baseUrl = await screen.findByLabelText("API 基础 URL");
  await user.clear(baseUrl);
  await user.type(baseUrl, "https://legacy-update.example/v1");
  await user.click(screen.getByRole("button", { name: "保存服务商" }));

  await waitFor(() => expect(api.putLlmProvider).toHaveBeenCalledTimes(1));
  expect(api.putLlmProvider.mock.calls[0][0].id).toBe(legacyId);
  expect(api.renameLlmProvider).not.toHaveBeenCalled();
  expect((screen.getByLabelText("配置名称") as HTMLInputElement).value).toBe(legacyId);
});

it("shows the successful rename response's reload_failed runtime status", async () => {
  const user = userEvent.setup();
  api.renameLlmProvider.mockResolvedValueOnce({
    application: { saved: true, runtime_status: "reload_failed", message: "private backend text" },
  });
  api.putLlmProvider.mockImplementationOnce(async (row: LlmProviderRow) => {
    serverConfig.providers[0] = structuredClone(row);
    return { application: { saved: true, runtime_status: "unknown", message: "" } };
  });
  renderPage();
  await screen.findByText("openai");
  await user.click(screen.getByText("openai"));
  const id = await screen.findByLabelText("配置名称");
  await user.clear(id);
  await user.type(id, "renamed-provider");
  await user.click(screen.getByRole("button", { name: "保存服务商" }));

  expect(await screen.findByText(/运行时重载失败/)).not.toBeNull();
  expect(screen.queryByText("private backend text")).toBeNull();
});

it("keeps provider and model edits in one draft while switching configuration views", async () => {
  const user = userEvent.setup();
  serverConfig.providers[0]!.models = [
    { model_id: "m1", name: "gpt-4o", capabilities: ["text"], pricing_rules: [] },
    { model_id: "m2", name: "gpt-4o-mini", capabilities: ["text"], pricing_rules: [] },
  ];
  renderPage();
  await user.click(await screen.findByText("openai"));
  const url = await screen.findByLabelText("API 基础 URL");
  await user.clear(url);
  await user.type(url, "https://custom.example/v1");
  await user.click(screen.getByRole("tab", { name: "模型库" }));
  expect(screen.getByLabelText("API 基础 URL").closest("[role=tabpanel]")?.hasAttribute("hidden")).toBe(true);
  const modelHeading = screen.getByRole("heading", { name: "已注册模型" });
  const modelCount = within(modelHeading.parentElement!).getByText("2");
  expect(modelCount.classList.contains("badge--compact")).toBe(true);
  await user.type(screen.getByRole("searchbox", { name: "搜索已注册模型" }), "mini");
  expect(screen.queryByRole("button", { name: /^编辑模型 gpt-4o$/ })).toBeNull();
  await user.click(screen.getByRole("button", { name: "编辑模型 gpt-4o-mini" }));
  const dialog = await screen.findByRole("dialog");
  await user.click(within(dialog).getByRole("button", { name: "设为默认" }));
  await user.click(within(dialog).getByRole("button", { name: "返回模型库" }));
  expect(api.putLlmProvider).not.toHaveBeenCalled();
  await user.click(screen.getByRole("tab", { name: "连接配置" }));
  expect((screen.getByLabelText("API 基础 URL") as HTMLInputElement).value).toBe("https://custom.example/v1");
  await user.click(screen.getByRole("button", { name: /^保存服务商$/ }));
  await waitFor(() => expect(api.putLlmProvider).toHaveBeenCalledWith(expect.objectContaining({
    base_url: "https://custom.example/v1",
    default_model: "gpt-4o-mini",
    models: expect.arrayContaining([expect.objectContaining({ model_id: "m1" }), expect.objectContaining({ model_id: "m2" })]),
  })));
  resolveProviderSave?.();
});

it("puts the price first and keeps price-rule order and units when editing conditions", async () => {
  const user = userEvent.setup();
  serverConfig.supports_model_pricing_currency = true;
  serverConfig.routing.cost_currency = "CNY";
  serverConfig.providers[0]!.models = [{
    model_id: "m1", name: "gpt-4o", capabilities: ["text"],
    pricing_rules: [
      { id: "token", kind: "token", price_in: 1, price_out: 2 },
      { id: "request", kind: "per_request", price_per_request: 0.08, daily_ranges: [["08:00", "10:00"]] },
    ],
  }];
  renderPage();
  await user.click(await screen.findByText("openai"));
  await user.click(screen.getByRole("tab", { name: "模型库" }));
  await user.click(screen.getByRole("button", { name: "编辑模型 gpt-4o" }));
  const modal = within(await screen.findByRole("dialog"));
  expect(modal.getByText("模型标识符")).not.toBeNull();
  const first = within(modal.getByRole("region", { name: "价格规则 1" }));
  const second = within(modal.getByRole("region", { name: "价格规则 2" }));
  expect(first.getByText("默认价格")).not.toBeNull();
  expect(second.getByText("条件价格")).not.toBeNull();
  expect(second.getByText("1 个时段")).not.toBeNull();
  const inPrice = first.getByRole("textbox", { name: "输入" }) as HTMLInputElement;
  const described = (node: HTMLElement) => (node.getAttribute("aria-describedby") ?? "").split(" ")
    .map((id) => document.getElementById(id)?.textContent).join(" ");
  expect(described(inPrice)).toBe("CNY 按每百万 Token 计价");
  expect(described(second.getByRole("textbox", { name: "每次请求单价" }))).toBe("CNY 按每次请求计价");
  await user.click(first.getByRole("combobox", { name: "输入币种（整个模型）" }));
  await user.click(await screen.findByRole("option", { name: "USD · 美元" }));
  expect(described(inPrice)).toBe("USD 按每百万 Token 计价");
  expect(described(second.getByRole("textbox", { name: "每次请求单价" }))).toBe("USD 按每次请求计价");
  expect(inPrice.value).toBe("1");

  const minTokens = first.getByPlaceholderText("最少输入 Token（选填）") as HTMLInputElement;
  expect(minTokens.closest("details")?.open).toBe(false);
  await user.click(first.getByText("分时与适用条件", { exact: false }));
  await user.type(minTokens, "64");
  expect(document.activeElement).toBe(minTokens);
  expect(first.getByText("条件价格")).not.toBeNull();
  expect(inPrice.value).toBe("1");
  await user.click(modal.getByRole("button", { name: "返回模型库" }));
  expect(api.putLlmProvider).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "保存服务商" }));
  await waitFor(() => expect(api.putLlmProvider).toHaveBeenCalledWith(expect.objectContaining({
    models: [expect.objectContaining({ name: "gpt-4o", pricing_currency: "USD", pricing_rules: [
      expect.objectContaining({ id: "token", kind: "token", price_in: 1, input_tokens_min: 64 }),
      expect.objectContaining({ id: "request", kind: "per_request", price_per_request: 0.08, daily_ranges: [["08:00", "10:00"]] }),
    ] })],
  })));
  resolveProviderSave?.();
});

it("waits for provider selection before discovering declared capabilities", async () => {
  api.fetchLlmProviderModels.mockResolvedValue({ ok: true, models: ["demo", "demo-text"], capabilities: { demo: ["text", "image"], "demo-text": ["text"] } });
  const provider = serverConfig.providers[0]!;
  serverConfig.providers.unshift({ ...provider, id: "disabled", enabled: false });
  renderPage(true);
  const list = await screen.findByRole("list", { name: "服务商列表" });
  const providerHeading = screen.getByRole("heading", { name: "服务商" });
  const providerCount = within(providerHeading.parentElement!).getByText("2");
  expect(providerCount.classList.contains("badge--compact")).toBe(true);
  const openai = within(list).getByRole("button", { name: /openai/ });
  expect(openai.getAttribute("aria-pressed")).toBe("false");
  expect(screen.queryByRole("tab", { name: "模型列表" })).toBeNull();
  expect(api.fetchLlmProviderModels).not.toHaveBeenCalled();
  await userEvent.setup().click(openai);
  expect(openai.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("tab", { name: "模型列表" }).getAttribute("aria-selected")).toBe("true");
  expect((screen.getByRole("button", { name: "保存服务商" }) as HTMLButtonElement).disabled).toBe(true);
  expect(api.putLlmProvider).not.toHaveBeenCalled();
  expect(api.putLlmProvidersConfig).not.toHaveBeenCalled();
  expect(api.postLlmProviderTest).not.toHaveBeenCalled();
  expect(api.fetchLlmProviderModels).toHaveBeenCalledExactlyOnceWith("openai");
  const summary = (await screen.findByText("上游输入能力")).closest("summary")!;
  const details = summary.closest("details")!;
  expect(details.open).toBe(false);
  expect(within(summary).getByText("上游模型 2 个")).toBeTruthy();
  await userEvent.setup().click(summary);
  expect(details.open).toBe(true);
  const capabilityList = within(details).getByRole("list", { name: "上游声明的输入能力" });
  const rows = within(capabilityList).getAllByRole("listitem");
  expect(within(rows[0]!).getByText("demo")).toBeTruthy();
  expect(within(rows[0]!).getByText("文本")).toBeTruthy();
  expect(within(rows[0]!).getByText("图像")).toBeTruthy();
  expect(within(rows[1]!).getByText("demo-text")).toBeTruthy();
  expect(within(rows[1]!).queryByText("图像")).toBeNull();
  expect(api.putLlmProvider).not.toHaveBeenCalled();
  expect(api.postLlmProviderTest).not.toHaveBeenCalled();
});

it("keeps the draft when a provider switch is cancelled and discards it when confirmed", async () => {
  const user = userEvent.setup();
  serverConfig.providers.push({ ...serverConfig.providers[0]!, id: "other", base_url: "https://other.example/v1" });
  renderPage(true);
  await user.click(within(await screen.findByRole("list", { name: "服务商列表" })).getByRole("button", { name: /openai/ }));
  await user.click(await screen.findByRole("tab", { name: "连接与密钥" }));
  const address = await screen.findByLabelText("API 基础 URL") as HTMLInputElement;
  await user.clear(address);
  await user.type(address, "https://draft.example/v1");
  const list = screen.getByRole("list", { name: "服务商列表" });
  const other = within(list).getByRole("button", { name: /other/ });
  await user.click(other);
  await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "取消" }));
  expect(address.value).toBe("https://draft.example/v1");
  await user.click(other);
  await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "放弃草稿" }));
  await waitFor(() => expect(address.value).toBe("https://other.example/v1"));
  expect(other.getAttribute("aria-pressed")).toBe("true");
  expect(api.putLlmProvider).not.toHaveBeenCalled();
});

function localProvider(id: string, enabled = true): LlmProviderRow {
  return { ...initialConfig().providers[0], id, kind: "local", enabled, default_model: id + "-model", base_url: "http://" + id + ":11434", api_key_set: false, api_key_hints: [] };
}

it("keeps legacy global Ollama in the directory if no local provider exists", async () => {
  const user = userEvent.setup();
  const router = renderPage(true);
  const rail = await screen.findByRole("complementary", { name: "服务商与本地运行" });
  await user.click(within(rail).getByRole("button", { name: /Ollama（兼容）/ }));
  expect(router.state.location.search).toContain("panel=runtime");
  const tabs = await screen.findByRole("tablist", { name: "Ollama 配置视图" });
  await user.click(within(tabs).getByRole("tab", { name: "模型分档" }));
  expect(router.state.location.search).toContain("panel=routing");
  expect(screen.getByRole("checkbox", { name: "启用 Ollama 多模型" })).toBeTruthy();
  expect(api.putLlmLocalRoutingConfig).not.toHaveBeenCalled();
});

it("integrates runtime and routing only for saved local providers, and preserves separate drafts", async () => {
  const user = userEvent.setup();
  serverConfig.providers.push(localProvider("local-a"), localProvider("local-b"), localProvider("offline", false));
  api.fetchLlmLocalRoutingConfig.mockImplementation(async (id?: string) => id ? { provider_id: id, llm_model: id + "-model" } : { llm_model: "legacy" });
  api.putLlmLocalRoutingConfig.mockImplementation(async (value, id) => ({ ...value, provider_id: id }));
  renderPage(true);
  const list = await screen.findByRole("list", { name: "服务商列表" });
  expect(within(list).queryByRole("button", { name: /Ollama（兼容）/ })).toBeNull();
  await user.click(within(list).getByRole("button", { name: /local-a/ }));
  const tabs = await screen.findByRole("tablist", { name: "服务商配置视图" });
  expect(within(tabs).getByRole("tab", { name: "运行管理" })).toBeTruthy();
  await user.click(within(tabs).getByRole("tab", { name: "模型分档" }));
  const toggle = await screen.findByRole("checkbox", { name: "启用 Ollama 多模型" });
  expect(api.fetchLlmLocalRoutingConfig).toHaveBeenCalledWith("local-a");
  await user.click(toggle);
  await user.click(within(list).getByRole("button", { name: /local-b/ }));
  await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "取消" }));
  expect((toggle as HTMLInputElement).checked).toBe(true);
  await user.click(within(list).getByRole("button", { name: /local-b/ }));
  await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "放弃草稿" }));
  await user.click(within(await screen.findByRole("tablist", { name: "服务商配置视图" })).getByRole("tab", { name: "模型分档" }));
  expect(((await screen.findByRole("checkbox", { name: "启用 Ollama 多模型" })) as HTMLInputElement).checked).toBe(false);
  await user.click(screen.getByRole("checkbox", { name: "启用 Ollama 多模型" }));
  await user.click(screen.getByRole("button", { name: "保存 Ollama 分档" }));
  await waitFor(() => expect(api.putLlmLocalRoutingConfig).toHaveBeenCalledWith(expect.objectContaining({ llm_model: "local-b-model" }), "local-b"));
  await user.click(within(list).getByRole("button", { name: /offline/ }));
  await user.click(within(await screen.findByRole("tablist", { name: "服务商配置视图" })).getByRole("tab", { name: "运行管理" }));
  expect(await screen.findByText(/先启用并保存服务商/)).toBeTruthy();
  await user.click(within(list).getByRole("button", { name: /openai/ }));
  expect(within(await screen.findByRole("tablist", { name: "服务商配置视图" })).queryByRole("tab", { name: "运行管理" })).toBeNull();
});

it("maps legacy deep links to the first enabled local provider; rejects old unscoped routing responses", async () => {
  serverConfig.providers.push(localProvider("off", false), localProvider("active"));
  const router = renderPage(true, "/edit?panel=routing");
  const tabs = await screen.findByRole("tablist", { name: "服务商配置视图" });
  await waitFor(() => expect(router.state.location.search).not.toContain("panel=routing"));
  expect(within(tabs).getByRole("tab", { name: "模型分档" }).getAttribute("aria-selected")).toBe("true");
  expect(await screen.findByText(/当前 Bot 未确认所选 Ollama 实例/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "保存 Ollama 分档" })).toBeNull();
  expect(api.putLlmLocalRoutingConfig).not.toHaveBeenCalled();
});

it("saves the task in its dialog and preserves the open editor after a failed save", async () => {
  const user = userEvent.setup();
  renderPage();
  await screen.findByText("openai");
  await selectTab(user, /任务编排/);
  await screen.findByRole("tab", { name: "任务分工" });
  expect(screen.queryByRole("tab", { name: "逐任务" })).toBeNull();
  const row = screen.getByText("回复决策").closest("li")!;
  expect(within(row).getByText("规则判断")).toBeTruthy();
  await user.click(within(row).getByRole("button", { name: "指定模型：回复决策" }));
  const dialog = await screen.findByRole("dialog");
  await user.click(within(dialog).getByRole("combobox", { name: "回复决策主服务商" }));
  await user.click(await screen.findByRole("option", { name: "openai" }));
  await user.click(within(dialog).getByRole("combobox", { name: "回复决策主模型" }));
  await user.type(await screen.findByPlaceholderText("输入模型名，Enter 确认"), "gpt-4o{Enter}");
  api.putLlmProvidersConfig.mockRejectedValueOnce(new Error("save failed"));
  await user.click(within(dialog).getByRole("button", { name: "保存" }));
  expect(await within(dialog).findByRole("alert")).toBeTruthy();
  expect(within(dialog).getByRole("combobox", { name: "回复决策主模型" }).textContent).toContain("gpt-4o");
  expect(api.putLlmProvidersConfig).toHaveBeenCalledTimes(1);
  await user.click(within(dialog).getByRole("button", { name: "保存" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(serverConfig.routing.tasks.turn_decision).toBe("openai");
  expect(serverConfig.providers[0].task_models?.turn_decision).toBe("gpt-4o");
  expect(within(row).getByText("gpt-4o")).toBeTruthy();
});

it("saves the Chat compatibility switch separately from inherited effort", async () => {
  const user = userEvent.setup();
  serverConfig.providers[0]!.model_effort = "disable";
  serverConfig.providers[0]!.models = [{
    model_id: "m1", name: "custom-chat", model_effort: "", reasoning_effort_none_on_disable: true,
  }];
  renderPage();
  await user.click(await screen.findByText("openai"));
  await user.click(screen.getByRole("tab", { name: "模型库" }));
  await user.click(screen.getByRole("button", { name: "编辑模型 custom-chat" }));
  const modal = within(await screen.findByRole("dialog"));
  await user.click(modal.getByText(/进阶参数/));
  const toggle = modal.getByRole("checkbox", { name: /reasoning_effort/ }) as HTMLInputElement;
  expect(toggle.checked).toBe(true);
  await user.click(toggle);
  await user.keyboard("{Escape}");
  await user.click(screen.getByRole("button", { name: "保存服务商" }));
  await waitFor(() => expect(api.putLlmProvider).toHaveBeenCalledWith(expect.objectContaining({
    models: [expect.objectContaining({ model_effort: "", reasoning_effort_none_on_disable: false })],
  })));
  resolveProviderSave?.();
});
