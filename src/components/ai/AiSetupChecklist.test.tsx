import { expect, it } from "vitest";
import type { PluginConfigField } from "@/api/console";
import { buildAiSetupChecklist } from "./AiSetupChecklist";

function field(name: string, current: unknown): PluginConfigField {
  return { name, kind: "string", required: false, description: "", env_key: name.toUpperCase(), default: false, current };
}

it("reports missing provider, routing, chat and memory setup with actions", () => {
  const items = buildAiSetupChecklist({ fields: {}, providers: undefined, embedding: undefined });
  const byId = Object.fromEntries(items.map((item) => [item.id, item]));
  expect(byId.provider.status).toBe("error");
  expect(byId.routing.status).toBe("warn");
  expect(byId.chat.status).toBe("warn");
  expect(byId.memory.status).toBe("warn");
  expect(byId.memory.to).toBe("/ai/memory?view=settings");
  expect(byId.provider.to).toBe("/ai/config/provider");
});

it("marks configured provider, routing, chat, semantic memory and search as ready", () => {
  const items = buildAiSetupChecklist({
    fields: {
      llm_chat_enabled: field("llm_chat_enabled", true),
      llm_memory_rag_enabled: field("llm_memory_rag_enabled", true),
      llm_tools_enabled: field("llm_tools_enabled", true),
      deepseek_search_api_key: field("deepseek_search_api_key", "secret"),
    },
    providers: {
      providers: [{ id: "p1", enabled: true, default_model: "demo" }],
      routing: { tasks: { chat: "p1::demo" }, chain_fallback: [] },
    } as never,
    embedding: { semantic_available: true, embedding_fallback: false } as never,
  });
  expect(items.every((item) => item.status === "ok")).toBe(true);
});
