import { useCallback, useMemo, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import type { AiConfigSaveState } from "@/components/ai/aiConfigSaveState";
import { useRegisterAiConfigChrome } from "@/components/ai/AiConfigChromeContext";
import AiConfigSectionCard from "@/components/ai/AiConfigSectionCard";
import { LLM_DAILY_BUDGET_DETAIL_KEYS } from "@/config/configFieldLabels";
import AiChatBudgetUsage from "./AiChatBudgetUsage";
import AiLlmFieldPanel from "@/pages/ai/sections/AiLlmFieldPanel";
import { Button } from "@/components/ui/button";

const LIMIT_GROUPS = [
  { id: "chat", title: "智能对话", description: "分别限制每天的对话模型调用次数和总 Token（输入 + 输出）。任一项达到上限后，当天不再开启新的智能对话。填 0 不限。", fields: ["llm_chat_daily_calls_limit", "llm_chat_daily_tokens_limit"], summary: <AiChatBudgetUsage /> },
  { id: "memory", title: "记忆与知识", description: "分别限制事件摘要、知识提炼和关系图谱抽取。填 0 不限；是否运行仍由对应功能开关决定。", fields: ["llm_memory_auto_episode_daily_budget", "llm_memory_auto_ip_daily_budget", "llm_memory_graph_extract_daily_budget"] },
  { id: "learning", title: "表达与关系学习", description: "限制表达样本标注和模型判定好感度的每日次数。填 0 不限。", fields: ["llm_semantic_style_realtime_daily_limit", "llm_relationship_affinity_llm_daily_limit"] },
  { id: "sticker", title: "表情图标注", description: "新图实时标注、历史图补标分别计数。这里填 0 会关闭对应标注，不是不限制。", fields: ["llm_sticker_label_realtime_daily_limit", "llm_sticker_label_backfill_daily_limit"] },
  { id: "context", title: "单次输入长度", description: "限制一次对话附带的记忆、群聊记录等上下文字符数。填 0 不限。它不是每日 Token 上限，也不改变模型本身的上下文容量。", fields: ["llm_chat_char_budget"] },
] as const;

export default function AiConfigBudgetSection() {
  const [saveState, setSaveState] = useState<AiConfigSaveState | null>(null);
  const onSaveState = useCallback((state: AiConfigSaveState | null) => {
    setSaveState((prev) => {
      if (state == null) return null;
      if (
        prev &&
        prev.dirty === state.dirty &&
        prev.saving === state.saving &&
        prev.save === state.save
      ) {
        return prev;
      }
      return state;
    });
  }, []);

  const chromeTrailing = useMemo(
    () => (
      <Button
        type="button"
        size="sm"
        className="shrink-0"
        disabled={!saveState?.dirty || Boolean(saveState?.saving)}
        onClick={() => saveState?.save()}
      >
        {saveState?.saving ? "保存中…" : "保存调用限额"}
      </Button>
    ),
    [saveState],
  );

  useRegisterAiConfigChrome({ trailing: chromeTrailing });

  return (
    <AiConfigSectionCard>
      <AiLlmFieldPanel
        icon={SlidersHorizontal}
        title="限额规则"
        lead="按任务设置每日用量上限，另设单次上下文长度。这里不设金额上限。"
        detailKeys={LLM_DAILY_BUDGET_DETAIL_KEYS}
        fieldGroups={LIMIT_GROUPS}
        fieldCopy={{
          llm_chat_daily_tokens_limit: {
            label: "每日总 Token 上限",
            description: "按智能对话已计入的输入和输出 Token 合计。填 0 不限；达到上限后不再开启新的智能对话。",
          },
        }}
        fieldGroupLayout="grid"
        saveOnlyChanged
        showApplicationFeedback
        savedMessage="调用限额已保存"
        inlineSave={false}
        onSaveState={onSaveState}
      />
    </AiConfigSectionCard>
  );
}
