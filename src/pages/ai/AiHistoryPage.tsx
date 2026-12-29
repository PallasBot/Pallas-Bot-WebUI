import ConsolePagerBar from "@/components/ConsolePagerBar";
import { useConsoleLocalPager } from "@/hooks/useConsoleLocalPager";
import { slicePage } from "@/utils/paginate";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ChevronLeft,
  ClipboardCheck,
  Eraser,
  MessageSquare,
  Save,
  Syringe,
  Trash2,
  Wrench,
} from "lucide-react";
import { axiosErrorDetail } from "@/api/http";
import {
  fetchGroupList,
  fetchLlmBehaviorPatterns,
  fetchLlmHistorySession,
  fetchLlmHistorySessions,
  postLlmBehaviorPatternUpsert,
  postLlmHistoryBehaviorAnnotate,
  postLlmHistorySessionClear,
  postLlmHistorySessionInject,
} from "@/api/fullConsole";
import type {
  LlmBehaviorPattern,
  LlmHistoryBehaviorRun,
  LlmHistorySessionSummary,
} from "@/api/pallasTypes";
import {
  BEHAVIOR_ACTION_OPTIONS,
  BEHAVIOR_SCENE_OPTIONS,
  labelScene,
} from "@/utils/aiHistoryLabels";
import { buildSessionTurnRows, peerId, maskId, sessionTitle, sessionPlaceLabel, sessionPreview, relativeTime, PeerPlaceholderAvatar } from "./sessionPresentation";
import SessionConversation from "./SessionConversation";
import SessionListRows from "./SessionListRows";
import SessionEvaluation from "./SessionEvaluation";
import AiObservationScopeFields from "@/components/ai/AiObservationScopeFields";
import RefreshIconButton from "@/components/RefreshIconButton";
import {
  parseScopeBotId,
  useAiObservationScope,
} from "@/components/ai/AiObservationScopeContext";
import AiOptionSelect from "@/components/ai/AiOptionSelect";
import StateBlock from "@/components/StateBlock";
import { useDraftProtection } from "@/components/DraftProtection";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import SearchInput from "@/components/SearchInput";
import SegTabs from "@/components/SegTabs";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NativeTextarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { pushConsoleToast } from "@/utils/consoleToast";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import "./AiHistoryPage.css";

type SessionDetailTab = "turns" | "annotate";
type ChatKind = "all" | "group" | "private";

const CHAT_KINDS: { value: ChatKind; label: string }[] = [
  { value: "all", label: "全部" }, { value: "group", label: "群聊" }, { value: "private", label: "私聊" },
];
const SESSION_LIST_LIMIT = 40;

const EMPTY_PATTERN: LlmBehaviorPattern = {
  pattern_id: "",
  scene: "smalltalk",
  action: "ack_then_short_reply",
  scope_group_id: null,
  success_score: 0,
  manual_score: 0,
  disabled: false,
  persona_affinity: "",
  trigger_features: [],
  reference_examples: [],
};

const SCENE_SELECT_OPTIONS = BEHAVIOR_SCENE_OPTIONS.filter((row) => row.value).map((row) => ({
  value: row.value,
  label: row.label,
}));

const ACTION_SELECT_OPTIONS = BEHAVIOR_ACTION_OPTIONS.map((row) => ({
  value: row.value,
  label: row.label,
}));

function notifyOk(message: string) {
  pushConsoleToast(message, "ok");
}

function notifyErr(message: string) {
  pushConsoleToast(message || "操作失败", "err");
}

