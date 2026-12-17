// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import MemorySettingsTab from "./MemorySettingsTab";

const api = vi.hoisted(() => ({ fetchCommonConfig: vi.fn() }));
const memoryApi = vi.hoisted(() => ({ putLlmMemoryOpsConfig: vi.fn() }));
vi.mock("@/api/console", () => api);
vi.mock("@/api/consoleApi", () => memoryApi);
vi.mock("@/pages/ai/sections/AiEmbeddingStatusCard", () => ({ default: () => <div data-testid="embedding-status" /> }));
vi.mock("@/hooks/useBotFavorites", () => ({
  useBotFavorites: () => ({ favorites: new Set(), toggleFavorite: vi.fn() }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchCommonConfig.mockResolvedValue({
    plugin: "llm",
    module: "pallas.product.llm",
    fields: [
      { name: "llm_memory_rag_enabled", kind: "bool", required: false, description: "", env_key: "LLM_MEMORY_RAG_ENABLED", default: true, current: true, label: "回复时参考记忆" },
      { name: "llm_memory_rag_top_k", kind: "int", required: false, description: "每次注入几条", env_key: "LLM_MEMORY_RAG_TOP_K", default: 3, current: 3, label: "记忆检索条数" },
    ],
    llm_ui: {
      strategy_areas: [], strategy_groups: [], media_fields: [], tools_fields: [], hidden_fields: [], field_dependencies: [],
      panels: [{
        id: "memory",
        title: "记忆检索与维护",
        lead: "记忆配置",
        master_field: "llm_memory_rag_enabled",
        master_label: "回复时参考记忆",
        disabled_hint: "",
        save_only_changed: true,
        show_application_feedback: true,
        show_fields_when_master_off: true,
        gateway_group_id: "",
        field_names: ["llm_memory_rag_top_k"],
        groups: [{ id: "retrieve", title: "检索细节", description: "使用语义检索时建议保留关键词匹配。", field_names: ["llm_memory_rag_top_k"] }],
      }],
    },
  });
  memoryApi.putLlmMemoryOpsConfig.mockResolvedValue({
    application: { saved: true, runtime_status: "unknown" },
  });
});
afterEach(cleanup);

it("renders memory metadata and saves through the memory ops endpoint", async () => {
  const user = userEvent.setup();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/ai/memory?view=settings"]}>
        <MemorySettingsTab />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(await screen.findByTestId("embedding-status")).toBeTruthy();
  expect(await screen.findByRole("heading", { name: "记忆检索与维护" })).toBeTruthy();
  const input = await screen.findByRole("spinbutton") as HTMLInputElement;
  await user.clear(input);
  await user.type(input, "5");
  await user.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(memoryApi.putLlmMemoryOpsConfig).toHaveBeenCalledWith({
    llm_memory_rag_top_k: 5,
  }));
  expect(api.fetchCommonConfig).toHaveBeenCalledWith("llm");
});
