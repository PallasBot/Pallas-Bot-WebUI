import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import { Heart, PenLine, Plus, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { fetchAgentPersonFacts, forgetAgentPersonFact, saveAgentPersonFact } from "@/api/agentPlatformApi";
import {
  fetchConversationKernelRelationshipNotes,
  postConversationKernelRelationshipNoteDelete,
  postConversationKernelRelationshipNoteSetAffinity,
  postConversationKernelRelationshipNoteSetContent,
} from "@/api/console";
import { fetchFriendList } from "@/api/console";
import type { ConversationKernelRelationshipNote } from "@/api/pallasTypes";
import { useAiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import StateBlock from "@/components/StateBlock";
import { CHROME_SEARCH_INPUT } from "@/components/ChromeTools";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { pushConsoleToast } from "@/utils/consoleToast";
import { memorySettingsLink } from "./memoryNavigation";

const AFFINITY_LEVELS: Array<{ max: number; label: string }> = [
  { max: -0.5, label: "厌恶" },
  { max: -0.15, label: "冷淡" },
  { max: 0.15, label: "陌生" },
  { max: 0.4, label: "认识" },
  { max: 0.6, label: "熟人" },
  { max: 0.8, label: "朋友" },
];

const PROFILE_PAGE_SIZE = 50;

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

function noteSourceLabel(source: string | undefined): string {
  return ({ teach: "明确教导", observe: "对话观察", auto: "自动更新", manual: "手动维护", rage: "情绪状态" } as Record<string, string>)[
    String(source || "auto")
  ] || String(source || "自动更新");
}

type PersonFactItem = {
  fact_id?: string;
  content?: string;
  source?: string;
  scope?: string;
  status?: string;
  updated_at?: number;
};

type ProfileRow = {
  userId: number;
  note?: ConversationKernelRelationshipNote;
  facts: PersonFactItem[];
  updatedAt: number;
};

export default function GovernancePeopleTab() {
  const { scope } = useAiGovernanceScope();
  return <PeopleForScope key={`${scope?.botId ?? ""}:${scope?.groupId ?? ""}`} />;
}

function PeopleForScope() {
  const qc = useQueryClient();
  const location = useLocation();
  const { confirm, confirmDialog } = useConsoleConfirm();
  const { scope } = useAiGovernanceScope();
  const botReady = scope != null;
  const groupReady = scope != null && scope.groupId != null;
  const bot = scope?.botId ?? 0;
  const group = scope?.groupId ?? null;
  const [userId, setUserId] = useState("");
  const [content, setContent] = useState("");
  const [profileSearch, setProfileSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PROFILE_PAGE_SIZE);
  const [addingFact, setAddingFact] = useState(false);

  const factsQuery = useQuery({
    queryKey: ["agent-person-facts", bot, group],
    enabled: groupReady,
    queryFn: () =>
      fetchAgentPersonFacts({
        botId: bot,
        groupId: group,
        limit: 500,
      }),
  });
  const friendsQuery = useQuery({
    queryKey: ["friend-list", bot],
    enabled: groupReady,
    queryFn: () => fetchFriendList(bot),
  });

  const notesQuery = useQuery({
    queryKey: ["conversation-kernel-notes", bot, group, profileSearch],
    enabled: groupReady,
    queryFn: () =>
      fetchConversationKernelRelationshipNotes({
        botId: bot,
        groupId: group,
        query: profileSearch.trim() || undefined,
        limit: 200,
      }),
  });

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

  const forgetFactMut = useMutation({
    mutationFn: (factId: string) => forgetAgentPersonFact({ botId: bot, factId }),
    onSuccess: async () => {
      pushConsoleToast("稳定偏好已遗忘", "ok");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["agent-person-facts"] }),
        qc.invalidateQueries({ queryKey: ["memory-timeline"] }),
      ]);
    },
  });

  const deleteNoteMut = useMutation({
    mutationFn: (id: number) => postConversationKernelRelationshipNoteDelete({ id, botId: bot }),
    onSuccess: async () => {
      pushConsoleToast("关系笔记已删除", "ok");
      await qc.invalidateQueries({ queryKey: ["conversation-kernel-notes"] });
    },
  });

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

  const friendNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const row of friends) {
      const id = String(row.user_id ?? "").trim();
      const name = friendDisplayName(row);
      if (id && name !== id) map[id] = name;
    }
    return map;
  }, [friends]);

  const profiles = useMemo(() => {
    const byUser = new Map<number, ProfileRow>();
    const notes = (notesQuery.data?.items || []) as unknown as ConversationKernelRelationshipNote[];
    for (const note of notes) {
      const uid = Number(note.user_id);
      if (!Number.isFinite(uid) || uid <= 0) continue;
      const noteContent = String(note.content || "").trim();
      const affinity = Number(note.affinity ?? 0);
      if (!noteContent && !affinity) continue;
      byUser.set(uid, {
        userId: uid,
        note,
        facts: [],
        updatedAt: Number(note.updated_at || 0),
      });
    }
    const facts = (factsQuery.data?.items || []) as PersonFactItem[];
    for (const fact of facts) {
      const uid = Number((fact as PersonFactItem & { user_id?: unknown }).user_id ?? 0);
      if (!Number.isFinite(uid) || uid <= 0) continue;
      const row = byUser.get(uid) ?? { userId: uid, facts: [], updatedAt: 0 };
      row.facts.push(fact);
      row.updatedAt = Math.max(row.updatedAt, Number(fact.updated_at || 0));
      byUser.set(uid, row);
    }
    return [...byUser.values()].sort((left, right) => right.updatedAt - left.updatedAt || right.userId - left.userId);
  }, [notesQuery.data, factsQuery.data]);

  const filteredProfiles = useMemo(() => {
    const needle = profileSearch.trim().toLowerCase();
    if (!needle) return profiles;
    return profiles.filter((row) => {
      const haystack = [
        String(row.userId),
        friendNames[String(row.userId)] || "",
        String(row.note?.content || ""),
        ...row.facts.map((fact) => String(fact.content || "")),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [profiles, profileSearch, friendNames]);

  useEffect(() => {
    setVisibleCount(PROFILE_PAGE_SIZE);
  }, [profileSearch, bot, group]);

  const visibleProfiles = filteredProfiles.slice(0, visibleCount);

  if (!botReady) {
    return <p className="mt-4 text-sm text-muted-foreground">请先选择 Bot QQ</p>;
  }
  if (!groupReady) {
    return <p className="mt-4 text-sm text-muted-foreground">请在顶部选择群号，以查看群内人物资料</p>;
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-1.5">
              <Heart className="size-4 text-muted-foreground" /> 人物档案
            </CardTitle>
            <Button asChild variant="outline" size="sm">
              <Link to={memorySettingsLink(location.search, "relationship")}>
                <SlidersHorizontal className="size-3.5" aria-hidden />人物与好感度设置
              </Link>
            </Button>
          </div>
          <CardDescription className="flex flex-col gap-2">
            <span>
              偏好、关系备注与好感度独立维护，仅当前群生效
            </span>
            <span className="relative max-w-xs">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 z-[1] size-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                strokeWidth={1.75}
                aria-hidden
              />
              <Input
                type="search"
                className={CHROME_SEARCH_INPUT}
                placeholder="搜索人物档案…"
                aria-label="搜索人物档案"
                autoComplete="off"
                value={profileSearch}
                onChange={(e) => setProfileSearch(e.target.value)}
              />
            </span>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-medium">稳定偏好</div>
            <Button type="button" variant={addingFact ? "outline" : "default"} icon={Plus} size="sm"
              aria-expanded={addingFact} aria-controls="person-fact-form"
              onClick={() => setAddingFact(!addingFact)}>
              {addingFact ? "收起表单" : "新增偏好"}
            </Button>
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
                placeholder="例如：喜欢明日方舟；雷点：剧透"
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
              <Button
                icon={PenLine}
                disabled={!content.trim() || saveFact.isPending || !userId.trim()}
                onClick={() => saveFact.mutate()}
              >
                添加稳定偏好
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              称呼、禁称与沟通约定请写入关系备注
              <br />
              {friendsQuery.isError
                ? "无法读取好友列表，仍可直接输入 QQ"
                : friends.length
                  ? `已加载 ${friends.length} 位好友，可搜索或直接输入 QQ`
                  : "可搜索好友，或直接输入 QQ"}
            </p>
            {saveFact.error ? <p className="text-xs text-destructive">{saveFact.error instanceof Error ? saveFact.error.message : "添加人物资料失败，请重试"}</p> : null}
          </div>

          <StateBlock
            loading={notesQuery.isLoading || factsQuery.isLoading}
            error={notesQuery.error || factsQuery.error}
            empty={!filteredProfiles.length}
            emptyText={profileSearch.trim() ? "没有匹配的档案" : "还没有稳定偏好或关系备注"}
          >
            <p className="mb-2 text-xs text-muted-foreground" role="status">共 {profiles.length} 位，显示 {visibleProfiles.length} 位</p>
            <ul className="max-h-[min(32rem,65vh)] space-y-1.5 overflow-y-auto overscroll-contain pr-1">
              {visibleProfiles.map((profile) => {
                const id = Number(profile.note?.id ?? 0);
                const affinity = Number(profile.note?.affinity ?? 0);
                const draft = affinityDrafts[String(profile.userId)];
                const displayName = friendNames[String(profile.userId)];
                const editing = profile.note != null && editingNote === id;
                return (
                  <li
                    key={String(profile.userId)}
                    className="rounded-pallas-md border px-2.5 py-2 text-sm leading-snug"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0 break-words font-medium">
                        {displayName ? `${displayName}（QQ ${profile.userId}）` : `QQ ${profile.userId}`}
                      </span>
                      {profile.note != null && Number.isFinite(id) && id > 0 ? (
                        <div className="flex shrink-0 gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            icon={PenLine}
                            disabled={deleteNoteMut.isPending}
                            onClick={() => {
                              if (editing) {
                                setEditingNote(null);
                                setContentDrafts((prev) => {
                                  const next = { ...prev };
                                  delete next[String(profile.userId)];
                                  return next;
                                });
                              } else {
                                setEditingNote(id);
                                setContentDrafts((prev) => ({
                                  ...prev,
                                  [String(profile.userId)]: String(profile.note?.content || ""),
                                }));
                              }
                            }}
                          >
                            {editing ? "取消" : "编辑备注"}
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
                                subtitle: `删除群 ${group} 内 QQ ${profile.userId} 的这条关系笔记？`,
                                confirmLabel: "确认删除",
                              })) deleteNoteMut.mutate(id);
                            }}
                          >
                            删除
                          </Button>
                        </div>
                      ) : null}
                    </div>
                    {profile.note != null ? (
                      <div className="mt-1.5 space-y-1.5">
                        {editing ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <Input
                              className="h-7 min-w-0 flex-1 text-sm"
                              placeholder="关系备注（不会修改好感度）"
                              aria-label={`QQ ${profile.userId} 的关系备注`}
                              value={contentDrafts[String(profile.userId)] ?? ""}
                              onChange={(e) =>
                                setContentDrafts((prev) => ({
                                  ...prev,
                                  [String(profile.userId)]: e.target.value,
                                }))
                              }
                            />
                            <Button
                              size="sm"
                              className="h-7 px-2 text-xs"
                              disabled={
                                setContentMut.isPending || !(contentDrafts[String(profile.userId)] ?? "").trim()
                              }
                              onClick={() => {
                                setContentMut.mutate({
                                  userId: profile.userId,
                                  content: (contentDrafts[String(profile.userId)] ?? "").trim(),
                                });
                              }}
                            >
                              保存备注
                            </Button>
                          </div>
                        ) : profile.note.content ? (
                          <div className="space-y-0.5">
                            <p className="text-muted-foreground">{String(profile.note.content)}</p>
                            <p className="text-[11px] text-muted-foreground">来源：{noteSourceLabel(profile.note.source)}</p>
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground">暂无关系备注（仅记录好感度）</p>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-medium text-muted-foreground">{affinityLevel(affinity)}</span>
                          <span className="tabular-nums text-xs text-muted-foreground">
                            好感度 {affinity > 0 ? `+${affinity.toFixed(2)}` : affinity.toFixed(2)}
                          </span>
                          <Input
                            className="h-7 w-24"
                            type="number"
                            aria-label={`QQ ${profile.userId} 的好感度`}
                            min={-1}
                            max={1}
                            step={0.05}
                            placeholder={affinity > 0 ? `+${affinity.toFixed(2)}` : affinity.toFixed(2)}
                            value={draft ?? ""}
                            onChange={(e) =>
                              setAffinityDrafts((prev) => ({ ...prev, [String(profile.userId)]: e.target.value }))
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
                                delete next[String(profile.userId)];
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
                                setAffinityMut.mutate({ userId: profile.userId, affinity: value });
                              }
                            }}
                          >
                            保存好感度
                          </Button>
                        </div>
                      </div>
                    ) : null}
                    {profile.facts.length ? (
                      <div className="mt-2 space-y-1 border-t pt-1.5">
                        <div className="text-xs font-medium text-muted-foreground">稳定偏好</div>
                        <ul className="space-y-1">
                          {profile.facts.map((fact, index) => (
                            <li key={String(fact.fact_id || `${profile.userId}-${index}`)} className="flex min-w-0 items-start justify-between gap-2 text-sm leading-snug">
                              <div className="min-w-0">
                                <div className="whitespace-pre-wrap break-words">{String(fact.content || "")}</div>
                                <div className="mt-0.5 text-[11px] text-muted-foreground">
                                  {fact.source === "conversation" ? "对话观察" : fact.source === "sticker_habit" ? "表情习惯" : String(fact.source || "manual")} · {factScopeLabel(String(fact.scope || ""))} ·{" "}
                                  {fact.status === "active" ? "生效中" : fact.status ? "未生效" : "状态未知"}
                                </div>
                              </div>
                              {fact.status === "active" && fact.fact_id ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 shrink-0 px-2 text-xs text-destructive"
                                  aria-label={`遗忘偏好 ${String(fact.content || "")}`}
                                  disabled={forgetFactMut.isPending}
                                  onClick={async () => {
                                    if (await confirm({
                                      title: "遗忘稳定偏好",
                                      subtitle: `遗忘「${String(fact.content || "")}」？之后可重新观察学习`,
                                      confirmLabel: "确认遗忘",
                                    })) forgetFactMut.mutate(fact.fact_id as string);
                                  }}
                                >
                                  遗忘
                                </Button>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            {filteredProfiles.length > visibleProfiles.length ? (
              <div className="flex justify-center pt-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setVisibleCount((count) => count + PROFILE_PAGE_SIZE)}
                >
                  加载更多（剩余 {filteredProfiles.length - visibleProfiles.length} 位）
                </Button>
              </div>
            ) : null}
          </StateBlock>
        </CardContent>
      </Card>
      {confirmDialog}
    </div>
  );
}
