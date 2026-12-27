import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileDown, Gauge, Link2, MessagesSquare, SlidersHorizontal, Trash2, Wrench } from "lucide-react";
import {
  fetchGroupStyleGovernance,
  postGroupStyleGovernanceManage,
} from "@/api/console";
import {
  fetchLlmPersonaExport,
  fetchLlmPersonaGroupStyle,
} from "@/api/fullConsole";
import { axiosErrorDetail } from "@/api/http";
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
import { groupExpressionView } from "@/utils/groupExpressionModel";
import GroupExpressionViewCard from "./LearningReplyProfile";
import ExportCard from "./LearningMaintenancePanel";
import { GroupStyleControls, type GroupStyleAction } from "./LearningSettingsControls";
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

const LEARNING_ITEMS = [
    { value: "profile", label: "回复习惯", icon: Gauge },
    { value: "jargon", label: "群黑话", icon: MessagesSquare },
    { value: "settings", label: "学习设置", icon: SlidersHorizontal },
    { value: "sharing", label: "互通组", icon: Link2 },
    { value: "maintenance", label: "维护", icon: Wrench },
] as const;
export type LearningView = (typeof LEARNING_ITEMS)[number]["value"];

const GROUP_ACTION_TOASTS: Record<GroupStyleAction, string> = {
  collection: "采集开关已更新",
  injection: "注入开关已更新",
  rebuild: "群风格已重建",
  clear: "群风格已清空",
};

export default function GovernanceStyleTab({ view, setView }: { view: LearningView; setView: (view: LearningView) => void }) {
  const qc = useQueryClient();
  const { scope } = useAiGovernanceScope();
  const [plainText, setPlainText] = useState("");
  const [clearTarget, setClearTarget] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const debouncedPlainText = useDebouncedValue(plainText);

  const bot = scope?.botId ?? 0;
  const group = scope?.groupId ?? null;
  const botReady = scope != null;
  const groupReady = scope != null && scope.groupId != null;
  const scopeKey = `${bot}:${group}`;
  const activeClear = groupReady && clearTarget === scopeKey;
  const maintenance = view === "maintenance";

  useEffect(() => {
    setClearTarget(null);
  }, [scopeKey]);

  const styleQ = useQuery({
    queryKey: ["llm-persona-group-style", group],
    enabled: groupReady && view === "profile",
    queryFn: () => fetchLlmPersonaGroupStyle({ groupId: group as number }),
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
    if (!activeClear) return;
    groupGovernanceMut.mutate({ action: "clear", value: continueLearning, target: { botId: bot, groupId: group as number } });
    setClearTarget(null);
  };

  const profile = styleQ.data;
  const completeProfile = profile?.aggregate && profile.reply_shape ? profile : null;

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
        <TabsContent value="profile" className="mt-3">
          <Card className="shadow-none">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle withIcon><PanelTitleIcon icon={Gauge} />回复习惯</CardTitle>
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
                  <StateBlock loading={styleQ.isLoading} error={styleQ.error} empty={!completeProfile} emptyText="暂无群风格画像">
                    {completeProfile ? <GroupExpressionViewCard data={groupExpressionView(completeProfile)}
                      length={{ median: completeProfile.reply_shape.segment_char_length_p50, long: completeProfile.reply_shape.segment_char_length_p90 }}
                      /> : null}
                  </StateBlock>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="settings" className="space-y-4 pt-2">
          {!groupReady ? <AiScopeHint>请先选择群号，再调整本群的学习设置</AiScopeHint> : (
              <section className="min-w-0 space-y-3 rounded-pallas-md border p-3" aria-label="群风格画像">
                <div><h3 className="flex items-center gap-1.5 text-sm font-medium"><PanelTitleIcon icon={Gauge} />群风格画像</h3><p className="text-xs text-muted-foreground">设置本群回复习惯的采集与使用</p></div>
                <StateBlock loading={groupGovernanceQ.isLoading} error={groupGovernanceQ.error}>
                  <GroupStyleControls
                    data={groupGovernanceQ.data}
                    busy={groupGovernanceMut.isPending}
                    onAction={(action, value) => {
                      if (action !== "clear") groupGovernanceMut.mutate({ action, value, target: { botId: bot, groupId: group as number } });
                    }}
                    onClear={() => setClearTarget(scopeKey)}
                  />
                </StateBlock>
              </section>
          )}
        </TabsContent>
        <TabsContent value="jargon" className="mt-3">
          <JargonReviewPanel />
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
                      <CardTitle withIcon><PanelTitleIcon icon={FileDown} />人设导出</CardTitle>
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
        open={activeClear}
        onOpenChange={(next) => {
          if (!next) setClearTarget(null);
        }}
      >
        <AlertDialogContent className="bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle>清空群风格画像</AlertDialogTitle>
            <AlertDialogDescription>
              将删除群 {group} 的共享画像，影响群内所有 Bot。此操作无法撤销。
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