export default function AiHistoryPage() {

  const qc = useQueryClient();
  const { confirm, confirmDialog } = useConsoleConfirm();
  const { botId } = useAiObservationScope();
  const botAccount = parseScopeBotId(botId);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<SessionDetailTab>("turns");
  const [listQuery, setListQuery] = useState("");
  const [chatKind, setChatKind] = useState<ChatKind>("all");
  const [maintenanceOpen, setMaintenanceOpen] = useState(false);
  const [showLatest, setShowLatest] = useState(false);
  const scrollArea = useRef<HTMLDivElement | null>(null);
  const initialScrollKey = useRef<string | null>(null);
  const activeRow = useRef<HTMLButtonElement | null>(null);
  const selectedKeyRef = useRef(selectedKey);
  selectedKeyRef.current = selectedKey;
  const listScroll = useRef<HTMLDivElement | null>(null);
  const listScrollTop = useRef(0);
  const patternBaseline = useRef(JSON.stringify(EMPTY_PATTERN));
  const backButton = useRef<HTMLButtonElement | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [patternEditor, setPatternEditor] = useState<LlmBehaviorPattern>(EMPTY_PATTERN);
  const patternEditorRef = useRef(patternEditor);
  patternEditorRef.current = patternEditor;
  const [annotateBusy, setAnnotateBusy] = useState<Record<string, boolean>>({});
  const [triggerFeaturesText, setTriggerFeaturesText] = useState("[]");
  const [injectDraft, setInjectDraft] = useState("");
  const [expandedToolTrace, setExpandedToolTrace] = useState<Record<string, boolean>>({});

  const triggerFeaturesValid = (() => { try { const value: unknown = JSON.parse(triggerFeaturesText); return Array.isArray(value) && value.every((entry) => typeof entry === "string"); } catch { return false; } })();
  const patternDirty = JSON.stringify(patternEditor) !== patternBaseline.current || !triggerFeaturesValid;
  const dirty = Boolean(injectDraft.trim()) || patternDirty;
  useDraftProtection(dirty, ({ currentLocation, nextLocation }) =>
    currentLocation.pathname !== nextLocation.pathname ||
    new URLSearchParams(currentLocation.search).get("bot") !== new URLSearchParams(nextLocation.search).get("bot"));
  async function allowDiscard(): Promise<boolean> {
    return !dirty || confirm({ title: "有未保存的会话草稿", subtitle: "切换会话会丢失未保存内容", confirmLabel: "不保存并切换" });
  }
  const q = useQuery({
    queryKey: ["llm-history-sessions", botAccount],
    queryFn: () =>
      fetchLlmHistorySessions({
        botId: botAccount,
        limit: SESSION_LIST_LIMIT,
      }),
  });
  const selected = (q.data?.items || []).find((s) => s.session_key === selectedKey && (botAccount === null || s.bot_id === botAccount));

  const detailQ = useQuery({
    queryKey: ["llm-history-session", selected?.bot_id, selected?.group_id, selected?.user_id],
    queryFn: () =>
      fetchLlmHistorySession({
        botId: selected!.bot_id!,
        groupId: selected?.group_id ?? null,
        userId: selected!.user_id!,
        limit: 80,
      }),
    enabled: Boolean(selected?.bot_id && selected?.user_id),
  });

  const scopeGroupId = selected?.group_id ?? null;

  const patternsQ = useQuery({
    queryKey: ["llm-behavior-patterns", scopeGroupId],
    queryFn: () => fetchLlmBehaviorPatterns({ groupId: scopeGroupId }),
    enabled: rulesOpen,
  });

  const annotateMut = useMutation({
    mutationFn: (args: {
      run: LlmHistoryBehaviorRun;
      patch: { labels?: string[]; finalOutcome?: string | null; disabled?: boolean };
    }) =>
      postLlmHistoryBehaviorAnnotate({
        requestId: args.run.request_id,
        labels: args.patch.labels ?? args.run.manual_labels ?? [],
        finalOutcome: args.patch.finalOutcome !== undefined ? (args.patch.finalOutcome ?? "") : (args.run.final_outcome ?? ""),
        disabled: typeof args.patch.disabled === "boolean" ? args.patch.disabled : Boolean(args.run.disabled),
      }),
    onMutate: ({ run }) => {
      setAnnotateBusy((prev) => ({ ...prev, [run.request_id]: true }));
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["llm-history-session"] });
    },
    onError: (error) => notifyErr(axiosErrorDetail(error)),
    onSettled: (_data, _err, vars) => {
      setAnnotateBusy((prev) => ({ ...prev, [vars.run.request_id]: false }));
    },
  });

  const patternMut = useMutation({
    mutationFn: (editor: LlmBehaviorPattern) =>
      postLlmBehaviorPatternUpsert({
        ...editor,
        pattern_id: editor.pattern_id.trim(),
        scene: editor.scene || "smalltalk",
        action: editor.action || "ack_then_short_reply",
        trigger_features: [...(editor.trigger_features ?? [])],
        reference_examples: [...(editor.reference_examples ?? [])],
      }),
    onSuccess: async (_data, editor) => {
      notifyOk("规则已保存");
      if (patternEditorRef.current === editor) {
        setPatternEditor(EMPTY_PATTERN);
        patternBaseline.current = JSON.stringify(EMPTY_PATTERN);
        setTriggerFeaturesText("[]");
      }
      await qc.invalidateQueries({ queryKey: ["llm-behavior-patterns"] });
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });

  const injectMut = useMutation({
    mutationFn: ({ session, content }: { session: LlmHistorySessionSummary; content: string }) => {
      if (!session.bot_id || !session.user_id) {
        throw new Error("请先选择会话");
      }
      return postLlmHistorySessionInject({
        botId: session.bot_id,
        groupId: session.group_id ?? null,
        userId: session.user_id,
        content,
        role: "user",
      });
    },
    onSuccess: async (_data, vars) => {
      if (selectedKeyRef.current === vars.session.session_key) setInjectDraft((previous) => previous.trim() === vars.content ? "" : previous);
      notifyOk("已注入上下文消息");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["llm-history-session"] }),
        qc.invalidateQueries({ queryKey: ["llm-history-sessions"] }),
      ]);
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });

  const clearMut = useMutation({
    mutationFn: (session: LlmHistorySessionSummary) => {
      if (!session.bot_id || !session.user_id) {
        throw new Error("请先选择会话");
      }
      return postLlmHistorySessionClear({
        botId: session.bot_id,
        groupId: session.group_id ?? null,
        userId: session.user_id ?? null,
      });
    },
    onSuccess: async () => {
      notifyOk("已清空会话上下文");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["llm-history-session"] }),
        qc.invalidateQueries({ queryKey: ["llm-history-sessions"] }),
      ]);
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });

  const sessionBehaviorRuns = detailQ.data?.behavior_runs ?? [];
  const sessionTurnRows = useMemo(
    () =>
      buildSessionTurnRows(
        detailQ.data?.turns || [],
        detailQ.data?.behavior_runs || [],
      ),
    [detailQ.data?.turns, detailQ.data?.behavior_runs],
  );

  useEffect(() => {
    if (detailTab !== "turns") {
      initialScrollKey.current = null;
      return;
    }
    if (!selected || !sessionTurnRows.length || initialScrollKey.current === selected.session_key) return;
    const viewport = scrollArea.current;
    if (!viewport) return;
    viewport.scrollTop = viewport.scrollHeight;
    initialScrollKey.current = selected.session_key;
    setShowLatest(false);
  }, [detailTab, selected, sessionTurnRows.length]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all(
        ["llm-history-sessions", "llm-history-session", "llm-history-stats", "llm-behavior-patterns"]
          .map((key) => qc.invalidateQueries({ queryKey: [key] })),
      );
    } finally {
      setRefreshing(false);
    }
  }, [qc]);

  // Keep the scope controls mounted while typing a manual account number.
  useEffect(() => {
    setSelectedKey(null);
    setDetailTab("turns");
    setListQuery("");
    setChatKind("all");
    setMaintenanceOpen(false);
    setShowLatest(false);
    setRulesOpen(false);
    setPatternEditor(EMPTY_PATTERN);
    patternBaseline.current = JSON.stringify(EMPTY_PATTERN);
    setTriggerFeaturesText("[]");
    setInjectDraft("");
    setExpandedToolTrace({});
    activeRow.current = null;
    initialScrollKey.current = null;
  }, [botId]);

  const refreshAction = () => <RefreshIconButton embedded busy={refreshing} onClick={() => void onRefresh()} />;

  async function openPattern(item: LlmBehaviorPattern) {
    if (patternDirty && !(await allowDiscard())) return;
    const editor = {
      ...item,
      trigger_features: [...(item.trigger_features ?? [])],
      reference_examples: [...(item.reference_examples ?? [])],
    };
    patternBaseline.current = JSON.stringify(editor);
    setPatternEditor(editor);
    setTriggerFeaturesText(JSON.stringify(item.trigger_features ?? []));
      }

  function clearSelection(restoreFocus = true) {
    setRulesOpen(false);
    setPatternEditor(EMPTY_PATTERN);
    patternBaseline.current = JSON.stringify(EMPTY_PATTERN);
    setTriggerFeaturesText("[]");
    setSelectedKey(null);
    setDetailTab("turns");
    setInjectDraft("");
    setExpandedToolTrace({});
    setMaintenanceOpen(false);
    setShowLatest(false);
    initialScrollKey.current = null;
    if (restoreFocus) requestAnimationFrame(() => { if (listScroll.current) listScroll.current.scrollTop = listScrollTop.current; activeRow.current?.focus({ preventScroll: true }); });
  }

  async function selectSession(key: string, button: HTMLButtonElement) {
    if (key === selectedKey || !(await allowDiscard())) return;
    listScrollTop.current = listScroll.current?.scrollTop ?? 0;
    clearSelection(false);
    activeRow.current = button;
    setDetailTab("turns");
    setSelectedKey(key);
    setInjectDraft("");
    setExpandedToolTrace({});
    setMaintenanceOpen(false);
    setShowLatest(false);
    requestAnimationFrame(() => {
      if (backButton.current?.getClientRects().length) backButton.current.focus();
    });
  }

  function submitInject() {
    const content = injectDraft.trim();
    if (!content || !selected || injectMut.isPending) return;
    injectMut.mutate({ session: selected, content });
  }

  async function confirmClearSession() {
    if (!selected || clearMut.isPending) return;
    if (
      !(await confirm({
        title: "清空会话上下文",
        subtitle: `清空 Bot ${selected.bot_id} · ${selected.group_id ? `群 ${selected.group_id}` : "私聊"} · 用户 ${selected.user_id} 的上下文，无法撤销`,
        confirmLabel: "清空",
      }))
    )
      return;
    clearMut.mutate(selected);
  }

  const groupDirectoryQ = useQuery({
    queryKey: ["group-list", String(botAccount ?? "")],
    queryFn: () => fetchGroupList(botAccount!),
    enabled: botAccount !== null && chatKind !== "private" && /[^0-9\s]/.test(listQuery),
    staleTime: 60_000,
  });
  const groupNames = useMemo(() => new Map(
    (groupDirectoryQ.data?.groups ?? []).map((group) => [String(group.group_id), group.group_name]),
  ), [groupDirectoryQ.data]);
  const sessionItems = q.data?.items ?? [];
  const filteredSessions = useMemo(() => {
    const needle = listQuery.trim().toLowerCase();
    return sessionItems.filter((s) => {
      if (chatKind !== "all" && (chatKind === "group") !== Boolean(s.group_id)) return false;
      if (!needle) return true;
      const hay = [
        peerId(s),
        sessionTitle(s),
        sessionPlaceLabel(s),
        String(s.group_id ?? ""),
        Number(s.bot_id) === botAccount ? groupNames.get(String(s.group_id)) ?? "" : "",
        String(s.bot_id ?? ""),
        s.last_content || "",
        s.session_key,
        sessionPreview(s),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(needle);
    });
  }, [sessionItems, listQuery, chatKind, botAccount, groupNames]);

  const sessionsPager = useConsoleLocalPager(filteredSessions.length, JSON.stringify([botAccount, chatKind, listQuery.trim()]));

  const hasListFilters = Boolean(listQuery.trim()) || chatKind !== "all";
  useEffect(() => {
    if (!selectedKey || !q.isSuccess || q.isFetching || dirty) return;
    if (!filteredSessions.some((item) => item.session_key === selectedKey)) clearSelection(false);
  }, [selectedKey, q.isSuccess, q.isFetching, filteredSessions, dirty]);

  const detailBody =
    detailTab === "turns" ? (
      <StateBlock
        loading={detailQ.isLoading}
        error={detailQ.error}
        empty={!sessionTurnRows.length}
        emptyText="暂无对话记录"
      >
        <SessionConversation sessionTurnRows={sessionTurnRows} expandedToolTrace={expandedToolTrace}
          onToggleTrace={(key) => setExpandedToolTrace((prev) => ({ ...prev, [key]: !prev[key] }))} />
      </StateBlock>
    ) : detailTab === "annotate" ? (
      <SessionEvaluation sessionBehaviorRuns={sessionBehaviorRuns} annotateBusy={annotateBusy} loading={detailQ.isLoading} error={detailQ.error}
        onSave={(run, patch) => annotateMut.mutate({ run, patch })} onOpenRules={() => setRulesOpen(true)} />
    ) : null;

  return (
    <div className="surface-foundation-page w-full min-w-0">
      <div className="ai-session-frame flex overflow-hidden rounded-pallas-lg border bg-card">
        {/* 左栏：会话列表（窄栏） */}
        <div
          className={cn(
            "flex ai-session-frame__master min-h-0 w-full shrink-0 flex-col border-border sm:w-60 sm:border-r md:w-64 lg:w-72 xl:w-80",
            selected ? "hidden sm:flex" : "flex",
          )}
        >
          <div className="console-control-row console-control-row--compact shrink-0 space-y-2 px-3 pt-3">
            <div className="flex min-h-8 items-center justify-between gap-2 sm:hidden">
              <h1 className="text-base font-semibold">会话记录</h1>
              {refreshAction()}
            </div>
            <div className="ai-session-frame__scope">
              <AiObservationScopeFields showGroup={false} compactAccount />
            </div>
              <SegTabs
                ariaLabel="会话类型"
                value={chatKind}
                options={CHAT_KINDS}
                tone="inset"
                size="toolbar"
                fullOnNarrow
                className="ai-session-frame__kind"
                onValueChange={(value) => {
                  void (async () => {
                    if (value === chatKind || !(await allowDiscard())) return;
                    setChatKind(value as ChatKind);
                    clearSelection(false);
                  })();
                }}
              />
            <SearchInput
              aria-label="筛选会话"
              value={listQuery}
              onValueChange={async (value) => { if (selected && dirty) { if (!(await allowDiscard())) return; clearSelection(false); } setListQuery(value); }}
              placeholder={botAccount === null ? "搜索 QQ、群号或内容" : "搜索 QQ、群名、群号或内容"}
              inputClassName="pl-8 text-sm"
            />
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 pb-1">
              <h2 className="text-xs font-medium text-muted-foreground">会话列表</h2>
              <span className="text-xs tabular-nums text-muted-foreground">
                {hasListFilters ? `匹配 ${filteredSessions.length} 条 · ` : ""}
                {sessionItems.length >= SESSION_LIST_LIMIT ? "最近" : "共"} {sessionItems.length} 条
              </span>
            </div>
          </div>

          <div ref={listScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <StateBlock
              loading={q.isLoading}
              error={q.error}
            >
              {!filteredSessions.length ? (
                <div className="flex min-h-36 flex-col items-center justify-center gap-2 px-4 py-6 text-center">
                  <MessageSquare className="size-6 text-muted-foreground" aria-hidden />
                  <p className="text-sm font-medium">{hasListFilters ? "没有匹配的会话" : "当前范围没有会话"}</p>
                  <p className="text-xs text-muted-foreground">
                    {hasListFilters ? "只搜索已加载的最近会话" : "可以切换账号，再查看其他会话"}
                  </p>
                  {hasListFilters ? (
                    <Button type="button" size="sm" variant="ghost" onClick={() => { setListQuery(""); setChatKind("all"); }}>清除筛选</Button>
                  ) : null}
                </div>
              ) : null}
              <SessionListRows filteredSessions={slicePage(filteredSessions, sessionsPager.page, sessionsPager.pageSize)} selectedKey={selectedKey} onSelect={selectSession} />
              {sessionsPager.showPager && <div className="border-t px-3 py-3"><ConsolePagerBar {...sessionsPager} embedded
                onPageChange={page => { sessionsPager.onPageChange(page); if (listScroll.current) listScroll.current.scrollTop = 0; }} /></div>}
            </StateBlock>
          </div>
        </div>

        {/* 右栏：详情（桌面常驻；窄屏选中后全宽） */}
        <div
          className={cn(
            "min-h-0 min-w-0 flex-1 flex-col overflow-hidden",
            selected ? "flex" : "hidden sm:flex",
          )}
        >
          {selected ? (
            <Tabs
              value={detailTab}
              onValueChange={(tab) => setDetailTab(tab as SessionDetailTab)}
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="ai-session-frame__header border-b border-b-[var(--surface-divider)] px-3 py-2.5 sm:px-4">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="shrink-0 sm:hidden"
                    ref={backButton}
                    onClick={async () => { if (await allowDiscard()) clearSelection(); }}
                    aria-label="返回列表"
                  >
                    <ChevronLeft className="size-5" />
                  </Button>
                  <PeerPlaceholderAvatar className="hidden size-8 sm:flex" kind={selected.group_id ? "group" : "private"} />
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <h1 className="truncate text-sm font-semibold tracking-tight">
                        {sessionTitle(selected)}
                      </h1>
                      <span className="text-xs text-muted-foreground">
                        {selected.group_id ? "群聊" : "私聊"}
                      </span>
                    </div>
                    <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                      {selected.group_id ? (
                        <span className="truncate" title={`群 ${selected.group_id}`}>
                          群 {maskId(String(selected.group_id))}
                        </span>
                      ) : null}
                      <span className="tabular-nums">{selected.turn_count ?? 0} 轮</span>
                      <span className="tabular-nums">{relativeTime(selected.last_created_at)}</span>
                    </div>
                  </div>
                </div>
                <div className="ai-session-frame__actions console-control-row console-control-row--compact flex min-w-0 items-center justify-end gap-1">
                <TabsList aria-label="会话详情分栏" className="ai-session-frame__detail-tabs seg-tabs--accent seg-tabs--inset h-[var(--console-compact-row-height,36px)] max-w-full gap-0.5 p-0.5">
                  <TabsTrigger value="turns"><MessageSquare className="size-4 shrink-0" aria-hidden />对话</TabsTrigger>
                  <TabsTrigger value="annotate" className="gap-1">
                    <ClipboardCheck className="size-4 shrink-0" aria-hidden />评价
                    {sessionBehaviorRuns.length ? (
                      <span className="text-[10px] tabular-nums text-current opacity-75">{sessionBehaviorRuns.length}</span>
                    ) : null}
                  </TabsTrigger>
                </TabsList>
                {detailTab === "turns" ? (
                  <Button type="button" size="sm" variant="ghost" icon={Wrench} aria-expanded={maintenanceOpen}
                    aria-controls="ai-session-context-maintenance" onClick={() => setMaintenanceOpen(!maintenanceOpen)}>
                    上下文维护
                  </Button>
                ) : null}
                {refreshAction()}
                </div>
              </div>
              <TabsContent key={detailTab} value={detailTab} className="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden">
                <div className="relative flex min-h-0 flex-1 flex-col">
                  <div ref={scrollArea}
                    className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-4", detailTab === "turns" && "bg-muted/30")}
                    onScroll={(event) => {
                      if (detailTab !== "turns") return;
                      const el = event.currentTarget;
                      setShowLatest(el.scrollHeight - el.scrollTop - el.clientHeight > 96);
                    }}>
                    {detailBody}
                  </div>
                  {detailTab === "turns" && showLatest ? (
                    <Button type="button" size="sm" variant="outline" icon={ArrowDown}
                      className="absolute bottom-2 right-3 shadow-sm"
                      onClick={() => { const el = scrollArea.current; if (el) el.scrollTop = el.scrollHeight; }}>
                      回到最新
                    </Button>
                  ) : null}
                </div>
                {detailTab === "turns" ? (
                  <div id="ai-session-context-maintenance" hidden={!maintenanceOpen} className="shrink-0 space-y-2 border-t border-t-[var(--surface-divider)] px-3 py-2.5 sm:px-4">
                    <p className="text-xs text-muted-foreground">只影响模型读取的上下文，不会发送群聊或私聊消息</p>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <Input
                        value={injectDraft}
                        onChange={(e) => {
                          setInjectDraft(e.target.value);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            submitInject();
                          }
                        }}
                        aria-label="追加上下文"
                        placeholder="输入上下文，不会发到聊天里"
                        className="h-[var(--console-compact-row-height,36px)] min-h-[var(--console-compact-row-height,36px)] min-w-0 flex-1 text-sm"
                        disabled={injectMut.isPending || clearMut.isPending}
                      />
                      <div className="flex shrink-0 gap-2">
                        <Button
                          size="sm"
                          className="flex-1 sm:flex-none"
                          icon={Syringe}
                          disabled={!injectDraft.trim() || injectMut.isPending || clearMut.isPending}
                          onClick={submitInject}
                        >
                          {injectMut.isPending ? "追加中…" : "追加上下文"}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="flex-1 text-destructive hover:text-destructive sm:flex-none"
                          icon={Trash2}
                          disabled={injectMut.isPending || clearMut.isPending}
                          onClick={() => void confirmClearSession()}
                        >
                          {clearMut.isPending ? "清空中…" : "清空上下文"}
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </TabsContent>
            </Tabs>
          ) : (
            <>
              <div className="ai-session-frame__header border-b border-b-[var(--surface-divider)] px-3 py-2.5 sm:px-4">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <PeerPlaceholderAvatar className="size-9" kind="group" />
                  <div className="min-w-0">
                    <h1 className="text-sm font-semibold">会话记录</h1>
                    <p className="text-xs text-muted-foreground">AI 对话与回复评价</p>
                  </div>
                </div>
                {refreshAction()}
              </div>
              <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center text-muted-foreground">
                <MessageSquare className="size-8 opacity-65" aria-hidden />
                <p className="text-sm font-medium text-foreground">选择一条会话</p>
                <p className="text-xs">从左侧列表选择，查看对话和回复评价</p>
              </div>
            </>
          )}
        </div>
      </div>

      <Dialog
        open={rulesOpen}
        onOpenChange={async (open) => {
          if (open || !patternDirty || await allowDiscard()) {
            setRulesOpen(open);
            if (!open) { setPatternEditor(EMPTY_PATTERN); patternBaseline.current = JSON.stringify(EMPTY_PATTERN); setTriggerFeaturesText("[]"); }
          }
        }}
      >
        <DialogContent className="flex max-h-[min(860px,calc(100dvh-32px))] w-[min(640px,calc(100vw-32px))] max-w-[min(640px,calc(100vw-32px))] gap-0 overflow-hidden bg-card p-0">
          <DialogHeader className="border-b border-[color-mix(in_srgb,var(--border)_70%,transparent)] px-4 py-3 text-left">
            <DialogTitle>行为规则（进阶）</DialogTitle>
            <DialogDescription className="text-left">
              配置特定场景的回复动作；日常维护可在「评价」中打标签
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
            <p className="text-xs text-muted-foreground">规则保存范围：{patternEditor.scope_group_id ? `群 ${patternEditor.scope_group_id}` : "全局"}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="grid gap-1 text-xs text-muted-foreground">
                规则 ID（英文短名）
                <Input
                  placeholder="例如 smalltalk_ack"
                  value={patternEditor.pattern_id}
                  onChange={(e) => setPatternEditor({ ...patternEditor, pattern_id: e.target.value })}
                />
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                人格偏好（可选，多数情况留空）
                <Input
                  placeholder="可选"
                  value={patternEditor.persona_affinity ?? ""}
                  onChange={(e) => setPatternEditor({ ...patternEditor, persona_affinity: e.target.value })}
                />
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                场景（什么情况下用）
                <AiOptionSelect
                  value={patternEditor.scene}
                  onValueChange={(v) => setPatternEditor({ ...patternEditor, scene: v || "smalltalk" })}
                  options={SCENE_SELECT_OPTIONS}
                  allowEmpty={false}
                  placeholder="选择场景"
                />
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                动作（怎么回）
                <AiOptionSelect
                  value={patternEditor.action}
                  onValueChange={(v) => setPatternEditor({ ...patternEditor, action: v || "ack_then_short_reply" })}
                  options={ACTION_SELECT_OPTIONS}
                  allowEmpty={false}
                  placeholder="选择动作"
                />
              </label>
            </div>
            <details className="rounded-pallas-md border px-3 py-2 text-xs">
              <summary className="cursor-pointer select-none text-muted-foreground">
                触发特征（可选，JSON，一般不用改）
              </summary>
              <NativeTextarea
                autoComplete="off"
                className="mt-2 min-h-[4rem] w-full rounded-pallas-md border bg-pallas-background p-2 font-mono text-xs"
                placeholder='[]'
                value={triggerFeaturesText}
                onChange={(e) => {
                  setTriggerFeaturesText(e.target.value);
                  try {
                    setPatternEditor({
                      ...patternEditor,
                      trigger_features: (() => { const value: unknown = JSON.parse(e.target.value); if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) throw new Error("invalid"); return value; })(),
                    });
                  } catch {
                    /* keep typing */
                  }
                }}
                spellCheck={false}
              />
            </details>
            <DialogFooter className="ai-history-page__pattern-edit-foot gap-2 sm:justify-between">
              <Button
                size="sm"
                variant="ghost"
                icon={Eraser}
                onClick={() => {
                  setPatternEditor(EMPTY_PATTERN);
                  setTriggerFeaturesText("[]");
                }}
              >
                清空表单
              </Button>
              <Button
                size="sm"
                icon={Save}
                iconMotion="scale"
                disabled={patternMut.isPending || !patternEditor.pattern_id.trim() || !triggerFeaturesValid}
                onClick={() => {
                  patternMut.mutate(patternEditor);
                }}
              >
                {patternMut.isPending ? "保存中…" : "保存规则"}
              </Button>
            </DialogFooter>
            <StateBlock
              loading={patternsQ.isLoading}
              error={patternsQ.error}
              empty={!patternsQ.data?.items?.length}
              emptyText="暂无行为规则"
            >
              <div className="max-h-[14rem] space-y-1 overflow-y-auto text-sm">
                {(patternsQ.data?.items || []).map((item) => (
                  <button
                    key={item.pattern_id}
                    type="button"
                    className="flex w-full items-center justify-between gap-2 rounded border px-2 py-1.5 text-left hover:bg-pallas-muted/40"
                    onClick={() => openPattern(item)}
                  >
                    <span className="min-w-0 truncate">{item.pattern_id}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{labelScene(item.scene)}</span>
                  </button>
                ))}
              </div>
            </StateBlock>
          </div>
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </div>
  );
}
