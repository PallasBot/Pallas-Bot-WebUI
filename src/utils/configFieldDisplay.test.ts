import { expect, it } from "vitest";
import { fieldDisplayTitle } from "./configFieldDisplay";

it("updates known legacy schema copy without replacing a plugin's own label", () => {
  const field = { name: "llm_speak_followup_enabled", kind: "bool" as const, default: false, current: false, required: false, description: "", env_key: "LLM_SPEAK_FOLLOWUP_ENABLED" };
  expect(fieldDisplayTitle(field)).toBe("被点名后允许继续对话");
  expect(fieldDisplayTitle({ ...field, label: "硬触发后续聊软窗" })).toBe("被点名后允许继续对话");
  expect(fieldDisplayTitle({ ...field, label: "自定义续聊开关" })).toBe("自定义续聊开关");
});
