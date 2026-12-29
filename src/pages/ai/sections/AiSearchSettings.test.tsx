// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { components } from "@/api/generated/pallasConsoleOpenapi";
import AiSearchSettings from "./AiSearchSettings";

const api = vi.hoisted(() => ({ fetchCommonConfig: vi.fn(), putCommonConfig: vi.fn(), post: vi.fn(), get: vi.fn() }));
vi.mock("@/api/http", () => ({ http: { post: api.post, get: api.get }, axiosErrorDetail: vi.fn() }));
vi.mock("@/api/console", () => api);
vi.mock("@/hooks/useBotFavorites", () => ({
  useBotFavorites: () => ({ favorites: new Set(), toggleFavorite: vi.fn() }),
}));

const fields = [
  {
    name: "web_search_provider",
    label: "主用搜索服务",
    kind: "enum",
    required: false,
    description: "",
    env_key: "WEB_SEARCH_PROVIDER",
    default: "keenable",
    current: "keenable",
    choices: ["keenable", "deepseek", "tavily"],
    choice_labels: { keenable: "Keenable", deepseek: "DeepSeek 搜索", tavily: "Tavily / 兼容接口" },
  },
  {
    name: "web_search_strategy",
    label: "多源搜索策略",
    kind: "enum",
    required: false,
    description: "",
    env_key: "WEB_SEARCH_STRATEGY",
    default: "error_switch",
    current: "error_switch",
    choices: ["error_switch", "primary_only"],
  },
  {
    name: "web_search_fallback_order",
    label: "备用搜索顺序",
    kind: "json",
    required: false,
    description: "",
    env_key: "WEB_SEARCH_FALLBACK_ORDER",
    default: ["deepseek", "tavily"],
    current: ["deepseek", "tavily"],
  },
  {
    name: "keenable_api_key",
    label: "Keenable 搜索密钥（可选）",
    kind: "string",
    required: false,
    description: "",
    env_key: "KEENABLE_API_KEY",
    default: "",
    current: "",
    secret: true,
  },
  {
    name: "deepseek_search_api_key",
    label: "DeepSeek Search API 密钥（可选）",
    kind: "string",
    required: false,
    description: "",
    env_key: "DEEPSEEK_SEARCH_API_KEY",
    default: "",
    current: "",
    secret: true,
  },
  {
    name: "web_search_api_url",
    label: "兼容搜索接口地址（可选）",
    kind: "string",
    required: false,
    description: "",
    env_key: "WEB_SEARCH_API_URL",
    default: "",
    current: "",
  },
  {
    name: "tavily_api_key",
    label: "兼容搜索接口密钥",
    kind: "string",
    required: false,
    description: "",
    env_key: "TAVILY_API_KEY",
    default: "",
    current: "",
    secret: true,
  },
];

function renderSettings() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AiSearchSettings />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView ??= () => {};
  vi.clearAllMocks();
  api.fetchCommonConfig.mockResolvedValue({ fields });
  api.putCommonConfig.mockResolvedValue({ application: { saved: true, runtime_status: "applied" } });
});

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("refreshes search health without probing or resetting the rotation draft", async () => {
  const user = userEvent.setup();
  api.fetchCommonConfig.mockResolvedValue({ fields: fields.map((field) => {
    if (field.name === "web_search_strategy") return { ...field, choices: [...field.choices!, "round_robin"] };
    if (field.name === "keenable_api_key") return { ...field, current: "stored", ui_group: "search-keenable" };
    return field;
  }) });
  const stats = { requests: 4, successes: 1, average_ms: 80, last_ms: 90, last_status: "failed", consecutive_failures: 3, cooldown_seconds: 42 };
  api.get.mockResolvedValueOnce({ data: { ok: true, data: { keenable: stats } } })
    .mockResolvedValue({ data: { ok: true, data: { keenable: { ...stats, last_status: "ok", cooldown_seconds: 0, consecutive_failures: 0 } } } });
  renderSettings();
  expect(await screen.findByText(/暂停.*42/)).toBeTruthy();
  expect(screen.getByText(/25%.*80 ms/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "自动轮询" }));
  await user.click(screen.getByRole("button", { name: "刷新统计" }));
  expect(await screen.findByText(/最近成功/)).toBeTruthy();
  expect(api.post).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(api.putCommonConfig).toHaveBeenCalledWith("llm", { web_search_strategy: "round_robin" }));
});

