import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, PenLine, Plus, Search, Trash2 } from "lucide-react";
import { fetchAgentPersonFacts, saveAgentPersonFact } from "@/api/agentPlatformApi";
import {
  fetchConversationKernelRelationshipNotes,
  postConversationKernelRelationshipNoteDelete,
  postConversationKernelRelationshipNoteSetAffinity,
  postConversationKernelRelationshipNoteSetContent,
} from "@/api/console";
import { fetchFriendList } from "@/api/console";
import { useAiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import StateBlock from "@/components/StateBlock";
import { CHROME_SEARCH_INPUT } from "@/components/ChromeTools";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { pushConsoleToast } from "@/utils/consoleToast";

const AFFINITY_LEVELS: Array<{ max: number; label: string }> = [
  { max: -0.5, label: "厌恶" },
  { max: -0.15, label: "冷淡" },
  { max: 0.15, label: "陌生" },
  { max: 0.4, label: "认识" },
  { max: 0.6, label: "熟人" },
  { max: 0.8, label: "朋友" },
];

function affinityLevel(affinity: number): string {
  for (const level of AFFINITY_LEVELS) {
    if (affinity < level.max) return level.label;
  }
  return "挚友";
}

function friendDisplayName(row: { nickname?: string; remark?: string; user_id: number }): string {
  const remark = String(row.remark || "").trim();
  const nick = String(row.nickname || "").trim();
  return remark || nick || String(row.user_id);
}

function factScopeLabel(scope: string): string {
  if (scope === "group") return "本群";
  if (scope === "global") return "全局";
  return scope || "—";
}

export default function GovernancePeopleTab() {
  const { scope } = useAiGovernanceScope();
  return <PeopleForScope key={`${scope?.botId ?? ""}:${scope?.groupId ?? ""}`} />;
}

function PeopleForScope() {
  const qc = useQueryClient();
  const { confirm, confirmDialog } = useConsoleConfirm();
  const { scope } = useAiGovernanceScope();
  const botReady = scope != null;
  const groupReady = scope != null && scope.groupId != null;
  const bot = scope?.botId ?? 0;
  const group = scope?.groupId ?? null;
  const [userId, setUserId] = useState("");
  const [content, setContent] = useState("");
  const [notesSearch, setNotesSearch] = useState("");
  const [factSearch, setFactSearch] = useState("");
  const [addingFact, setAddingFact] = useState(false);

  const factsQuery = useQuery({
    queryKey: ["agent-person-facts", bot, group],
    enabled: groupReady,
    queryFn: () =>
      fetchAgentPersonFacts({
        botId: bot,
        groupId: group,
      }),
  });
  const friendsQuery = useQuery({
    queryKey: ["friend-list", bot],
    enabled: groupReady && addingFact,
    queryFn: () => fetchFriendList(bot),
  });

  const notesQuery = useQuery({
    queryKey: ["conversation-kernel-notes", bot, group, notesSearch],
    enabled: groupReady,
    queryFn: () =>
      fetchConversationKernelRelationshipNotes({
        botId: bot,
        groupId: group,
        query: notesSearch || undefined,
        limit: 80,
      }),
  });

  const notes = useMemo(() => notesQuery.data?.items || [], [notesQuery.data]);

  const saveFact = useMutation({
    mutationFn: async () => {
      if (!botReady || group == null) throw new Error("请先选择 Bot 和群聊");
      const uid = Number(userId);
      if (!/^\d+$/.test(userId.trim()) || !Number.isSafeInteger(uid) || uid <= 0) throw new Error("请输入有效的用户 QQ");
      return saveAgentPersonFact({
        botId: bot,
        groupId: group,
        userId: uid,
        content,
      });
    },
    onSuccess: async () => {
      setContent("");
      setAddingFact(false);
      pushConsoleToast("人物资料已添加", "ok");
      await qc.invalidateQueries({ queryKey: ["agent-person-facts"] });
    },
  });

  const [affinityDrafts, setAffinityDrafts] = useState<Record<string, string>>({});
  const [contentDrafts, setContentDrafts] = useState<Record<string, string>>({});
  const [editingNote, setEditingNote] = useState<number | null>(null);

  const setContentMut = useMutation({
    mutationFn: (args: { userId: number; content: string }) =>
      postConversationKernelRelationshipNoteSetContent({
        botId: bot,
        groupId: group,
        userId: args.userId,
        content: args.content,
      }),
    onSuccess: async () => {
      pushConsoleToast("关系备注已更新", "ok");
      setEditingNote(null);
      setContentDrafts({});
      await qc.invalidateQueries({ queryKey: ["conversation-kernel-notes"] });
    },
  });

  const setAffinityMut = useMutation({
    mutationFn: (args: { userId: number; affinity: number }) =>
      postConversationKernelRelationshipNoteSetAffinity({
        botId: bot,
        groupId: group,
        userId: args.userId,
        affinity: args.affinity,
      }),
    onSuccess: async (_data, vars) => {
      pushConsoleToast("好感度已更新", "ok");
      setAffinityDrafts((prev) => {
        const next = { ...prev };
        delete next[String(vars.userId)];
        return next;
      });
      await qc.invalidateQueries({ queryKey: ["conversation-kernel-notes"] });
    },
  });

  const deleteNoteMut = useMutation({
    mutationFn: (id: number) => postConversationKernelRelationshipNoteDelete({ id, botId: bot }),
    onSuccess: async () => {
      pushConsoleToast("关系笔记已删除", "ok");
      await qc.invalidateQueries({ queryKey: ["conversation-kernel-notes"] });
    },
  });

  const facts = useMemo(() => factsQuery.data?.items || [], [factsQuery.data]);
  const factFilter = factSearch.trim().toLowerCase();
  const visibleFacts = facts.filter((item) =>
    !factFilter || `${item.user_id} ${item.content ?? ""}`.toLowerCase().includes(factFilter),
  );
  const friends = useMemo(() => friendsQuery.data?.friends || [], [friendsQuery.data]);

  const friendOptions = useMemo(() => {
    const out: ComboboxOption[] = [];
    const seen = new Set<string>();
    for (const row of friends) {
      const id = String(row.user_id ?? "").trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const name = friendDisplayName(row);
      out.push({
        value: id,
        label: name !== id ? `${name}（${id}）` : id,
        triggerLabel: name || id,
        keywords: `${id} ${row.nickname || ""} ${row.remark || ""}`,
      });
    }
    const cur = userId.trim();
    if (cur && !seen.has(cur)) {
      out.push({ value: cur, label: cur, keywords: cur });
    }
    return out;
  }, [friends, userId]);

  if (!botReady) {
    return <p className="mt-4 text-sm text-muted-foreground">请先选择 Bot QQ。</p>;
  }
  if (!groupReady) {
    return <p className="mt-4 text-sm text-muted-foreground">请在顶部选择群号，以查看群内人物资料。</p>;
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 space-y-0 pb-3">
          <div className="space-y-1">
            <CardTitle className="text-base">人物资料</CardTitle>
            <CardDescription>按 QQ 查找当前群记住的称呼和其他长期信息。</CardDescription>
          </div>
          <Button type="button" variant={addingFact ? "outline" : "default"} icon={Plus} size="sm"
            aria-expanded={addingFact} aria-controls="person-fact-form"
            onClick={() => setAddingFact(!addingFact)}>
            {addingFact ? "收起表单" : "新增资料"}
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[10rem] flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input type="search" className={CHROME_SEARCH_INPUT} aria-label="搜索人物资料"
                placeholder="搜索 QQ 或资料内容…" value={factSearch} onChange={(e) => setFactSearch(e.target.value)} />
            </div>
            {!factsQuery.isError && factsQuery.data ? <span className="text-xs text-muted-foreground" role="status">{visibleFacts.length} / {facts.length} 条已载入</span> : null}
          </div>
          <div id="person-fact-form" hidden={!addingFact} className="space-y-2 rounded-pallas-md border p-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Combobox
              value={userId}
              onValueChange={setUserId}
              options={friendOptions}
              placeholder="选择或输入用户 QQ"
              searchPlaceholder="搜索好友昵称 / QQ…"
              emptyText={friendsQuery.isLoading ? "好友加载中…" : "无匹配好友"}
              allowCustom
              searchThreshold={0}
              searchCount={friends.length}
              ariaLabel="用户 QQ"
              triggerClassName="h-9 w-full min-w-0 sm:max-w-[14rem]"
              title={userId || undefined}
            />
            <Input
              placeholder="例如：希望被叫作小明"
              aria-label="人物资料内容"
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
            <Button
              icon={PenLine}
              disabled={!content.trim() || saveFact.isPending || !userId.trim()}
              onClick={() => saveFact.mutate()}
            >
              添加人物资料
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {friendsQuery.isError
              ? "无法读取好友列表，仍可直接输入 QQ。"
              : friends.length
                ? `已加载 ${friends.length} 位好友，可搜索或直接输入 QQ。`
                : "可搜索好友，或直接输入 QQ。"}
          </p>
          {saveFact.error ? <p className="text-xs text-destructive">{saveFact.error instanceof Error ? saveFact.error.message : "添加人物资料失败，请重试。"}</p> : null}
          </div>
          <StateBlock loading={factsQuery.isLoading} error={factsQuery.error}
            empty={!visibleFacts.length} emptyText={factFilter ? "没有符合搜索条件的人物资料。" : "还没有人物资料。"}>
            <ul className="divide-y rounded-pallas-md border" aria-label="人物资料列表">
              {visibleFacts.map((item) => (
                <li key={String(item.fact_id)} className="px-3 py-2.5 text-sm">
                  <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-medium">QQ {String(item.user_id)}</span>
                    <span className="text-xs text-muted-foreground">
                      {factScopeLabel(String(item.scope || ""))} · {item.status === "active" ? "生效中" : item.status ? "未生效" : "状态未知"}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{String(item.content || "")}</p>
                </li>
              ))}
            </ul>
          </StateBlock>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-1.5">
            <Heart className="size-4 text-muted-foreground" /> 关系笔记
          </CardTitle>
          <CardDescription className="flex flex-col gap-2">
            <span>查看当前群的关系备注。保存好感度后，关系等级会按新数值更新。最多显示 80 条。</span>
            <span className="relative max-w-xs">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 z-[1] size-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                strokeWidth={1.75}
                aria-hidden
              />
              <Input
                type="search"
                className={CHROME_SEARCH_INPUT}
                placeholder="搜索关系笔记…"
                aria-label="搜索关系笔记"
                autoComplete="off"
                value={notesSearch}
                onChange={(e) => setNotesSearch(e.target.value)}
              />
            </span>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <StateBlock loading={notesQuery.isLoading} error={notesQuery.error} empty={!notes.length}
            emptyText={notesSearch.trim() ? "没有符合搜索条件的关系笔记。" : "当前群还没有关系笔记。"}>
            <ul className="divide-y rounded-pallas-md border" aria-label="关系笔记列表">
              {notes.map((note) => {
                const id = Number(note.id);
                const userId = Number(note.user_id);
                const affinity = typeof note.affinity === "number" ? note.affinity : null;
                const draft = affinityDrafts[String(userId)];
                return (
                  <li
                    key={String(note.id)}
                    className="px-3 py-2.5 text-sm leading-snug"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">QQ {String(note.user_id)}</span>
                      {Number.isFinite(id) ? (
                        <div className="flex shrink-0 gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            icon={PenLine}
                            disabled={deleteNoteMut.isPending}
                            onClick={() => {
                              if (editingNote === id) {
                                setEditingNote(null);
                                setContentDrafts((prev) => {
                                  const next = { ...prev };
                                  delete next[String(userId)];
                                  return next;
                                });
                              } else {
                                setEditingNote(id);
                                setContentDrafts((prev) => ({
                                  ...prev,
                                  [String(userId)]: String(note.content || ""),
                                }));
                              }
                            }}
                          >
                            {editingNote === id ? "取消" : "编辑"}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs text-destructive"
                            icon={Trash2}
                            disabled={deleteNoteMut.isPending}
                            onClick={async () => {
                              if (await confirm({
                                title: "删除关系笔记",
                                subtitle: `删除群 ${group} 内 QQ ${userId} 的这条关系笔记？`,
                                confirmLabel: "确认删除",
                              })) deleteNoteMut.mutate(id);
                            }}
                          >
                            删除
                          </Button>
                        </div>
                      ) : null}
                    </div>
                    {editingNote === id ? (
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <Input
                          className="h-7 min-w-0 flex-1 text-sm"
                          placeholder="关系备注（不会修改好感度）"
                          aria-label={`QQ ${userId} 的关系备注`}
                          value={contentDrafts[String(userId)] ?? ""}
                          onChange={(e) =>
                            setContentDrafts((prev) => ({
                              ...prev,
                              [String(userId)]: e.target.value,
                            }))
                          }
                        />
                        <Button
                          size="sm"
                          className="h-7 px-2 text-xs"
                          disabled={
                            setContentMut.isPending || !(contentDrafts[String(userId)] ?? "").trim()
                          }
                          onClick={() => {
                            setContentMut.mutate({
                              userId,
                              content: (contentDrafts[String(userId)] ?? "").trim(),
                            });
                          }}
                        >
                          保存备注
                        </Button>
                      </div>
                    ) : note.content ? (
                      <p className="mt-1 whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]">{String(note.content)}</p>
                    ) : null}
                    {affinity != null ? (
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span className="text-xs font-medium text-muted-foreground">{affinityLevel(affinity)}</span>
                        <span className="tabular-nums text-xs text-muted-foreground">
                          好感度 {affinity > 0 ? `+${affinity.toFixed(2)}` : affinity.toFixed(2)}
                        </span>
                        <Input
                          className="h-7 w-24"
                          type="number"
                          aria-label={`QQ ${userId} 的好感度`}
                          min={-1}
                          max={1}
                          step={0.05}
                          placeholder={affinity > 0 ? `+${affinity.toFixed(2)}` : affinity.toFixed(2)}
                          value={draft ?? ""}
                          onChange={(e) =>
                            setAffinityDrafts((prev) => ({ ...prev, [String(userId)]: e.target.value }))
                          }
                        />
                        {draft != null &&
                        Number.isFinite(Number(draft)) &&
                        (Number(draft) < -1 || Number(draft) > 1) ? (
                          <span className="text-xs text-destructive">请输入 −1 到 1 之间的数值</span>
                        ) : null}
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-xs"
                          disabled={setAffinityMut.isPending || draft == null}
                          onClick={() =>
                            setAffinityDrafts((prev) => {
                              const next = { ...prev };
                              delete next[String(userId)];
                              return next;
                            })
                          }
                        >
                          撤销修改
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-xs"
                          disabled={
                            setAffinityMut.isPending ||
                            !draft?.trim() ||
                            !Number.isFinite(Number(draft)) ||
                            Number(draft) < -1 ||
                            Number(draft) > 1
                          }
                          onClick={() => {
                            const value = Number(draft);
                            if (Number.isFinite(value)) {
                              setAffinityMut.mutate({ userId, affinity: value });
                            }
                          }}
                        >
                          保存好感度
                        </Button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </StateBlock>
        </CardContent>
      </Card>
      {confirmDialog}
    </div>
  );
}
