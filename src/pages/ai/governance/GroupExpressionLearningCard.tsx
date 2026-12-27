import { formatLocalDateTime } from "@/utils/localDateTime";
import ConsolePagerBar from "@/components/ConsolePagerBar";
import { useConsoleLocalPager } from "@/hooks/useConsoleLocalPager";
import { slicePage } from "@/utils/paginate";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Globe2, Clock, CalendarClock } from "lucide-react";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import {
  fetchLlmPersonaGroupStyle,
  fetchLlmPersonaSemanticStyleExamples,
  fetchLlmPersonaSemanticStyleGroups,
} from "@/api/fullConsole";
import type {
  SemanticStyleGroupLearningData,
} from "@/api/pallasTypes";
import AiSearchInput from "@/components/ai/AiSearchInput";
import { ConsoleMetaItem, ConsoleMetaRow } from "@/components/ConsoleMeta";
import { Button } from "@/components/ui/button";
import StateBlock from "@/components/StateBlock";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { groupExpressionView, type GroupExpressionView } from "@/utils/groupExpressionModel";
import { sceneLabel } from "@/utils/sceneOptions";
import { useExpressionSampleActions } from "./ExpressionSampleActions";
import ExpressionSampleList from "./ExpressionSampleList";

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function fmtTime(unix: unknown): string {
  const n = Number(unix);
  if (!Number.isFinite(n) || n <= 0) return "—";
  return formatLocalDateTime(new Date(n * 1000));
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

function EvidenceFacts({ title, facts }: { title: string; facts: readonly [string, string][] }) {
  return (
    <section aria-label={title} className="min-w-0">
      <h6 className="border-b border-b-[var(--surface-divider)] pb-1.5 text-xs font-semibold">{title}</h6>
      <dl className="divide-y divide-[var(--surface-divider)]">
        {facts.map(([label, value]) => (
          <div key={label} className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-baseline gap-x-3 py-1.5 text-xs">
            <dt className="break-words text-muted-foreground">{label}</dt>
            <dd className="break-words text-right tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function CrossGroupReplyEvidence({ data }: { data: GroupExpressionView }) {
  return (
    <div className="min-w-0 space-y-3 rounded-pallas-md border px-3 py-3 sm:px-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-sm font-medium">画像依据</p>
        <ConsoleMetaRow>
              <ConsoleMetaItem icon={Clock} label="统计窗口" showLabel>{data.meta.windowHours}</ConsoleMetaItem>
              <ConsoleMetaItem icon={CalendarClock} label="更新于" showLabel>{data.meta.updatedAt}</ConsoleMetaItem>
            </ConsoleMetaRow>
      </div>
      <dl className="grid gap-2 rounded-pallas-sm bg-pallas-muted/40 px-3 py-2 text-sm min-[480px]:grid-cols-2">
        <div className="min-w-0"><dt className="text-xs text-muted-foreground">长度倾向</dt><dd className="break-words font-medium">{data.summary.length}</dd></div>
        <div className="min-w-0"><dt className="text-xs text-muted-foreground">回复节奏</dt><dd className="break-words font-medium">{data.summary.rhythm}</dd></div>
      </dl>
      <div className="grid min-w-0 gap-x-5 gap-y-3 xl:grid-cols-2">
        <EvidenceFacts title="样本规模" facts={data.sampleGroup} />
        <EvidenceFacts title="回复形态" facts={data.replyShape} />
      </div>
      <p className="text-xs text-muted-foreground">
        {data.summary.sample}{data.lowSample ? <><span aria-hidden> · </span><span>样本较少，画像仅供参考</span></> : null}
      </p>
    </div>
  );
}

function BehaviorPatterns({ item }: { item: SemanticStyleGroupLearningData }) {
  const patterns = item.behavior_patterns ?? [];
  const continuations = item.continuation_patterns ?? [];
  if (!patterns.length && !continuations.length) {
    return <p className="text-xs text-muted-foreground">暂无已聚合的行为模式</p>;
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
  const groupPager = useConsoleLocalPager(groups.length, debouncedSearch, 12);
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
          <CardTitle withIcon><PanelTitleIcon icon={Globe2} />群表达学习</CardTitle>
          {groupsQuery.data ? <span className="text-xs text-muted-foreground">{num(groupsQuery.data.total)} 条群记录</span> : null}
        </div>
        <CardDescription>
          选择群聊查看表达样本，不会更改互通规则
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <AiSearchInput
          className={selected ? "hidden max-w-md lg:block" : "max-w-md"}
          value={search}
          onValueChange={setSearch}
          placeholder="搜索群号、Bot、接话或策略"
          aria-label="搜索群表达学习记录"
        />
        {!selected && groups.length > 0 ? (
          <p className="text-xs text-muted-foreground" role="status">已载入 {groups.length} / {num(groupsQuery.data?.total)} 条（最多 100 条）</p>
        ) : null}
        <StateBlock
          loading={groupsQuery.isLoading}
          error={groupsQuery.error}
          empty={!groups.length}
          emptyText={
            debouncedSearch.trim()
              ? "没有匹配的记录"
              : "暂无表达样本"
          }
        >
          <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)]">
            <div className={`min-w-0 self-start lg:block ${selected ? "hidden" : ""}`}>
              <div className={`overflow-hidden rounded-pallas-md border lg:max-h-[38rem] lg:overflow-y-auto`} role="group" aria-label="群表达学习列表">
                {slicePage(groups, groupPager.page, groupPager.pageSize).map((item) => {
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
                      className={`console-control block w-full min-w-0 border-b border-b-[var(--surface-divider)] border-l-2 px-3 py-2.5 text-left transition-colors last:border-b-0 ${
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
              {groupPager.showPager && <ConsolePagerBar {...groupPager} unit="组" />}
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
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-b-[var(--surface-divider)] pb-2">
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
                        <span className="text-xs text-muted-foreground">近期样本未匹配，以下为该群最近样本</span>
                      ) : null}
                    </div>
                    <StateBlock
                      loading={examplesQuery.isLoading}
                      error={examplesQuery.error}
                      empty={!visibleExamples.length}
                      emptyText="该群暂无已标注的表达样本"
                    >
                      <ExpressionSampleList
                        label="跨群样本" items={visibleExamples} actions={actionsForSamples}
                        scope={{ botId: selected.bot_id, groupId: selected.group_id, scene: selectedScene }}
                        query={needle} className="rounded-pallas-md border"
                      />
                    </StateBlock>
                  </section>
                  <details className="min-w-0 border-t border-t-[var(--surface-divider)] pt-2 text-sm">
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
                          <p className="text-xs text-muted-foreground">暂无抽象接话策略</p>
                        )}
                      </section>

                      <section className="space-y-2" aria-label="行为模式">
                        <h5 className="text-sm font-medium">行为模式</h5>
                        <BehaviorPatterns item={selected} />
                      </section>

                      <section className="space-y-2 border-t border-t-[var(--surface-divider)] pt-3" aria-label="回复习惯画像">
                        <h5 className="text-sm font-medium">回复习惯画像</h5>
                        <StateBlock
                          loading={groupStyleQuery.isLoading}
                          error={groupStyleQuery.error}
                          empty={!styleView}
                          emptyText="该群暂无回复习惯画像"
                        >
                          {styleView ? <CrossGroupReplyEvidence data={styleView} /> : null}
                        </StateBlock>
                      </section>
                    </div>
                  </details>
                </div>
              ) : (
                <div className="hidden min-h-40 place-content-center rounded-pallas-md border border-dashed px-4 text-center lg:grid">
                  <p className="text-sm font-medium">选择一个群</p>
                  <p className="mt-1 text-xs text-muted-foreground">查看接话策略、回复画像和表达样本</p>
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
