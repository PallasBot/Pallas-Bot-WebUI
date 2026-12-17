import { expect, it } from "vitest";
import { fieldDisplayTitle } from "./configFieldDisplay";

it("uses the API label and falls back to the field name", () => {
  const field = { name: "llm_speak_followup_enabled", kind: "bool" as const, default: false, current: false, required: false, description: "", env_key: "LLM_SPEAK_FOLLOWUP_ENABLED" };
  expect(fieldDisplayTitle(field)).toBe("llm_speak_followup_enabled");
  expect(fieldDisplayTitle({ ...field, label: "被点名后允许继续对话" })).toBe("被点名后允许继续对话");
});
