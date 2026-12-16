import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import {
  fetchLlmPersonaGroupStyle,
  fetchLlmPersonaSemanticStyleExamples,
  fetchLlmPersonaSemanticStyleGroups,
} from "@/api/fullConsole";
import type {
  SemanticStyleGroupLearningData,
} from "@/api/pallasTypes";
import StateBlock from "@/components/StateBlock";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { groupExpressionView } from "@/utils/groupExpressionModel";
import { sceneOptions } from "../SceneDialogueExamplesCard";
import { ExpressionSampleActions, ExpressionSampleFacts, ExpressionSampleKind, useExpressionSampleActions } from "./ExpressionSampleActions";

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function fmtTime(unix: unknown): string {
  const n = Number(unix);
  if (!Number.isFinite(n) || n <= 0) return "—";
  return new Date(n * 1000).toLocaleString();
}

function sceneLabel(scene: string | undefined): string {
  const value = String(scene || "group_chat");
  if (value === "group_chat") return "群聊";
  return String(sceneOptions.find((option) => option.value === value)?.label ?? value);
}

function groupScopeKey(item: SemanticStyleGroupLearningData): string {
  return `${item.bot_id}:${item.group_id}:${item.scene ?? "group_chat"}`;
}

function useDebouncedValue<T>(value: T, delayMs = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

function PairLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-baseline gap-2 text-sm">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 truncate text-pallas-foreground/90" title={value}>
        {value}
      </span>
    </div>
  );
}

