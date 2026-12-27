import type { LlmTaskStatsHistoryRow, LlmTokenMetricBreakdownRow, LlmTokenMetricsSlice } from "@/api/pallasTypes";
import { imagesFromSlice, type TokenBreakdownDimension, type TokenRow } from "@/utils/aiTaskStats";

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

/** 三个维度同用账本分桶的请求计数，避免把任务完成数与服务商尝试次数混算。 */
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

/** 使用实际记账币种，旧记录只使用其当日声明的币种。 */
function currencyParts(row: LlmTokenMetricBreakdownRow, defaultCurrency?: string): [string, LlmTokenMetricBreakdownRow][] {
  if (row.by_currency) return Object.entries(row.by_currency);
  return [[row.cost_currency ?? defaultCurrency ?? "", row]];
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
      for (const [code, part] of currencyParts(row, currency)) {
        const cost = Number(part.cost_total ?? 0);
        const currentCurrency = String(code).trim().toUpperCase();
        if (Number.isFinite(cost) && cost > 0) {
          const bucket = byCurrency.get(currentCurrency) ?? new Map<string, number>();
          add(bucket, key, cost);
          byCurrency.set(currentCurrency, bucket);
          chargedGroups.add(key);
        } else if (hasUsage(part)) {
          unchargedGroups.add(key);
        }
      }
    }
  }
  return {
    currencies: Array.from(byCurrency, ([currency, bucket]) => ({ currency, rows: values(bucket) }))
      .sort((a, b) => (a.currency || "~").localeCompare(b.currency || "~")),
    groupsWithoutCost: [...unchargedGroups].filter((key) => !chargedGroups.has(key)).length,
  };
}

export type GroupUsageMetric = "token" | "requests" | "cost";

type GroupUsageBucket = {
  groups: Map<string, number>;
  tasks: Map<string, Map<string, number>>;
  unassigned: number;
};

function groupUsageValue(row: LlmTokenMetricBreakdownRow, metric: GroupUsageMetric): number {
  if (metric === "cost") return row.cost_total ?? 0;
  if (metric === "requests") return row.requests ?? 0;
  return row.total_tokens ?? ((row.prompt_tokens ?? 0) + (row.completion_tokens ?? 0));
}

/** 只按账本的实际群号归属；旧版仅有汇总的日期不能推断群号。 */
export function aggregateGroupUsage(
  history: LlmTaskStatsHistoryRow[] | undefined,
  start: string,
  end: string,
  metric: GroupUsageMetric,
) {
  const buckets = new Map<string, GroupUsageBucket>();
  let hasUnsplitHistory = false;
  for (const day of history ?? []) {
    if (!inRange(day, start, end)) continue;
    const tokens = day.ai?.tokens;
    if (!tokens) continue;
    if (tokens.source !== "ledger" || !tokens.by_group) {
      hasUnsplitHistory ||= hasUsage(tokens) || currencyParts(tokens).some(([, part]) => (part.cost_total ?? 0) > 0) ||
        Object.values(tokens.by_task ?? {}).some((row) => hasUsage(row) || (row.cost_total ?? 0) > 0);
      continue;
    }

    const slices = metric === "cost"
      ? currencyParts(tokens).flatMap(([code]) => {
          const currency = billingCurrency(code);
          const slice = selectTokenCurrency(tokens, currency);
          return slice ? [{ currency, slice }] : [];
        })
      : [{ currency: "", slice: tokens }];
    for (const { currency, slice } of slices) {
      const bucket = buckets.get(currency) ?? { groups: new Map(), tasks: new Map(), unassigned: 0 };
      buckets.set(currency, bucket);
      let totalGrouped = 0;
      for (const [groupId, row] of Object.entries(slice.by_group ?? {})) {
        const value = groupUsageValue(row, metric);
        if (!groupId.trim() || !Number.isFinite(value) || value <= 0) continue;
        add(bucket.groups, groupId, value);
        totalGrouped += value;
        const tasks = bucket.tasks.get(groupId) ?? new Map<string, number>();
        bucket.tasks.set(groupId, tasks);
        for (const [key, task] of Object.entries(slice.by_group_task?.[groupId] ?? {})) {
          add(tasks, key, groupUsageValue(task, metric));
        }
      }

      // 请求次数只在账本任务分桶里有，不使用成功/失败的业务计数。
      const total = metric === "requests"
        ? Object.values(slice.by_task ?? {}).reduce((sum, row) => sum + groupUsageValue(row, metric), 0)
        : groupUsageValue(slice, metric);
      if (Number.isFinite(total)) {
        const remainder = total - totalGrouped;
        // 后端账本金额精确到小数点后六位，避免浮点残差显示成一笔费用。
        bucket.unassigned += Math.max(0, metric === "cost" ? Math.round(remainder * 1e6) / 1e6 : remainder);
      }
    }
  }
  return {
    buckets: Array.from(buckets, ([currency, bucket]) => ({
      currency,
      groups: values(bucket.groups),
      tasksByGroup: new Map(Array.from(bucket.tasks, ([key, tasks]) => [key, values(tasks)] as const)),
      unassigned: bucket.unassigned,
    })).filter(({ groups, unassigned }) => groups.length > 0 || unassigned > 0)
      .sort((a, b) => a.currency.localeCompare(b.currency, "zh-CN")),
    hasUnsplitHistory,
  };
}

