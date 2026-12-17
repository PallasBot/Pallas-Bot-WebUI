// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import AiEmbeddingStatusCard from "./AiEmbeddingStatusCard";

const api = vi.hoisted(() => ({
  status: vi.fn(),
  probe: vi.fn(),
  setup: vi.fn(),
  backfill: vi.fn(),
}));
vi.mock("@/api/consoleApi", () => ({
  fetchLlmEmbeddingStatus: api.status,
  postLlmEmbeddingProbe: api.probe,
  prepareLocalEmbedding: api.setup,
  postLlmEmbeddingBackfill: api.backfill,
}));
// These selectors already have their own coverage. Scope here is set through the real route.
vi.mock("@/components/ai/AiGovernanceScopeFields", () => ({ default: () => null }));

function setup(search: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/ai/config/dialogue?panel=memory&scene=group_chat${search}`]}>
        <AiGovernanceScope><AiEmbeddingStatusCard /></AiGovernanceScope>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

describe("memory embedding backfill scope", () => {
  afterEach(cleanup);
  beforeEach(() => {
    vi.clearAllMocks();
    api.status.mockResolvedValue({
      embedding_provider: "openai", semantic_available: true,
      endpoint_configured: true, endpoint_provider_id: "embedding-prod",
    });
    api.backfill.mockResolvedValue({ available: true, updated: 32, remaining: 4 });
  });

  it("shows the local model preparation step without Redis setup", async () => {
    api.status.mockResolvedValue({ embedding_provider: "local", local_dependency_ready: true,
      embed_aux_running: true, local_stage: "preparing", semantic_available: false });
    setup("");
    expect(await screen.findByText(/正在准备本地模型/)).not.toBeNull();
    expect(screen.queryByText(/Redis/)).toBeNull();
  });

  it("shows installation progress without requiring terminal commands", async () => {
    api.status.mockResolvedValue({ embedding_provider: "local", local_dependency_ready: false,
      local_stage: "installing", semantic_available: false });
    setup("");
    expect(await screen.findByText(/正在安装本地检索组件/)).not.toBeNull();
    expect(screen.queryByText(/uv sync/)).toBeNull();
    expect(screen.queryByRole("button", { name: "测试检索" })).toBeNull();
  });

  it("retries failed installation without sending model or command arguments", async () => {
    api.status.mockResolvedValue({ embedding_provider: "local", local_stage: "setup_failed", setup_error: "安装失败" });
    api.setup.mockResolvedValue({ embedding_provider: "local", local_stage: "starting" });
    const user = setup("");
    await user.click(await screen.findByRole("button", { name: "重新启动检索服务" }));
    expect(api.setup).toHaveBeenCalledExactlyOnceWith();
    expect(await screen.findByText("正在启动本地检索服务")).not.toBeNull();
  });

  it("requires a valid group and Bot before allowing backfill", async () => {
    setup("&bot=100&group=0");
    expect(await screen.findByText("语义检索已配置")).not.toBeNull();
    expect((screen.getByRole("button", { name: "回填所选群" }) as HTMLButtonElement).disabled).toBe(true);
    expect(api.backfill).not.toHaveBeenCalled();
  });

  it("discloses remote use and only sends the confirmed scope", async () => {
    const user = setup("&bot=100&group=200");
    expect(await screen.findByText("语义检索已配置")).not.toBeNull();
    const start = screen.getByRole("button", { name: "回填所选群" });
    await user.click(start);
    let dialog = screen.getByRole("alertdialog");
    expect(dialog.textContent).toContain("Bot 100 · 群 200");
    expect(dialog.textContent).toContain("记忆内容发往远程向量服务（embedding-prod）");
    expect(api.backfill).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "取消" }));
    expect(api.backfill).not.toHaveBeenCalled();
    await user.click(start);
    dialog = screen.getByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "开始回填" }));
    await waitFor(() => expect(api.backfill).toHaveBeenCalledExactlyOnceWith({
      botId: 100, groupId: 200, limit: 32, batchSize: 32,
    }));
    expect(await screen.findByText("本批已回填 32 条，剩余 4 条。")).not.toBeNull();
    expect((screen.getByRole("button", { name: "回填下一批" }) as HTMLButtonElement).disabled).toBe(false);
  });
});