it("discovers a new provider, probes saved settings only and saves anonymous fallback policy", async () => {
  const user = userEvent.setup();
  api.fetchCommonConfig.mockResolvedValue({ fields: [
    ...fields.map((field) => {
      if (field.name === "web_search_provider") return {
        ...field, choices: ["keenable", "demo"], choice_labels: { keenable: "Keenable", demo: "Demo" },
      };
      if (field.name === "web_search_strategy") return { ...field, choices: ["error_switch", "empty_switch", "primary_only"] };
      if (field.name === "web_search_fallback_order") return { ...field, current: [] };
      if (field.name === "keenable_api_key") return { ...field, current: "stored", ui_group: "search-keenable" };
      return field;
    }),
    { name: "demo_key", label: "Demo 密钥", kind: "string", secret: true, current: "", ui_group: "search-demo" },
    { name: "demo_anonymous", label: "允许匿名", kind: "bool", current: false, ui_group: "search-demo" },
  ] });
  api.post.mockResolvedValue({ data: { ok: true, data: { status: "ok", count: 2, elapsed_ms: 46 } } });
  renderSettings();
  await user.click(await screen.findByRole("button", { name: "测试 Keenable" }));
  expect(await screen.findByText(/46 ms/)).toBeTruthy();
  expect(api.post).toHaveBeenCalledWith("/llm/tools/search/probe", { provider: "keenable" }, { timeout: 12000 });
  await user.click(screen.getByRole("button", { name: "配置 Demo" }));
  await user.click(screen.getByRole("checkbox", { name: "允许匿名" }));
  expect(screen.getByText("匿名访问")).toBeTruthy();
  expect((screen.getByRole("button", { name: "测试 Demo" }) as HTMLButtonElement).disabled).toBe(true);
  await user.click(screen.getByRole("button", { name: "失败或无结果时切换" }));
  await user.click(within(screen.getByRole("group", { name: "备用搜索顺序" })).getByRole("button", { name: "Demo" }));
  await user.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(api.putCommonConfig).toHaveBeenCalledWith("llm", {
    demo_anonymous: true, web_search_fallback_order: ["demo"], web_search_strategy: "empty_switch",
  }));
});

it("saves and probes SearchApi using its metadata and refreshes its health", async () => {
  const user = userEvent.setup();
  const provider: components["schemas"]["SearchProbeRequest"]["provider"] = "searchapi";
  api.fetchCommonConfig.mockResolvedValue({ fields: [
    ...fields.map((field) => {
      if (field.name === "web_search_provider") return {
        ...field, choices: [...field.choices!, provider], choice_labels: { ...field.choice_labels, searchapi: "SearchApi" },
      };
      if (field.name === "web_search_strategy") return { ...field, choices: [...field.choices!, "round_robin"] };
      return field;
    }),
    { name: "searchapi_api_key", label: "SearchApi 搜索密钥", kind: "string", secret: true, current: "", ui_group: "search-searchapi" },
  ] });
  api.get.mockResolvedValueOnce({ data: { ok: true, data: {} } })
    .mockResolvedValue({ data: { ok: true, data: { searchapi: {
      requests: 0, successes: 0, last_status: "ok", last_ms: 46, cooldown_seconds: 0, consecutive_failures: 0,
    } } } });
  api.post.mockResolvedValue({ data: { ok: true, data: { status: "ok", count: 2, elapsed_ms: 46 } } });
  renderSettings();

  await user.click(await screen.findByRole("button", { name: "配置 SearchApi" }));
  const secret = screen.getByLabelText("SearchApi 搜索密钥");
  expect(secret.getAttribute("type")).toBe("password");
  await user.type(secret, "searchapi-key");
  const probe = screen.getByRole<HTMLButtonElement>("button", { name: "测试 SearchApi" });
  expect(probe.disabled).toBe(true);
  await user.click(screen.getByRole("combobox", { name: "主用搜索服务" }));
  await user.click(screen.getByRole("option", { name: "SearchApi" }));
  await user.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(api.putCommonConfig).toHaveBeenCalledWith("llm", {
    web_search_provider: provider, searchapi_api_key: "searchapi-key",
  }));

  await waitFor(() => expect(probe.disabled).toBe(false));
  await user.click(probe);
  expect(await screen.findByText(/连接成功，返回 2 条结果/)).toBeTruthy();
  expect(api.post).toHaveBeenCalledWith("/llm/tools/search/probe", { provider }, { timeout: 12000 });
  expect(await screen.findByText(/最近成功.*46 ms/)).toBeTruthy();
});

