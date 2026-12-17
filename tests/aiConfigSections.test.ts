import { describe, expect, it } from "vitest";
import {
  AI_CONFIG_SECTIONS,
  aiConfigSectionMeta,
  aiDialoguePanelFromSearch,
  normalizeAiConfigSection,
  legacyAiConfigPanel,
} from "../src/config/aiConfigSections";

describe("aiConfigSections", () => {
  it("keeps top-level sections with stable ids", () => {
    expect(AI_CONFIG_SECTIONS.map((s) => s.id)).toEqual(["provider", "dialogue", "persona", "budget"]);
    expect(AI_CONFIG_SECTIONS.map((s) => s.label)).toEqual(["模型与提供方", "对话策略", "人格配置", "调用限额"]);
  });

  it("normalizes legacy section aliases", () => {
    expect(normalizeAiConfigSection("strategy")).toBe("dialogue");
    expect(normalizeAiConfigSection("connection")).toBe("media");
    expect(legacyAiConfigPanel("draw")).toBe("draw");
    expect(aiConfigSectionMeta("dialogue").label).toBe("对话策略");
  });

  it("falls back to form when old context-length dialogue panel is requested", () => {
    expect(aiDialoguePanelFromSearch("?panel=budget")).toBe("form");
  });
});