const UNMARKED_CURRENCY = "币种未标注";

export function billingCurrency(raw: string | null | undefined): string {
  return raw?.trim().toUpperCase() || UNMARKED_CURRENCY;
}

function selectTokenCurrency(tokens: LlmTokenMetricsSlice | undefined, currency: string): LlmTokenMetricsSlice | undefined {
  if (!tokens) return undefined;
  const part = currencyParts(tokens).find(([code]) => billingCurrency(code) === currency)?.[1];
  if (!part) return undefined;
  function selectRows(rows: Record<string, LlmTokenMetricBreakdownRow> | undefined) {
    return Object.fromEntries(Object.entries(rows ?? {}).flatMap(([key, row]) => {
      const selected = currencyParts(row, tokens?.cost_currency).find(([code]) => billingCurrency(code) === currency)?.[1];
      return selected ? [[key, { ...selected, by_currency: undefined, cost_currency: currency === UNMARKED_CURRENCY ? "" : currency }]] : [];
    }));
  }
  return {
    ...tokens,
    ...part,
    prompt_tokens: part.prompt_tokens ?? 0,
    completion_tokens: part.completion_tokens ?? 0,
    total_tokens: part.total_tokens ?? 0,
    by_currency: undefined,
    cost_mixed: false,
    cost_currency: currency === UNMARKED_CURRENCY ? "" : currency,
    by_task: selectRows(tokens.by_task),
    by_provider: selectRows(tokens.by_provider),
    by_model: selectRows(tokens.by_model),
    by_group: tokens.by_group ? selectRows(tokens.by_group) : undefined,
    by_group_task: Object.fromEntries(Object.entries(tokens.by_group_task ?? {}).map(([key, rows]) => [key, selectRows(rows)])),
    by_hour: selectRows(tokens.by_hour),
  };
}

/** 每日 Token 账本可同时有多币种；画画沿用独立的原始币种。 */
export function historyForBillingCurrency(rows: LlmTaskStatsHistoryRow[] | undefined, currency: string) {
  return rows?.map((row) => {
    const ai = row.ai;
    if (!ai) return row;
    return { ...row, ai: {
      ...ai,
      tokens: selectTokenCurrency(ai.tokens, currency),
      images: billingCurrency(ai.images?.cost_currency) === currency ? ai.images : undefined,
    } };
  });
}

/** 区间费用按账本币种保留；未知币种不混入任何已知币种。 */
export function aggregateOverviewCosts(
  history: LlmTaskStatsHistoryRow[] | undefined, start: string, end: string,
): UsageValue[] {
  const byCurrency = new Map<string, number>();
  for (const row of history ?? []) {
    if (!inRange(row, start, end)) continue;
    for (const [currency, tokens] of currencyParts(row.ai?.tokens ?? {})) {
      add(byCurrency, billingCurrency(currency), Number(tokens.cost_total ?? 0));
    }
    const images = imagesFromSlice(row.ai?.images);
    add(byCurrency, billingCurrency(images.costCurrency), images.costTotal);
  }
  return values(byCurrency);
}

const TASK_GROUP_LABELS: Record<string, string> = {
  llm_chat: "对话回复",
  drunk: "对话回复",
  turn_decision: "回复决策",
  memory_session_summary: "会话摘要",
  memory_tool_summary: "工具结果摘要",
  memory_episode: "群记忆摘要",
  memory_extract: "记忆信息提炼",
  memory_ip_knowledge: "作品知识提炼",
  memory_person_facts: "人物信息提炼",
  memory_embedding: "记忆向量化",
  sticker_label: "表情标注",
  sticker_vision: "表情选图",
  affect_refine: "情绪表达",
  "llm.relationship.affinity": "好感度判断",
  "repeater.semantic_style": "接话样本标注（已退役）",
  llm_prompt_preview: "调试预览",
};

function taskPurposeLabel(key: string): string {
  return Object.hasOwn(TASK_GROUP_LABELS, key) ? TASK_GROUP_LABELS[key]! : "其他模型任务";
}

export function groupBilledTokensByTaskPurpose(rows: readonly TokenRow[]): TokenRow[] {
  const grouped = new Map<string, TokenRow>();
  for (const row of rows) {
    const key = taskPurposeLabel(row.key);
    const previous = grouped.get(key);
    grouped.set(key, previous ? {
      key,
      totalTokens: previous.totalTokens + row.totalTokens,
      promptTokens: previous.promptTokens + row.promptTokens,
      completionTokens: previous.completionTokens + row.completionTokens,
      cacheReadTokens: previous.cacheReadTokens + row.cacheReadTokens,
      cacheWriteTokens: previous.cacheWriteTokens + row.cacheWriteTokens,
      costTotal: previous.costTotal + row.costTotal,
    } : { ...row, key });
  }
  return [...grouped.values()].sort((a, b) => b.costTotal - a.costTotal);
}

/** 只合并账本任务键，不把触发来源或工具执行次数算进模型请求。 */
export function groupUsageByTaskPurpose(rows: readonly UsageValue[]): UsageValue[] {
  const bucket = new Map<string, number>();
  for (const { key, value } of rows) {
    const label = taskPurposeLabel(key);
    add(bucket, label, value);
  }
  return values(bucket);
}