it("selects primary provider on older Bots and saves only changed search fields", async () => {
  const user = userEvent.setup();
  renderSettings();

  const primary = await screen.findByRole("combobox", { name: "主用搜索服务" });
  expect(screen.queryByRole("button", { name: /SearchApi|TinyFish|测试/ })).toBeNull();
  expect(api.get).not.toHaveBeenCalled();
  await user.click(primary);
  await user.click(screen.getByRole("option", { name: "DeepSeek 搜索" }));
  expect(primary.textContent).toContain("DeepSeek 搜索");
  expect(screen.queryByText("备用 2")).toBeNull();

  const secret = screen.getByLabelText("DeepSeek Search API 密钥（可选）");
  await user.type(secret, "ds-key");
  await user.click(screen.getByRole("button", { name: "保存" }));

  await waitFor(() => expect(api.putCommonConfig).toHaveBeenCalledWith("llm", {
    web_search_provider: "deepseek",
    web_search_fallback_order: ["tavily"],
    deepseek_search_api_key: "ds-key",
  }));
});

it("loads TinyFish as a fallback and saves its own key when promoted to primary", async () => {
  const user = userEvent.setup();
  api.fetchCommonConfig.mockResolvedValue({ fields: [
    ...fields.map((field) => {
      if (field.name === "web_search_provider") return { ...field, choices: [...field.choices!, "tinyfish"] };
      if (field.name === "web_search_fallback_order") return { ...field, current: ["tinyfish", "tavily"] };
      if (field.name === "deepseek_search_api_key") return { ...field, current: "existing-key" };
      return field;
    }),
    { name: "tinyfish_api_key", label: "TinyFish 搜索密钥", kind: "string", secret: true, current: "" },
  ] });
  renderSettings();
  await user.click(await screen.findByRole("button", { name: "配置 TinyFish" }));
  await user.type(screen.getByLabelText("TinyFish 搜索密钥"), "tf-key");
  expect(screen.getByText("已配置 2 个服务")).toBeTruthy();
  const primary = screen.getByRole("combobox", { name: "主用搜索服务" });
  await user.click(primary);
  await user.click(screen.getByRole("option", { name: "TinyFish" }));
  expect(primary.textContent).toContain("TinyFish");
  await user.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(api.putCommonConfig).toHaveBeenCalledWith("llm", {
    web_search_provider: "tinyfish",
    web_search_fallback_order: ["tavily"],
    tinyfish_api_key: "tf-key",
  }));
});

it("hides fallback order while keeping inactive services editable in primary only mode", async () => {
  const user = userEvent.setup();
  renderSettings();
  await screen.findByRole("button", { name: "配置 Keenable" });

  const strategyGroup = screen.getByRole("group", { name: "多源搜索策略" });
  await user.click(within(strategyGroup).getByRole("button", { name: "仅使用主用" }));

  expect(screen.queryByRole("group", { name: "备用搜索顺序" })).toBeNull();
  expect(screen.queryByText("备用 1")).toBeNull();
  expect(screen.getByRole("button", { name: "配置 DeepSeek 搜索" })).toBeTruthy();
});