function BehaviorPatterns({ item }: { item: SemanticStyleGroupLearningData }) {
  const patterns = item.behavior_patterns ?? [];
  const continuations = item.continuation_patterns ?? [];
  if (!patterns.length && !continuations.length) {
    return <p className="text-xs text-muted-foreground">暂无已聚合的行为模式。</p>;
  }
  return (
    <div className="space-y-2">
      {patterns.map((pattern, index) => (
        <div
          key={`${pattern.interaction_action}-${pattern.semantic_relation}-${pattern.form}-${pattern.intensity}-${index}`}
          className="rounded-pallas-md border bg-pallas-muted/10 p-2.5 text-xs"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground">{pattern.interaction_action}</span>
            <span className="text-xs text-muted-foreground">{pattern.semantic_relation}</span>
            <span className="text-xs text-muted-foreground">{pattern.form}</span>
            <span className="text-xs text-muted-foreground">强度 {pattern.intensity}</span>
            <span className="ml-auto tabular-nums text-muted-foreground">×{num(pattern.count)}</span>
          </div>
          <div className="mt-1.5">
            {pattern.injectable ? (
              <span className="text-xs text-muted-foreground">可注入</span>
            ) : (
              <span className="text-muted-foreground">未达注入门槛</span>
            )}
          </div>
          {pattern.representative_triggers?.length ? (
            <p className="mt-1.5 break-words text-muted-foreground">
              代表前句：{pattern.representative_triggers.join(" / ")}
            </p>
          ) : null}
        </div>
      ))}
      {continuations.map((pattern, index) => (
        <div
          key={`continuation-${pattern.semantic_relation}-${pattern.form}-${pattern.intensity}-${index}`}
          className="rounded-pallas-md border bg-pallas-muted/10 p-2.5 text-xs"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground">续句</span>
            <span className="text-xs text-muted-foreground">{pattern.semantic_relation}</span>
            <span className="text-xs text-muted-foreground">{pattern.form}</span>
            <span className="text-xs text-muted-foreground">强度 {pattern.intensity}</span>
            <span className="ml-auto tabular-nums text-muted-foreground">×{num(pattern.count)}</span>
          </div>
          <div className="mt-1.5">
            {pattern.injectable ? (
              <span className="text-xs text-muted-foreground">可注入</span>
            ) : (
              <span className="text-muted-foreground">未达注入门槛</span>
            )}
          </div>
          {pattern.representative_triggers?.length ? (
            <p className="mt-1.5 break-words text-muted-foreground">
              代表前句：{pattern.representative_triggers.join(" / ")}
            </p>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export default function GroupExpressionLearningCard() {
  const actionsForSamples = useExpressionSampleActions();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const groupsQuery = useQuery({
    queryKey: ["llm-persona-semantic-style-groups", debouncedSearch],
    queryFn: () => fetchLlmPersonaSemanticStyleGroups({ query: debouncedSearch, limit: 100 }),
  });
  const groups = groupsQuery.data?.items ?? [];
  const selected = groups.find((item) => groupScopeKey(item) === selectedKey) ?? null;
  const selectedScene = selected?.scene ?? "group_chat";

  const examplesQuery = useQuery({
    queryKey: [
      "llm-persona-semantic-style-examples",
      selected?.bot_id,
      selected?.group_id,
      selectedScene,
      "learning",
    ],
    enabled: Boolean(selected),
    queryFn: () =>
      fetchLlmPersonaSemanticStyleExamples({
        botId: selected!.bot_id,
        groupId: selected!.group_id,
        scene: selectedScene,
        limit: 50,
      }),
  });
  const groupStyleQuery = useQuery({
    queryKey: ["llm-persona-group-style", selected?.bot_id, selected?.group_id, "learning"],
    enabled: Boolean(selected),
    queryFn: () => fetchLlmPersonaGroupStyle({ botId: selected!.bot_id, groupId: selected!.group_id }),
  });

  const allExamples = examplesQuery.data?.items ?? [];
  const needle = debouncedSearch.trim().toLowerCase();
  const matchedExamples = needle
    ? allExamples.filter((item) =>
        `${item.trigger_text ?? ""} ${item.reply_text ?? ""}`.toLowerCase().includes(needle),
      )
    : allExamples;
  const visibleExamples = needle && matchedExamples.length ? matchedExamples : allExamples;
  const styleView = groupStyleQuery.data ? groupExpressionView(groupStyleQuery.data) : null;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="text-base">群表达学习</CardTitle>
          <span className="text-xs text-muted-foreground">{groupsQuery.data ? `${num(groupsQuery.data.total)} 个群` : "跨群"}</span>
        </div>
        <CardDescription>
          浏览各群已学到的表达策略、回复习惯与语义样本，可按群号、前句或接话搜索；单条样本支持编辑和删除。
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="搜索群号、Bot、前句/接话或策略"
            aria-label="搜索群表达学习记录"
            className="pl-8"
          />
        </div>
        <StateBlock
          loading={groupsQuery.isLoading}
          error={groupsQuery.error}
          empty={!groups.length}
          emptyText={
            debouncedSearch.trim()
              ? "没有匹配的群表达学习记录，换个关键词试试。"
              : "暂未学到任何群表达样本。"
          }
        >
          <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)]">
            <div className="space-y-2 lg:max-h-[38rem] lg:overflow-y-auto lg:pr-1" role="group" aria-label="群表达学习列表">
              {groups.map((item) => {
                const key = groupScopeKey(item);
                const active = key === selectedKey;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedKey(key)}
                    className={`console-control w-full min-w-0 rounded-pallas-md border p-3 text-left transition-colors ${
                      active
                        ? "border-primary bg-primary/10"
                        : "bg-pallas-muted/10 hover:bg-pallas-muted/20"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium">群 {item.group_id}</span>
                      <span className="text-xs text-muted-foreground">样例 {num(item.sample_count)}</span>
                    </div>
                    <div className="mt-1 break-words text-xs text-muted-foreground">
                      Bot {item.bot_id} · {sceneLabel(item.scene)} · 更新 {fmtTime(item.updated_at)}
                    </div>
                    <div className="ai-growth-meta mt-2">
                      <span className="text-xs text-muted-foreground">直接对 {num(item.direct_pair_count)}</span>
                      <span className="text-xs text-muted-foreground">策略 {item.behavior_strategies?.length ?? 0}</span>
                      <span className="text-xs text-muted-foreground">模式 {(item.behavior_patterns?.length ?? 0) + (item.continuation_patterns?.length ?? 0)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="min-w-0">
              {selected ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-medium">群 {selected.group_id} · Bot {selected.bot_id}</h4>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {sceneLabel(selected.scene)} · 更新于 {fmtTime(selected.updated_at)}
                      </p>
                    </div>
                    <span className="text-xs text-muted-foreground">{sceneLabel(selected.scene)}</span>
                  </div>

                  {selected.style_anchor ? (
                    <p className="rounded-pallas-md border bg-pallas-muted/10 p-3 text-sm leading-6">
                      {selected.style_anchor}
                    </p>
                  ) : null}

                  <section className="space-y-2" aria-label="接话策略">
                    <h5 className="text-sm font-medium">接话策略</h5>
                    {selected.behavior_strategies?.length ? (
                      <div className="grid gap-2">
                        {selected.behavior_strategies.map((strategy, index) => (
                          <div
                            key={`${strategy.scene}-${strategy.action}-${index}`}
                            className="rounded-pallas-md border bg-pallas-muted/10 p-2.5 text-xs leading-5"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              {strategy.scene ? <span className="text-xs text-muted-foreground">{strategy.scene}</span> : null}
                              {strategy.learning_type === "self_reflection" ? (
                                <span className="text-xs text-muted-foreground">接话复盘</span>
                              ) : (
                                <span className="text-xs text-muted-foreground">真人接话</span>
                              )}
                              <span className="ml-auto tabular-nums text-muted-foreground">×{num(strategy.count)}</span>
                            </div>
                            <p className="mt-1.5 break-words">
                              {strategy.action}
                              {strategy.outcome ? `，结果：${strategy.outcome}` : ""}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">暂无抽象接话策略。</p>
                    )}
                  </section>

                  <section className="space-y-2" aria-label="行为模式">
                    <h5 className="text-sm font-medium">行为模式</h5>
                    <BehaviorPatterns item={selected} />
                  </section>

                  <section className="space-y-2 border-t pt-3" aria-label="回复习惯画像">
                    <h5 className="text-sm font-medium">回复习惯画像</h5>
                    <StateBlock
                      loading={groupStyleQuery.isLoading}
                      error={groupStyleQuery.error}
                      empty={!styleView}
                      emptyText="该群暂无回复习惯画像。"
                    >
                      {styleView ? (
                        <div className="space-y-2">
                          <div className="rounded-pallas-md border bg-pallas-muted/20 p-3 text-sm leading-6">
                            <p>
                              当前群的回复倾向<strong>{styleView.summary.length}</strong>，{styleView.summary.rhythm}；
                              {styleView.summary.sample}。
                            </p>
                            {styleView.lowSample ? (
                              <p className="mt-1 text-xs text-muted-foreground">样本较少，画像仅供参考。</p>
                            ) : null}
                          </div>
                          <details className="rounded-pallas-md border px-3 py-2 text-sm">
                            <summary className="cursor-pointer select-none font-medium">查看回复画像依据</summary>
                            <p className="mt-2 text-xs text-muted-foreground">
                              统计窗口：近 {styleView.meta.windowHours} · 更新于 {styleView.meta.updatedAt}
                            </p>
                            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                              <div className="space-y-1">
                                {styleView.sampleGroup.map(([label, value]) => (
                                  <PairLine key={label} label={label} value={value} />
                                ))}
                              </div>
                              <div className="space-y-1">
                                {styleView.replyShape.map(([label, value]) => (
                                  <PairLine key={label} label={label} value={value} />
                                ))}
                              </div>
                            </div>
                          </details>
                        </div>
                      ) : null}
                    </StateBlock>
                  </section>

                  <section className="space-y-2 border-t pt-3" aria-label="表达样本">
                    <div className="flex flex-wrap items-center gap-2">
                      <h5 className="text-sm font-medium">表达样本</h5>
                      <span className="text-xs text-muted-foreground">{visibleExamples.length} 条</span>
                      {needle && matchedExamples.length ? (
                        <span className="text-xs text-muted-foreground">
                          匹配 {matchedExamples.length} / {allExamples.length}
                        </span>
                      ) : null}
                    </div>
                    <StateBlock
                      loading={examplesQuery.isLoading}
                      error={examplesQuery.error}
                      empty={!visibleExamples.length}
                      emptyText="该群暂无已标注的表达样本。"
                    >
                      <div className="space-y-2">
                        {visibleExamples.map((item) => {
                          const strategy = item.behavior_strategy;
                          return (
                            <article
                              key={item.example_id}
                              className="min-w-0 rounded-pallas-md border bg-pallas-muted/10 p-3"
                            >
                              <div className="ai-growth-meta">
                                <ExpressionSampleKind item={item} />
                                <span className="tabular-nums">{fmtTime(item.created_at)}</span>
                                <div className="ml-auto">
                                  <ExpressionSampleActions item={item} actions={actionsForSamples}
                                    scope={{ botId: selected.bot_id, groupId: selected.group_id, scene: selectedScene }} />
                                </div>
                              </div>
                              <div className="mt-2 grid gap-2 text-sm">
                                <div className="min-w-0">
                                  <span className="mr-2 text-xs text-muted-foreground">前句</span>
                                  <span className="break-words">{item.trigger_text}</span>
                                </div>
                                <div className="min-w-0">
                                  <span className="mr-2 text-xs text-muted-foreground">接话</span>
                                  <span className="break-words font-medium text-pallas-foreground">
                                    {item.reply_text}
                                  </span>
                                </div>
                              </div>
                              <ExpressionSampleFacts item={item} />
                              {strategy ? (
                                <div className="mt-2 break-words border-t pt-2 text-xs leading-5 text-muted-foreground">
                                  <span className="mr-2 font-medium text-pallas-foreground/80">策略</span>
                                  {strategy.scene ? <span>{strategy.scene}</span> : null}
                                  {strategy.action ? <span>：{strategy.action}</span> : null}
                                  {strategy.outcome ? <span>，结果：{strategy.outcome}</span> : null}
                                </div>
                              ) : null}
                            </article>
                          );
                        })}
                      </div>
                    </StateBlock>
                  </section>
                </div>
              ) : (
                <p className="rounded-pallas-md border border-dashed p-4 text-sm text-muted-foreground">
                  选择左侧群，查看已学到的表达策略、回复习惯与语义样本。
                </p>
              )}
            </div>
          </div>
        </StateBlock>
      </CardContent>

      {actionsForSamples.dialogs}
    </Card>
  );
}
