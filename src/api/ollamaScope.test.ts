import { beforeEach, describe, expect, it, vi } from "vitest";
import * as legacyApi from "./console";
import * as consoleApi from "./consoleApi";

const transport = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }));
vi.mock("./http", () => ({
  DB_BACKUP_TIMEOUT_MS: 10, DB_HEAVY_READ_TIMEOUT_MS: 20,
  axiosErrorDetail: (error: unknown) => String(error),
  http: { ...transport, patch: vi.fn(), delete: vi.fn() },
}));

function envelope(data: object) {
  return { data: { ok: true, data } };
}

describe.each([["legacy surface", legacyApi], ["OpenAPI surface", consoleApi]] as const)("%s scoped Ollama", (_name, api) => {
  beforeEach(() => vi.resetAllMocks());

  it("binds each mutation to selected saved ID and verifies the response", async () => {
    const provider_id = "local-b";
    transport.get.mockResolvedValue(envelope({ provider_id }));
    transport.post.mockResolvedValue(envelope({ provider_id, model: "qwen" }));
    transport.put.mockResolvedValue(envelope({ provider_id, llm_model: "qwen" }));
    await api.postLlmModelAdminSwitch("qwen", false, provider_id);
    await api.postLlmModelAdminNumGpu(4, provider_id);
    await api.postLlmModelAdminReload(provider_id);
    await api.postLlmModelAdminUnload(provider_id);
    const config = { llm_model: "qwen", local_multi_model_enabled: false, moe_models: { simple: "", medium: "", complex: "", vision: "" }, task_models: { llm_chat: "", drunk: "", affect_refine: "", turn_decision: "" }, env_file: "" };
    await api.putLlmLocalRoutingConfig(config, provider_id);
    expect(transport.post.mock.calls.map(([path, body, options]) => [path, body, options.params])).toEqual([
      ["/common-config/llm/model-admin/switch", { model: "qwen", pull: false }, { provider_id }],
      ["/common-config/llm/model-admin/num-gpu", { num_gpu: 4 }, { provider_id }],
      ["/common-config/llm/model-admin/reload", {}, { provider_id }],
      ["/common-config/llm/model-admin/unload", {}, { provider_id }],
    ]);
    expect(transport.put).toHaveBeenCalledWith("/common-config/llm/local-routing", config, expect.objectContaining({ params: { provider_id } }));
    expect(transport.get.mock.calls.every(([, options]) => options.params.provider_id === provider_id)).toBe(true);
  });

  it("does not write to an older or misrouted Bot", async () => {
    transport.get.mockResolvedValue(envelope({ model: "legacy" }));
    await expect(api.postLlmModelAdminSwitch("qwen", true, "local-b")).rejects.toThrow("未确认");
    await expect(api.putLlmLocalRoutingConfig({ llm_model: "qwen", local_multi_model_enabled: false, moe_models: { simple: "", medium: "", complex: "", vision: "" }, task_models: { llm_chat: "", drunk: "", affect_refine: "", turn_decision: "" }, env_file: "" }, "local-b")).rejects.toThrow("未确认");
    expect(transport.post).not.toHaveBeenCalled();
    expect(transport.put).not.toHaveBeenCalled();
    transport.get.mockResolvedValue(envelope({ provider_id: "local-a" }));
    await expect(api.fetchLlmModelAdminStatus("local-b")).rejects.toThrow("未确认");
  });

  it("never falls back to an unscoped endpoint when scoped switch fails", async () => {
    transport.get.mockResolvedValue(envelope({ provider_id: "local-b" }));
    transport.post.mockRejectedValue({ isAxiosError: true, response: { status: 404 } });
    await expect(api.postLlmModelAdminSwitch("qwen", true, "local-b")).rejects.toBeTruthy();
    expect(transport.post).toHaveBeenCalledTimes(1);
    expect(transport.put).not.toHaveBeenCalled();
  });
});
