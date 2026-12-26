// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import AiSearchSettings from "./AiSearchSettings";

const api = vi.hoisted(() => ({ fetchCommonConfig: vi.fn(), putCommonConfig: vi.fn() }));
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
  vi.clearAllMocks();
  api.fetchCommonConfig.mockResolvedValue({ fields });
  api.putCommonConfig.mockResolvedValue({ application: { saved: true, runtime_status: "applied" } });
});

afterEach(cleanup);

it("selects primary provider with ordered fallback tabs and saves only changed search fields", async () => {
  const user = userEvent.setup();
  renderSettings();

  expect(await screen.findByRole("tab", { name: /Keenable/ })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "TinyFish" })).toBeNull();
  expect(screen.getByRole("tab", { name: /DeepSeek 搜索/ })).toBeTruthy();
  expect(screen.getByRole("tab", { name: /Tavily/ })).toBeTruthy();

  const primaryGroup = screen.getByRole("group", { name: "主用搜索服务" });
  await user.click(within(primaryGroup).getByRole("button", { name: "DeepSeek 搜索" }));

  expect(screen.queryByRole("tab", { name: /Keenable/ })).toBeNull();
  expect(screen.getByRole("tab", { name: /DeepSeek 搜索.*主用/ })).toBeTruthy();
  expect(screen.getByRole("tab", { name: /Tavily/ })).toBeTruthy();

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
  await user.click(await screen.findByRole("tab", { name: /TinyFish.*1/ }));
  expect(screen.getByText(/尚未配置：.*TinyFish/)).toBeTruthy();
  await user.type(screen.getByLabelText("TinyFish 搜索密钥"), "tf-key");
  expect(screen.getByText("已配置 2 个服务")).toBeTruthy();
  const primary = screen.getByRole("group", { name: "主用搜索服务" });
  await user.click(within(primary).getByRole("button", { name: "TinyFish" }));
  expect(screen.getByRole("tab", { name: /TinyFish.*主用/ })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(api.putCommonConfig).toHaveBeenCalledWith("llm", {
    web_search_provider: "tinyfish",
    web_search_fallback_order: ["tavily"],
    tinyfish_api_key: "tf-key",
  }));
});

it("hides fallback settings and tabs when strategy is primary only", async () => {
  const user = userEvent.setup();
  renderSettings();
  await screen.findByRole("tab", { name: /Keenable/ });

  const strategyGroup = screen.getByRole("group", { name: "多源搜索策略" });
  await user.click(within(strategyGroup).getByRole("button", { name: "仅使用主用" }));

  expect(screen.queryByRole("group", { name: "备用搜索顺序" })).toBeNull();
  expect(screen.queryByRole("tab", { name: /DeepSeek 搜索/ })).toBeNull();
  expect(screen.getByRole("tab", { name: /Keenable/ })).toBeTruthy();
});
