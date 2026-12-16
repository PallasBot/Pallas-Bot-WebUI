import type { LlmTaskStatsHistoryRow, LlmTokenMetricBreakdownRow } from "@/api/pallasTypes";
import type { TokenBreakdownDimension } from "@/utils/aiTaskStats";

export type UsageValue = { key: string; value: number };
export type UsageCurrency = { currency: string; rows: UsageValue[] };

function inRange(row: LlmTaskStatsHistoryRow, start: string, end: string): boolean {
  const date = String(row.date || "").slice(0, 10);
  return Boolean(date && date >= start && date <= end);
}

function add(bucket: Map<string, number>, rawKey: string, value: number) {
  const key = rawKey.trim();
  if (key && Number.isFinite(value) && value > 0) {
    bucket.set(key, (bucket.get(key) ?? 0) + value);
  }
}

function values(bucket: Map<string, number>): UsageValue[] {
  return Array.from(bucket, ([key, value]) => ({ key, value }))
    .sort((a, b) => b.value - a.value || a.key.localeCompare(b.key, "zh-CN"));
}

/** 三个维度同用账本分桶的请求计数，避免把任务完成数与提供方尝试次数混算。 */
export function aggregateUsageRequests(
  history: LlmTaskStatsHistoryRow[] | undefined,
  start: string,
  end: string,
  dimension: TokenBreakdownDimension,
): UsageValue[] {
  const bucket = new Map<string, number>();
  for (const day of history ?? []) {
    if (!inRange(day, start, end)) continue;
    for (const [key, row] of Object.entries(day.ai?.tokens?.[dimension] ?? {})) {
      add(bucket, key, Number(row?.requests ?? 0));
    }
  }
  return values(bucket);
}

function hasUsage(row: LlmTokenMetricBreakdownRow): boolean {
  return [row.total_tokens, row.prompt_tokens, row.completion_tokens, row.cache_read_tokens, row.cache_write_tokens, row.requests]
    .some((value) => Number(value) > 0);
}

export function aggregateUsageCost(
  history: LlmTaskStatsHistoryRow[] | undefined,
  start: string,
  end: string,
  dimension: TokenBreakdownDimension,
): { currencies: UsageCurrency[]; groupsWithoutCost: number } {
  const byCurrency = new Map<string, Map<string, number>>();
  const unchargedGroups = new Set<string>();
  const chargedGroups = new Set<string>();
  for (const day of history ?? []) {
    if (!inRange(day, start, end)) continue;
    const tokens = day.ai?.tokens;
    const currency = String(tokens?.cost_currency ?? "").trim().toUpperCase();
    for (const [rawKey, row] of Object.entries(tokens?.[dimension] ?? {})) {
      const key = rawKey.trim();
      if (!key || !row) continue;
      const cost = Number(row.cost_total ?? 0);
      if (Number.isFinite(cost) && cost > 0) {
        const bucket = byCurrency.get(currency) ?? new Map<string, number>();
        add(bucket, key, cost);
        byCurrency.set(currency, bucket);
        chargedGroups.add(key);
      } else if (hasUsage(row)) {
        unchargedGroups.add(key);
      }
    }
  }
  return {
    currencies: Array.from(byCurrency, ([currency, bucket]) => ({ currency, rows: values(bucket) }))
      .sort((a, b) => (a.currency || "~").localeCompare(b.currency || "~")),
    groupsWithoutCost: [...unchargedGroups].filter((key) => !chargedGroups.has(key)).length,
  };
}

const TASK_GROUP_LABELS: Record<string, string> = {
  llm_chat: "对话回复",
  drunk: "对话回复",
  turn_decision: "回复决策",
  memory_session_summary: "会话摘要",
  memory_tool_summary: "工具结果摘要",
  memory_episode: "记忆与知识",
  memory_extract: "记忆与知识",
  memory_ip_knowledge: "记忆与知识",
  memory_person_facts: "记忆与知识",
  memory_embedding: "记忆与知识",
  sticker_label: "表情与视觉",
  sticker_vision: "表情与视觉",
  affect_refine: "风格与人物",
  "llm.relationship.affinity": "风格与人物",
  "repeater.semantic_style": "风格与人物",
  llm_prompt_preview: "调试预览",
};

/** 只合并账本任务键，不把触发来源或工具执行次数算进模型请求。 */
export function groupUsageByTaskPurpose(rows: readonly UsageValue[]): UsageValue[] {
  const bucket = new Map<string, number>();
  for (const { key, value } of rows) {
    const label = Object.hasOwn(TASK_GROUP_LABELS, key) ? TASK_GROUP_LABELS[key]! : "其他模型任务";
    add(bucket, label, value);
  }
  return values(bucket);
}
