import { describe, expect, it } from "vitest";
import { matchBehaviorRunForAssistantTurn } from "./aiHistorySessionMatch";
import type { LlmHistoryTurn, LlmHistoryBehaviorRun } from "@/api/pallasTypes";
const turn = { role: "assistant", content: "好", created_at: 123 } as LlmHistoryTurn;
const run = (request_id: string, reply_text: string, user_text: string, created_at: number) =>
  ({ request_id, reply_text, user_text, created_at } as LlmHistoryBehaviorRun);
describe("会话工具轨迹匹配", () => {
  it("does not attach an unrelated trace just because timestamps match", () => {
    expect(matchBehaviorRunForAssistantTurn(turn, "消息", [run("a", "其他回复", "消息", 123)], new Set())).toBeNull();
  });
  it("leaves ambiguous repeated responses unlinked", () => {
    expect(matchBehaviorRunForAssistantTurn(turn, "消息", [run("a", "好", "消息", 120), run("b", "好", "消息", 121)], new Set())).toBeNull();
  });
  it("chooses a unique matching timestamp and context and consumes it once", () => {
    const a = run("a", "好", "消息", 123), b = run("b", "好", "不同消息", 123);
    const consumed = new Set<string>();
    expect(matchBehaviorRunForAssistantTurn(turn, "消息", [a, b], consumed)).toEqual(a);
    expect(matchBehaviorRunForAssistantTurn(turn, "消息", [a, b], consumed)).toBeNull();
  });
});
