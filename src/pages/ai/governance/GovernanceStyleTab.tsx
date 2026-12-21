import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileDown, Gauge, Globe2, Link2, MessageSquare, MessagesSquare, SlidersHorizontal, Trash2, Wrench } from "lucide-react";
import {
  fetchGroupStyleGovernance,
  fetchLlmRepeaterSemanticStyle,
  postGroupStyleGovernanceManage,
  postLlmRepeaterSemanticStyleManage,
} from "@/api/console";
import {
  fetchLlmPersonaExport,
  fetchLlmPersonaGroupStyle,
  fetchLlmPersonaSemanticStyleExamples,
} from "@/api/fullConsole";
import { axiosErrorDetail } from "@/api/http";
import type {
  SemanticStyleQualityData,
  SemanticStyleStatusData,
} from "@/api/pallasTypes";
import { useAiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import AiScopeHint from "@/components/ai/AiScopeHint";
import CollapseToggle from "@/components/CollapseToggle";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import StateBlock from "@/components/StateBlock";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { pushConsoleToast } from "@/utils/consoleToast";
import {
  groupExpressionView,
  scopedSemanticStyleQuality,
  semanticStyleScopeKey,
  type ScopedSemanticStyleQuality,
} from "@/utils/groupExpressionModel";
import GroupExpressionLearningCard from "./GroupExpressionLearningCard";
import SemanticStyleExamplesView from "./LearningSamplesPanel";
import GroupExpressionViewCard from "./LearningReplyProfile";
import ExportCard from "./LearningMaintenancePanel";
import { GroupStyleControls, SemanticStyleControls, type GroupStyleAction, type SemanticStyleAction } from "./LearningSettingsControls";
import { asRecord, Kv } from "./LearningPanelValues";
import JargonReviewPanel from "./JargonReviewPanel";
import SharingGroupsPanel from "./SharingGroupsPanel";

/** 防抖值：延迟同步，用于输入触发的查询。 */
function useDebouncedValue<T>(value: T, delayMs = 400): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

type ClearKind = "群风格" | "语义风格";
const LEARNING_ITEMS = [
    { value: "results", label: "表达样本", icon: MessageSquare },
    { value: "jargon", label: "群黑话", icon: MessagesSquare },
    { value: "profile", label: "回复习惯", icon: Gauge },
    { value: "settings", label: "学习设置", icon: SlidersHorizontal },

    { value: "crossgroup", label: "跨群浏览", icon: Globe2 },
    { value: "sharing", label: "互通组", icon: Link2 },
    { value: "maintenance", label: "维护", icon: Wrench },
] as const;
export type LearningView = (typeof LEARNING_ITEMS)[number]["value"];

function LearningQuickToggle({ label, enabled, disabled, pending, onToggle }: {
  label: string;
  enabled: boolean | undefined;
  disabled: boolean;
  pending: boolean;
  onToggle: () => void;
}) {
  const state = pending ? "保存中…" : enabled === true ? "开启" : enabled === false ? "关闭" : "未确认";
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="ai-learning-workspace__quick-toggle"
      aria-label={label}
      aria-pressed={enabled}
      aria-disabled={disabled}
      aria-busy={pending}
      onClick={() => { if (!disabled) onToggle(); }}
    >
      <span className="ai-growth-status-dot" data-tone={enabled ? "positive" : undefined} aria-hidden />
      <span>{label}</span>
      <span className="ai-learning-workspace__quick-state" aria-hidden>{state}</span>
    </Button>
  );
}


const SEMANTIC_ACTION_TOASTS: Record<SemanticStyleAction, string> = {
  direct_enabled: "直给倾向已更新",
  rebuild: "语义风格已重建",
  quality: "质量评价已完成",
  disable: "语义风格已全部停用",
  enable: "语义风格已全部启用",
  set_governance: "学习开关已更新",
  clear: "语义风格已清空",
  rollback_v2: "已回滚至 v2 读管线",
};

const GROUP_ACTION_TOASTS: Record<GroupStyleAction, string> = {
  collection: "采集开关已更新",
  injection: "注入开关已更新",
  rebuild: "群风格已重建",
  clear: "群风格已清空",
};

