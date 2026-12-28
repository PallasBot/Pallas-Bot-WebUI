import { queryKeys } from "@/api/queryKeys";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { Bot, Users, History, Save, ShieldCheck } from "lucide-react";
import {
  fetchBotConfigs, fetchBotConfigById, fetchGroupConfigs, fetchGroupConfigById, putBotConfig, putGroupConfig, fetchInstances, fetchGroupList,
} from "@/api/fullConsole";
import { axiosErrorDetail } from "@/api/http";
import { CHROME_SELECT_TRIGGER } from "@/components/ChromeTools";
import BotAccountCombobox from "@/components/BotAccountCombobox";
import PluginConfigWorkspace, { type PluginConfigWorkspaceHandle, type PluginConfigWorkspaceStatus } from "@/components/PluginConfigWorkspace";
import type { GroupListData } from "@/api/pallasTypes";
import { useLocation } from "react-router-dom";
import { useDraftProtection } from "@/components/DraftProtection";
import PageMasthead from "@/components/PageMasthead";
import SegTabs from "@/components/SegTabs";
import StateBlock from "@/components/StateBlock";
import TagsInput, { type TagsInputHandle } from "@/components/config/TagsInput";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { pushConsoleToast } from "@/utils/consoleToast";
import "@/styles/management-pages.css";

const GROUP_CONFIG_LIMIT = 10_000;
const GROUP_LIST_CONCURRENCY = 4;
const GROUP_LIST_STALE_MS = 5 * 60_000;
const groupCollator = new Intl.Collator("zh-CN");

// Share the existing per-Bot query cache, but avoid a simultaneous request to every Bot.
let activeGroupLists = 0;
const waitingGroupLists: Array<() => void> = [];
async function fetchInboundGroupList(id: string, signal: AbortSignal) {
  if (activeGroupLists >= GROUP_LIST_CONCURRENCY) {
    await new Promise<void>(resolve => waitingGroupLists.push(resolve));
  } else {
    activeGroupLists += 1;
  }
  try {
    if (signal.aborted) throw signal.reason;
    return await fetchGroupList(Number(id));
  } finally {
    const next = waitingGroupLists.shift();
    if (next) next();
    else activeGroupLists -= 1;
  }
}

function combineGroupLists(results: UseQueryResult<GroupListData>[]) {
  return {
    lists: results.flatMap(result => result.data ? [result.data] : []),
    loading: results.some(result => result.isFetching),
    incomplete: results.some(result => result.isError || result.data?.error || result.data?.truncated),
  };
}

const scopes = {
  bot: {
    label: "Bot", hint: "仅适用于所选 Bot 的群聊和私聊", icon: Bot,
    list: async () => (await fetchBotConfigs()).map(row => row.account),
    read: fetchBotConfigById, write: putBotConfig,
  },
  group: {
    label: "群", hint: "词表适用于该群所有 Bot；可直接输入群号", icon: Users,
    list: async () => (await fetchGroupConfigs(GROUP_CONFIG_LIMIT)).map(row => row.group_id),
    read: fetchGroupConfigById, write: putGroupConfig,
  },
};
type Scope = keyof typeof scopes;
type Section = "global" | Scope;
const TABS = [
  { value: "global", label: "全局配置" },
  { value: "bot", label: "Bot 词表" },
  { value: "group", label: "群词表" },
];

