import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Search } from "lucide-react";
import {
  fetchLlmPersonaGroupStyle,
  fetchLlmPersonaSemanticStyleExamples,
  fetchLlmPersonaSemanticStyleGroups,
} from "@/api/fullConsole";
import type {
  SemanticStyleGroupLearningData,
} from "@/api/pallasTypes";
import { Button } from "@/components/ui/button";
import StateBlock from "@/components/StateBlock";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { groupExpressionView } from "@/utils/groupExpressionModel";
import { sceneOptions } from "../SceneDialogueExamplesCard";
import { useExpressionSampleActions } from "./ExpressionSampleActions";
import ExpressionSampleList from "./ExpressionSampleList";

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
              <span className="text-xs text-muted-foreground">可供回复参考</span>
            ) : (
              <span className="text-muted-foreground">暂不供回复参考</span>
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
              <span className="text-xs text-muted-foreground">可供回复参考</span>
            ) : (
              <span className="text-muted-foreground">暂不供回复参考</span>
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
  const debouncedSearch = useDebouncedValue(search.trim());
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selectedButton = useRef<HTMLButtonElement | null>(null);
  const backButton = useRef<HTMLButtonElement | null>(null);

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
  const profile = groupStyleQuery.data;
  const styleView = profile?.aggregate && profile.reply_shape && profile.examples_summary ? groupExpressionView(profile) : null;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="text-base">群表达学习</CardTitle>
          {groupsQuery.data ? <span className="text-xs text-muted-foreground">{num(groupsQuery.data.total)} 条群记录</span> : null}
        </div>
        <CardDescription>
          从群列表选择要查看的群聊。表达样本可编辑，浏览不会更改互通规则。
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className={selected ? "relative hidden max-w-md lg:block" : "relative max-w-md"}>
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="搜索群号、Bot、接话或策略"
            aria-label="搜索群表达学习记录"
            className="pl-8"
          />
        </div>
        {!selected && groups.length > 0 ? (
          <p className="text-xs text-muted-foreground" role="status">已载入 {groups.length} / {num(groupsQuery.data?.total)} 条群记录，最多 100 条。</p>
        ) : null}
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
            <div className={`overflow-hidden rounded-pallas-md border lg:block lg:max-h-[38rem] lg:overflow-y-auto ${selected ? "hidden" : ""}`} role="group" aria-label="群表达学习列表">
              {groups.map((item) => {
                const key = groupScopeKey(item);
                const active = key === selectedKey;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={(event) => {
                      selectedButton.current = event.currentTarget;
                      setSelectedKey(key);
                      requestAnimationFrame(() => {
                        // The list stays visible on desktop; only hand focus off when it is hidden.
                        if (backButton.current?.getClientRects().length) backButton.current.focus();
                      });
                    }}
                    className={`console-control block w-full min-w-0 border-b border-l-2 px-3 py-2.5 text-left transition-colors last:border-b-0 ${
                      active
                        ? "border-l-primary bg-primary/10"
                        : "border-l-transparent hover:bg-muted/60"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium">群 {item.group_id}</span>
                      <span className="text-xs text-muted-foreground">样本 {num(item.sample_count)}</span>
                    </div>
                    <div className="mt-1 break-words text-xs text-muted-foreground">
                      Bot {item.bot_id} · {sceneLabel(item.scene)} · 更新 {fmtTime(item.updated_at)}
                    </div>
                    <div className="ai-growth-meta mt-2">
                      <span className="text-xs text-muted-foreground">可直接参考 {num(item.direct_pair_count)}</span>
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
                  <Button size="sm" variant="ghost" icon={ArrowLeft} className="lg:hidden" ref={backButton} onClick={() => {
                    setSelectedKey(null);
                    requestAnimationFrame(() => selectedButton.current?.focus());
                  }}>
                    返回群列表
                  </Button>
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-medium">群 {selected.group_id} · Bot {selected.bot_id}</h4>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {sceneLabel(selected.scene)} · 更新于 {fmtTime(selected.updated_at)}
                      </p>
                    </div>
                  </div>

                  {selected.style_anchor ? (
                    <p className="break-words text-sm leading-6 text-muted-foreground">
                      {selected.style_anchor}
                    </p>
                  ) : null}

                  <section className="min-w-0 space-y-2" aria-label="表达样本">
                    <div className="flex flex-wrap items-center gap-2">
                      <h5 className="text-sm font-medium">表达样本</h5>
                      <span className="text-xs text-muted-foreground">{visibleExamples.length} 条</span>
                      {needle && matchedExamples.length ? (
                        <span className="text-xs text-muted-foreground">
                          匹配 {matchedExamples.length} / {allExamples.length}
                        </span>
                      ) : needle && allExamples.length ? (
                        <span className="text-xs text-muted-foreground">近期样本未匹配，以下为该群最近样本。</span>
                      ) : null}
                    </div>
                    <StateBlock
                      loading={examplesQuery.isLoading}
                      error={examplesQuery.error}
                      empty={!visibleExamples.length}
                      emptyText="该群暂无已标注的表达样本。"
                    >
                      <ExpressionSampleList
                        label="跨群样本" items={visibleExamples} actions={actionsForSamples}
                        scope={{ botId: selected.bot_id, groupId: selected.group_id, scene: selectedScene }}
                        query={needle} className="rounded-pallas-md border"
                      />
                    </StateBlock>
                  </section>
                  <details className="min-w-0 border-t pt-2 text-sm">
                    <summary className="ai-learning-disclosure cursor-pointer rounded-pallas-sm py-1 font-medium">接话策略与回复画像</summary>
                    <div className="mt-2 space-y-3">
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
                                    <span className="text-xs text-muted-foreground">牛牛复盘</span>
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
                    </div>
                  </details>
                </div>
              ) : (
                <div className="hidden min-h-40 place-content-center rounded-pallas-md border border-dashed px-4 text-center lg:grid">
                  <p className="text-sm font-medium">选择一个群</p>
                  <p className="mt-1 text-xs text-muted-foreground">查看这个群的接话策略、回复画像和表达样本。</p>
                </div>
              )}
            </div>
          </div>
        </StateBlock>
      </CardContent>

      {actionsForSamples.dialogs}
    </Card>
  );
}
