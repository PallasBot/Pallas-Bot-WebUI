import { describe, expect, it } from "vitest";
import type { LlmUiDependency } from "@/api/console";
import { llmFieldState } from "./llmFieldDependencies";

const dependencies: LlmUiDependency[] = [
  {
    field: "llm_reply_typo_rate",
    depends_on: { llm_reply_postprocess_enabled: "true", llm_reply_typo_enabled: "true" },
    effect: "disable",
  },
  { field: "llm_example_hidden", depends_on: { llm_reply_postprocess_enabled: "true" }, effect: "hide" },
];

describe("llmFieldState", () => {
  it("requires all dependency flags", () => {
    expect(llmFieldState("llm_reply_typo_rate", { llm_reply_postprocess_enabled: "true" }, dependencies)).toEqual({
      disabled: true,
      hidden: false,
    });
    expect(llmFieldState(
      "llm_reply_typo_rate",
      { llm_reply_postprocess_enabled: "true", llm_reply_typo_enabled: "false" },
      dependencies,
    )).toEqual({ disabled: true, hidden: false });
    expect(llmFieldState(
      "llm_reply_typo_rate",
      { llm_reply_postprocess_enabled: "true", llm_reply_typo_enabled: "true" },
      dependencies,
    )).toEqual({ disabled: false, hidden: false });
  });

  it("supports hide effect and leave independent fields untouched", () => {
    expect(llmFieldState("llm_example_hidden", {}, dependencies)).toEqual({ disabled: false, hidden: true });
    expect(llmFieldState("llm_chat_enabled", {}, dependencies)).toEqual({ disabled: false, hidden: false });
  });
});