function uniqueTerms(values: string[]) {
  const seen = new Set<string>();
  return values.filter(word => {
    const key = word.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
function invalidTerms(terms: string[]) {
  return terms.length > 200 || terms.some(word => [...word].length > 64);
}

function WordEditor({ scope, id, lock }: { scope: Scope; id: number; lock: (locked: boolean) => void }) {
  const { label, read, write } = scopes[scope];
  const client = useQueryClient();
  const queryKey = ["inbound-terms", scope, id];
  const detail = useQuery({
    queryKey, queryFn: async () => (await read(id)).message_scrub_extra ?? null,
    retry: false, refetchOnMount: "always",
  });
  const [draft, setDraft] = useState<string[] | null>(null);
  const [pending, setPending] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);
  const [batch, setBatch] = useState("");
  const [editorVersion, setEditorVersion] = useState(0);
  const tagsRef = useRef<TagsInputHandle>(null);
  const saved = detail.data ?? [];
  const terms = draft ?? saved;
  const batchTerms = batch.split("\n").map(word => word.trim()).filter(Boolean);
  const invalid = invalidTerms(uniqueTerms([...terms, ...batchTerms]));
  const dirty = draft !== null || pending || Boolean(batch.trim());
  useDraftProtection(dirty);

  function change(value: string[] | null) {
    const normalized = value === null ? null : uniqueTerms(value);
    const next = normalized !== null && JSON.stringify(normalized) !== JSON.stringify(saved) ? normalized : null;
    setDraft(next);
  }

  function reset() {
    setPending(false);
    setBatch("");
    setEditorVersion(version => version + 1);
    change(null);
  }

  const save = useMutation({
    mutationFn: async (words: string[]) => {
      const result = await write(id, { message_scrub_extra: words });
      if (!result.message_scrub_extra) throw new Error("无法确认保存结果");
      return result.message_scrub_extra;
    },
    onSuccess: words => {
      client.setQueryData(queryKey, words);
      if (scope === "group") void client.invalidateQueries({ queryKey: ["group-configs"] });
      reset();
      pushConsoleToast(`${label} ${id} 的屏蔽词已保存`, "ok");
    },
  });

  useEffect(() => lock(dirty || save.isPending), [dirty, lock, save.isPending]);

  function collect() {
    const words = uniqueTerms([...(tagsRef.current?.flush() ?? terms), ...batchTerms]);
    change(words);
    setPending(false);
    setBatch("");
    return words;
  }

  if (detail.data === null) return <p role="alert">当前后端不支持此词表，请升级 Bot</p>;
  return <StateBlock loading={detail.isLoading} error={detail.error}>
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">屏蔽词 <span className="text-muted-foreground font-normal">{terms.length}/200</span></span>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" disabled={save.isPending} aria-expanded={batchOpen}
            onClick={() => setBatchOpen(open => !open)}>{batchOpen ? "收起" : "批量添加"}</Button>
          <Button variant="ghost" size="sm" disabled={save.isPending || !terms.length && !pending && !batch.trim()}
            onClick={() => { setPending(false); setBatch(""); setEditorVersion(version => version + 1); change([]); }}>清空词条</Button>
        </div>
      </div>
      <TagsInput key={editorVersion} ref={tagsRef} variant="stacked" className="inbound-word-tags"
        ariaLabel={`${label}屏蔽词`} value={terms} disabled={save.isPending}
        onChange={change}
        onPendingChange={setPending}
        placeholder="输入词条，回车添加" />
      {batchOpen && <div className="space-y-2">
        <Textarea aria-label="批量添加词条" rows={4} value={batch} disabled={save.isPending}
          placeholder="每行一个词条，也可直接粘贴"
          onChange={event => setBatch(event.target.value)} />
        <Button size="sm" variant="outline" disabled={!batch.trim() || save.isPending || invalid} onClick={collect}>添加词条</Button>
      </div>}
      <p className="text-xs text-muted-foreground">最多 200 条，每条 64 字符，忽略大小写</p>
      {invalid && <p role="alert" className="text-sm text-destructive">词数或词条长度超出限制</p>}
      {save.error && <p role="alert" className="text-sm text-destructive">{axiosErrorDetail(save.error) || "保存失败"}；草稿已保留</p>}
      <div className="flex flex-wrap items-center gap-2 border-t pt-3">
        <Button size="sm" disabled={!dirty || invalid || save.isPending || detail.isFetching}
          onClick={() => { const words = collect(); if (!invalidTerms(words)) save.mutate(words); }}>
          <Save className="size-4" />{save.isPending ? "保存中…" : `保存 ${label} 屏蔽词`}
        </Button>
        {dirty && <Button size="sm" variant="ghost" disabled={save.isPending}
          onClick={() => { reset(); save.reset(); }}><History className="size-4" />撤销修改</Button>}
      </div>
    </div>
  </StateBlock>;
}

function ScopedWords({ scope }: { scope: Scope }) {
  const { label, hint, list, icon: Icon } = scopes[scope];
  const targets = useQuery({ queryKey: ["inbound-targets", scope], queryFn: list });
  const client = useQueryClient();
  const instances = useQuery({ queryKey: queryKeys.instances, queryFn: () => fetchInstances(), retry: false });
  const botOptions = useMemo(() => {
    const data = instances.data;
    const ids = new Set([
      ...(scope === "bot" ? targets.data ?? [] : []).map(String),
      ...(data?.db_bot_configs ?? []).map(row => String(row.account)),
      ...(data?.nonebot_bots ?? []).map(row => String(row.self_id)),
    ]);
    return [...ids].map(id => ({ id, nickname: data?.bot_profiles?.[id]?.nickname?.trim()
      || data?.nonebot_bots?.find(row => String(row.self_id) === id)?.nickname?.trim() || "" }));
  }, [instances.data, targets.data, scope]);
  const connectedBotIds = [...new Set((instances.data?.nonebot_bots ?? [])
    .filter(row => row.online !== false && /^[1-9]\d*$/.test(String(row.self_id)) && Number.isSafeInteger(Number(row.self_id)))
    .map(row => String(row.self_id)))];
  const joinedGroups = useQueries({
    queries: scope === "group" ? connectedBotIds.map(id => ({
      queryKey: ["group-list", id],
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchInboundGroupList(id, signal),
      staleTime: GROUP_LIST_STALE_MS, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false,
    })) : [],
    combine: combineGroupLists,
  });
  const [selected, setSelected] = useState("");
  const [locked, setLocked] = useState(false);
  const groupOptions = useMemo<ComboboxOption[]>(() => {
    if (scope !== "group") return [];
    const groups = new Map<string, string>();
    for (const id of targets.data ?? []) groups.set(String(id), "");
    // Reuse any recently loaded group-list metadata without requesting each account.
    const cached = client.getQueriesData<GroupListData>({ queryKey: ["group-list"] });
    for (const [, data] of cached) {
      for (const row of data?.groups ?? []) {
        const id = String(row.group_id);
        if (groups.has(id) && row.group_name?.trim()) groups.set(id, row.group_name.trim());
      }
    }
    for (const list of joinedGroups.lists) {
      for (const row of list.groups ?? []) {
        const id = String(row.group_id);
        groups.set(id, row.group_name?.trim() || groups.get(id) || "");
      }
    }
    if (selected && !groups.has(selected)) groups.set(selected, "");
    return [...groups].sort(([idA, nameA], [idB, nameB]) =>
      Number(Boolean(nameB)) - Number(Boolean(nameA)) || groupCollator.compare(nameA, nameB) || Number(idA) - Number(idB),
    ).map(([value, name]) => ({
      value, label: name ? `${name}（${value}）` : value,
      triggerLabel: name || value, keywords: `${name} ${value}`,
    }));
  }, [client, scope, targets.data, joinedGroups.lists, selected]);
  const selectedGroupLabel = groupOptions.find(option => option.value === selected)?.label;
  const valid = /^[1-9]\d*$/.test(selected) && Number.isSafeInteger(Number(selected));
  const groupListStatus = instances.isLoading || joinedGroups.loading || targets.isLoading
    ? "群名单加载中，已载入群仍可选择"
    : instances.error || joinedGroups.incomplete || (targets.data?.length ?? 0) >= GROUP_CONFIG_LIMIT
      ? "部分群名单未完整载入，可按群号选择"
      : connectedBotIds.length === 0 ? "暂无在线 Bot，仅显示已知群" : "";
  return <Card className="min-w-0">
    <CardHeader>
      <div className="inbound-scope-header console-control-row console-control-row--compact">
        <CardTitle className="flex min-w-0 items-center gap-2"><Icon className="size-5 shrink-0" />{label} 词表</CardTitle>
        {scope === "bot" ? (
          <BotAccountCombobox ariaLabel="选择Bot" value={selected} disabled={locked} loading={targets.isLoading || instances.isLoading}
            bots={botOptions}
            searchThreshold={0} placeholder="选择Bot" onValueChange={setSelected} />
        ) : (
          <Combobox ariaLabel="选择群" value={selected} disabled={locked}
              options={groupOptions}
              leadingIcon={Users} allowCustom searchThreshold={0} maxVisibleOptions={200} placeholder="选择群"
              searchPlaceholder="搜索群名或输入群号" title={typeof selectedGroupLabel === "string" ? selectedGroupLabel : selected || undefined}
              triggerClassName={CHROME_SELECT_TRIGGER} onValueChange={setSelected} />
        )}
      </div>
      <p className="text-sm text-muted-foreground">{hint}</p>
      {scope === "group" && groupListStatus && <p role="status" className="text-xs text-muted-foreground">{groupListStatus}</p>}
    </CardHeader>
    <CardContent className="space-y-3">
      {targets.error && <p role="alert">列表读取失败 <Button variant="outline" size="sm" onClick={() => void targets.refetch()}>重试</Button></p>}
      {valid ? <WordEditor key={selected} scope={scope} id={Number(selected)} lock={setLocked} />
        : !targets.isLoading && <p className="text-sm text-muted-foreground py-5 text-center">
          {selected ? "请输入有效群号" : `选择 ${label} 后查看词条`}
        </p>}
    </CardContent>
  </Card>;
}

function GlobalConfig() {
  const [saveState, setSaveState] = useState<PluginConfigWorkspaceStatus | null>(null);
  const workspace = useRef<PluginConfigWorkspaceHandle>(null);
  return <Card className="min-w-0">
    <CardHeader>
      <div className="inbound-scope-header">
        <CardTitle className="flex items-center gap-2"><ShieldCheck className="size-5 shrink-0" />全局消息审查</CardTitle>
        <Button size="sm" disabled={!saveState?.saveDirty || saveState.saving} onClick={() => void workspace.current?.save()}>
          <Save className="size-4" />{saveState?.saving ? "保存中…" : "保存"}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">本地词表与内置词表合并匹配；在线审查仅用于复读链路</p>
    </CardHeader>
    <CardContent><PluginConfigWorkspace ref={workspace} pluginName="pb_core" compact coreSection="message_scrub" onStatusChange={setSaveState} /></CardContent>
  </Card>;
}

export default function InboundFilterPage() {
  const location = useLocation();
  const [section, setSection] = useState<Section>("global");
  useEffect(() => { if (new URLSearchParams(location.search).has("field")) setSection("global"); }, [location.key, location.search]);
  const [visited, setVisited] = useState<Section[]>(["global"]);
  function switchSection(value: string) {
    const next = value as Section;
    setSection(next);
    setVisited(previous => previous.includes(next) ? previous : [...previous, next]);
  }
  return <div className="inbound-filter-page page-fill page-viewport-chain">
    <PageMasthead title="入站过滤" />
    <SegTabs ariaLabel="入站过滤分区" tone="accent" fullOnNarrow className="page-fill page-viewport"
      listClassName="self-start" value={section} options={TABS} onValueChange={switchSection}>
      <div className="page-viewport__body">
        <p className="text-sm text-muted-foreground">三层词表独立保存，任一命中即拦截；复读与主动发言发送前也检查词表；群消息先记录后过滤，拦截内容仍可能留在聊天历史</p>
        {visited.includes("global") && <TabsContent className="mt-0" forceMount value="global" hidden={section !== "global"}><GlobalConfig /></TabsContent>}
        {visited.includes("bot") && <TabsContent className="mt-0" forceMount value="bot" hidden={section !== "bot"}><ScopedWords scope="bot" /></TabsContent>}
        {visited.includes("group") && <TabsContent className="mt-0" forceMount value="group" hidden={section !== "group"}><ScopedWords scope="group" /></TabsContent>}
      </div>
    </SegTabs>
  </div>;
}