function isSemanticStyleQuality(
  data: SemanticStyleStatusData | SemanticStyleQualityData,
): data is SemanticStyleQualityData {
  return "status" in data && "label_version" in data;
}

/** 学习工作区：表达样本、群画像与学习设置。 */
export default function GovernanceStyleTab({ view, setView }: { view: LearningView; setView: (view: LearningView) => void }) {
  const qc = useQueryClient();
  const { scope } = useAiGovernanceScope();
  const [plainText, setPlainText] = useState("");
  const [semanticQuality, setSemanticQuality] = useState<ScopedSemanticStyleQuality | null>(null);
  const [clearTarget, setClearTarget] = useState<{ kind: ClearKind; scopeKey: string } | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const debouncedPlainText = useDebouncedValue(plainText);

  const bot = scope?.botId ?? 0;
  const group = scope?.groupId ?? null;
  const botReady = scope != null;
  const groupReady = scope != null && scope.groupId != null;
  const scopeLabel = groupReady ? `Bot ${bot} · 群 ${group}` : `Bot ${bot}`;
  const scopeKey = semanticStyleScopeKey(bot, group);
  const activeClear = groupReady && clearTarget?.scopeKey === scopeKey ? clearTarget.kind : null;
  const maintenance = view === "maintenance";

  useEffect(() => {
    setClearTarget(null);
  }, [scopeKey]);

  const styleQ = useQuery({
    queryKey: ["llm-persona-group-style", bot, group, "group_chat"],
    enabled: groupReady && view === "profile",
    queryFn: () => fetchLlmPersonaGroupStyle({ botId: bot, groupId: group as number }),
  });
  const semanticExamplesQ = useQuery({
    queryKey: ["llm-persona-semantic-style-examples", bot, group, "group_chat"],
    enabled: groupReady && view === "results",
    queryFn: () => fetchLlmPersonaSemanticStyleExamples({ botId: bot, groupId: group as number, scene: "group_chat", limit: 20 }),
  });
  const semanticQ = useQuery({
    queryKey: ["llm-repeater-semantic-style", bot, group],
    enabled: groupReady && (view === "results" || view === "settings"),
    queryFn: () => fetchLlmRepeaterSemanticStyle({ botId: bot, groupId: group as number, scene: "group_chat" }),
  });
  const groupGovernanceQ = useQuery({
    queryKey: ["llm-group-style-governance", bot, group],
    enabled: groupReady && (view === "profile" || view === "settings"),
    queryFn: () => fetchGroupStyleGovernance({ botId: bot, groupId: group as number }),
  });
  const exportQ = useQuery({
    queryKey: ["llm-persona-export", bot, group, debouncedPlainText],
    enabled: botReady && maintenance && exportOpen,
    queryFn: () =>
      fetchLlmPersonaExport({
        botId: bot,
        groupId: group,
        plainText: debouncedPlainText.trim() || undefined,
      }),
  });

  const semanticMut = useMutation<
    SemanticStyleStatusData | SemanticStyleQualityData,
    Error,
    {
      action: SemanticStyleAction;
      continueLearning?: boolean;
      directEnabled?: boolean;
      collectionEnabled?: boolean;
      injectionEnabled?: boolean;
      scope?: { botId: number; groupId: number };
      quickField?: "collection" | "injection";
    }
  >({
    mutationFn: ({ action, continueLearning, directEnabled, collectionEnabled, injectionEnabled, scope: targetScope }) => {
      if (!targetScope && !groupReady) throw new Error("需要 Bot 与群号");
      const base = {
        botId: targetScope?.botId ?? bot,
        groupId: targetScope?.groupId ?? (group as number),
        scene: "group_chat",
      };
      if (action === "quality") {
        return postLlmRepeaterSemanticStyleManage({ ...base, action });
      }
      if (action === "set_governance") {
        const current = qc.getQueryData<SemanticStyleStatusData>(["llm-repeater-semantic-style", base.botId, base.groupId]);
        const nextCollection = collectionEnabled ?? current?.collection_enabled;
        const nextInjection = injectionEnabled ?? current?.injection_enabled;
        if (typeof nextCollection !== "boolean" || typeof nextInjection !== "boolean") {
          throw new Error("暂时无法确认本群的学习状态，请刷新后重试");
        }
        return postLlmRepeaterSemanticStyleManage({
          action, ...base, collectionEnabled: nextCollection, injectionEnabled: nextInjection,
        });
      }
      return postLlmRepeaterSemanticStyleManage({
        action,
        ...base,
        ...(action === "direct_enabled" ? { directEnabled } : {}),
        ...(action === "clear" ? { continueLearning } : {}),
      });
    },
    onSuccess: async (data, variables) => {
      if (variables.action === "quality" && isSemanticStyleQuality(data)) {
        setSemanticQuality({ scopeKey: semanticStyleScopeKey(variables.scope?.botId ?? bot, variables.scope?.groupId ?? group), data });
      }
      pushConsoleToast(SEMANTIC_ACTION_TOASTS[variables.action] ?? "群表达已更新", "ok");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["llm-repeater-semantic-style"] }),
        ...(variables.action === "clear" || variables.action === "rebuild" ? [
          qc.invalidateQueries({ queryKey: ["llm-persona-semantic-style-examples"] }),
          qc.invalidateQueries({ queryKey: ["llm-persona-group-style"] }),
        ] : []),
      ]);
    },
    onError: (error) => pushConsoleToast(axiosErrorDetail(error), "err"),
  });
  const groupGovernanceMut = useMutation({
    mutationFn: ({ action, value, target }: { action: GroupStyleAction; value?: boolean; target: { botId: number; groupId: number } }) => {
      return postGroupStyleGovernanceManage({
        action,
        ...target,
        ...(action === "collection" || action === "injection" ? { enabled: value } : {}),
        ...(action === "clear" ? { continueLearning: value } : {}),
      });
    },
    onSuccess: async (_data, variables) => {
      pushConsoleToast(GROUP_ACTION_TOASTS[variables.action] ?? "群风格已更新", "ok");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["llm-group-style-governance"] }),
        qc.invalidateQueries({ queryKey: ["llm-persona-group-style"] }),
        qc.invalidateQueries({ queryKey: ["llm-persona-observe"] }),
        qc.invalidateQueries({ queryKey: ["llm-persona-export"] }),
      ]);
    },
    onError: (error) => pushConsoleToast(axiosErrorDetail(error), "err"),
  });
  /** 确认框内二选一：清空后继续学习，或清空并暂停学习。 */
  const runClear = (continueLearning: boolean) => {
    if (activeClear == null) return;
    if (activeClear === "群风格") groupGovernanceMut.mutate({ action: "clear", value: continueLearning, target: { botId: bot, groupId: group as number } });
    else semanticMut.mutate({ action: "clear", continueLearning, scope: { botId: bot, groupId: group as number } });
    setClearTarget(null);
  };

  const profile = styleQ.data;
  const completeProfile = profile?.aggregate && profile.reply_shape && profile.examples_summary ? profile : null;

  const collectionEnabled = semanticQ.data?.collection_enabled;
  const injectionEnabled = semanticQ.data?.injection_enabled;
  const quickToggleDisabled = semanticMut.isPending || semanticQ.isError
    || typeof collectionEnabled !== "boolean" || typeof injectionEnabled !== "boolean";
  const quickPending = semanticMut.isPending && semanticMut.variables?.scope?.botId === bot
    && semanticMut.variables.scope.groupId === group ? semanticMut.variables.quickField : undefined;
  const runQuickToggle = (quickField: "collection" | "injection") => {
    if (quickToggleDisabled || group == null) return;
    semanticMut.mutate({
      action: "set_governance",
      scope: { botId: bot, groupId: group },
      quickField,
      ...(quickField === "collection" ? { collectionEnabled: !collectionEnabled } : { injectionEnabled: !injectionEnabled }),
    });
  };

  const sampleActions = (
    <div className="ai-learning-workspace__status" role="group" aria-label="本群语义学习开关">
      <LearningQuickToggle label="学习新样本" enabled={collectionEnabled} disabled={quickToggleDisabled}
        pending={quickPending === "collection"} onToggle={() => runQuickToggle("collection")} />
      <LearningQuickToggle label="回复时参考" enabled={injectionEnabled} disabled={quickToggleDisabled}
        pending={quickPending === "injection"} onToggle={() => runQuickToggle("injection")} />
    </div>
  );

  return (
    <div className="ai-learning-workspace page-viewport-chain">
      <Tabs value={view} onValueChange={(value) => setView(value as LearningView)} className="min-w-0 page-viewport">
        <div className="ai-learning-workspace__nav">
          <TabsList aria-label="表达学习分区" className="ai-learning-workspace__tab-list seg-tabs--routes w-fit max-w-full">
            {LEARNING_ITEMS.map(({ value, label, icon: Icon }) => (
              <TabsTrigger key={value} value={value}
                className="gap-1.5 whitespace-nowrap px-2.5 text-sm font-medium">
                <Icon className="ai-learning-workspace__nav-icon size-4 shrink-0" aria-hidden />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          <div className="ai-learning-workspace__nav-select">
            <Select value={view} onValueChange={(value: LearningView) => setView(value)}>
              <SelectTrigger aria-label="表达学习分区" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {LEARNING_ITEMS.map(({ value, label, icon: Icon }) => (
                  <SelectItem key={value} value={value}>
                    <span className="inline-flex items-center gap-2"><Icon size={16} aria-hidden />{label}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="page-viewport__body">
        <TabsContent value="results" className="mt-3">
          <Card className="shadow-none">
            <CardHeader className="p-3 sm:p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <CardTitle className="flex items-center gap-1.5 text-base"><PanelTitleIcon icon={MessageSquare} />表达样本</CardTitle>
                  <CardDescription className="text-xs">
                    接话样本供 AI 回复时参考。
                    {groupReady && "收录不代表已引用；搜索仅覆盖已载入的样本（最多 20 组）。"}
                  </CardDescription>
                </div>
                {groupReady && sampleActions}
              </div>
            </CardHeader>
            <CardContent className="p-3 pt-0 sm:p-4 sm:pt-0">
              {!groupReady ? <AiScopeHint>请在页头选择 Bot 和群号，以查看本群学到的表达</AiScopeHint> : (
                <SemanticStyleExamplesView
                  key={scopeKey}
                  scope={{ botId: bot, groupId: group as number, scene: "group_chat" }}
                  data={semanticExamplesQ.data}
                  loading={semanticExamplesQ.isLoading}
                  error={semanticExamplesQ.error}
                />
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="profile" className="mt-3">
          <Card className="shadow-none">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-1.5 text-base"><PanelTitleIcon icon={Gauge} />回复习惯</CardTitle>
                {groupReady ? <Button type="button" size="sm" variant="outline" onClick={() => setView("settings")}>调整学习设置</Button> : null}
              </div>
            </CardHeader>
            <CardContent>
              {!groupReady ? <AiScopeHint>请选择 Bot 和群号，再查看本群的回复习惯</AiScopeHint> : (
                <div className="space-y-3">
                  <div aria-label="画像使用状态" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    <Kv label="采集样本">{groupGovernanceQ.data?.collection_enabled === true ? "开启" : groupGovernanceQ.data?.collection_enabled === false ? "关闭" : "未确认"}</Kv>
                    <Kv label="回复时使用画像">{groupGovernanceQ.data?.injection_enabled === true ? "开启" : groupGovernanceQ.data?.injection_enabled === false ? "关闭" : "未确认"}</Kv>
                  </div>
                  <StateBlock loading={styleQ.isLoading} error={styleQ.error} empty={!completeProfile} emptyText="暂无完整画像，可先查看「表达样本」">
                    {completeProfile ? <GroupExpressionViewCard data={groupExpressionView(completeProfile)}
                      length={{ median: completeProfile.reply_shape.segment_char_length_p50, long: completeProfile.reply_shape.segment_char_length_p90 }}
                      onOpenSamples={() => setView("results")} /> : null}
                  </StateBlock>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="settings" className="space-y-4 pt-2">
          {!groupReady ? <AiScopeHint>请先选择群号，再调整本群的学习设置</AiScopeHint> : (
            <div className="grid gap-4 xl:grid-cols-2">
              <section className="min-w-0 space-y-3 rounded-pallas-md border p-3" aria-label="群风格画像">
                <div><h3 className="flex items-center gap-1.5 text-sm font-medium"><PanelTitleIcon icon={Gauge} />群风格画像</h3><p className="text-xs text-muted-foreground">设置本群回复习惯的采集与使用</p></div>
                <StateBlock loading={groupGovernanceQ.isLoading} error={groupGovernanceQ.error}>
                  <GroupStyleControls
                    data={groupGovernanceQ.data}
                    busy={groupGovernanceMut.isPending}
                    onAction={(action, value) => {
                      if (action !== "clear") groupGovernanceMut.mutate({ action, value, target: { botId: bot, groupId: group as number } });
                    }}
                    onClear={() => setClearTarget({ kind: "群风格", scopeKey })}
                  />
                </StateBlock>
              </section>
              <section className="min-w-0 space-y-3 rounded-pallas-md border p-3" aria-label="语义风格">
                <div><h3 className="flex items-center gap-1.5 text-sm font-medium"><PanelTitleIcon icon={MessagesSquare} />语义风格</h3><p className="text-xs text-muted-foreground">设置接话样本的学习与使用 · <Link className="underline" to="/repeater?tab=config">复读配置</Link></p></div>
                <StateBlock loading={semanticQ.isLoading} error={semanticQ.error}>
                  <SemanticStyleControls
                    data={semanticQ.data}
                    qualityData={scopedSemanticStyleQuality(semanticQuality, bot, group)}
                    busy={semanticMut.isPending}
                    onAction={(request) => semanticMut.mutate({ ...request, scope: { botId: bot, groupId: group as number } })}
                    onClear={() => setClearTarget({ kind: "语义风格", scopeKey })}
                    onCloseQuality={() => setSemanticQuality(null)}
                  />
                </StateBlock>
              </section>
            </div>
          )}
        </TabsContent>
        <TabsContent value="jargon" className="mt-3">
          <JargonReviewPanel />
        </TabsContent>
        <TabsContent value="crossgroup" className="mt-3">
          <GroupExpressionLearningCard />
        </TabsContent>
        <TabsContent value="sharing" className="mt-3">
          <SharingGroupsPanel />
        </TabsContent>
        <TabsContent value="maintenance" className="mt-3 space-y-3">
          {!botReady ? <AiScopeHint>选择 Bot 后可导出人设</AiScopeHint> : (
            <section className="space-y-3" aria-label="当前 Bot 维护">
              <Card>
                <CardHeader>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <CardTitle className="flex items-center gap-1.5 text-base"><PanelTitleIcon icon={FileDown} />人设导出</CardTitle>
                      <CardDescription>预览应用所选群设置后发给模型的人设文本</CardDescription>
                    </div>
                    <CollapseToggle open={exportOpen} onToggle={() => setExportOpen((v) => !v)} label="人设导出" />
                  </div>
                </CardHeader>
                {exportOpen ? (
                  <CardContent>
                    <StateBlock loading={exportQ.isLoading} error={exportQ.error}>
                      <ExportCard
                        data={asRecord(exportQ.data) ?? undefined}
                        botReady={botReady}
                        plainText={plainText}
                        setPlainText={setPlainText}
                        loading={exportQ.isFetching}
                        onReload={() => void exportQ.refetch()}
                      />
                    </StateBlock>
                  </CardContent>
                ) : null}
              </Card>
            </section>
          )}
        </TabsContent>
        </div>
      </Tabs>

      <AlertDialog
        open={activeClear != null}
        onOpenChange={(next) => {
          if (!next) setClearTarget(null);
        }}
      >
        <AlertDialogContent className="bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle>清空{activeClear ?? ""}</AlertDialogTitle>
            <AlertDialogDescription>
              将删除 {scopeLabel} 范围内已整理的数据，此操作不能恢复；请选择清空后的学习模式
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <Button type="button" size="sm" variant="outline" className="text-destructive" icon={Trash2} iconMotion="scale" onClick={() => runClear(true)}>
              清空并继续学习
            </Button>
            <Button type="button" size="sm" variant="destructive" icon={Trash2} iconMotion="scale" onClick={() => runClear(false)}>
              清空并暂停学习
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
