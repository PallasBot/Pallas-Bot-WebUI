import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Users, History, Save, ShieldCheck } from "lucide-react";
import {
  fetchBotConfigs, fetchBotConfigById, fetchGroupConfigs, fetchGroupConfigById, putBotConfig, putGroupConfig,
} from "@/api/fullConsole";
import { axiosErrorDetail } from "@/api/http";
import { CHROME_SELECT_TRIGGER } from "@/components/ChromeTools";
import BotAccountCombobox from "@/components/BotAccountCombobox";
import CommonConfigForm from "@/components/CommonConfigForm";
import { type AiConfigSaveState } from "@/components/ai/aiConfigSaveState";
import { useDraftProtection } from "@/components/DraftProtection";
import PageMasthead from "@/components/PageMasthead";
import SegTabs from "@/components/SegTabs";
import StateBlock from "@/components/StateBlock";
import TagsInput, { type TagsInputHandle } from "@/components/config/TagsInput";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { pushConsoleToast } from "@/utils/consoleToast";
import "@/styles/management-pages.css";

const scopes = {
  bot: {
    label: "Bot", hint: "仅适用于所选 Bot 的群聊和私聊", icon: Bot,
    list: async () => (await fetchBotConfigs()).map(row => row.account),
    read: fetchBotConfigById, write: putBotConfig,
  },
  group: {
    label: "群", hint: "适用于该群的所有 Bot，可搜索或输入群号", icon: Users,
    list: async () => (await fetchGroupConfigs(1000)).map(row => row.group_id),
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
      <p className="text-xs text-muted-foreground">最多 200 个词条，每个 64 字符，忽略大小写</p>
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
  const [selected, setSelected] = useState("");
  const [locked, setLocked] = useState(false);
  const valid = /^[1-9]\d*$/.test(selected) && Number.isSafeInteger(Number(selected));
  return <Card className="min-w-0">
    <CardHeader>
      <div className="inbound-scope-header console-control-row console-control-row--compact">
        <CardTitle className="flex min-w-0 items-center gap-2"><Icon className="size-5 shrink-0" />{label} 词表</CardTitle>
        {scope === "bot" ? (
          <BotAccountCombobox ariaLabel="选择Bot" value={selected} disabled={locked} loading={targets.isLoading}
            bots={(targets.data ?? []).map(id => ({ id: String(id) }))}
            searchThreshold={0} placeholder="选择Bot" onValueChange={setSelected} />
        ) : (
          <Combobox ariaLabel="选择群" value={selected} disabled={locked} loading={targets.isLoading}
            options={(targets.data ?? []).map(id => ({ value: String(id), label: String(id) }))}
            leadingIcon={Users} allowCustom searchThreshold={0} placeholder="选择群"
            searchPlaceholder="搜索或输入群号" title={selected || undefined}
            triggerClassName={CHROME_SELECT_TRIGGER} onValueChange={setSelected} />
        )}
      </div>
      <p className="text-sm text-muted-foreground">{hint}</p>
    </CardHeader>
    <CardContent className="space-y-3">
      {targets.error && <p role="alert">列表读取失败 <Button variant="outline" size="sm" onClick={() => void targets.refetch()}>重试</Button></p>}
      {valid ? <WordEditor key={selected} scope={scope} id={Number(selected)} lock={setLocked} />
        : !targets.isLoading && <p className="text-sm text-muted-foreground py-5 text-center">
          {selected ? "请输入有效群号" : `选择${label}后查看已有屏蔽词`}
        </p>}
    </CardContent>
  </Card>;
}

function GlobalConfig() {
  const [saveState, setSaveState] = useState<AiConfigSaveState | null>(null);
  return <Card className="min-w-0">
    <CardHeader>
      <div className="inbound-scope-header">
        <CardTitle className="flex items-center gap-2"><ShieldCheck className="size-5 shrink-0" />全局消息审查</CardTitle>
        <Button size="sm" disabled={!saveState?.dirty || saveState.saving} onClick={() => saveState?.save()}>
          <Save className="size-4" />{saveState?.saving ? "保存中…" : "保存"}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">本地词表与内置词表合并匹配；在线审查仅用于复读链路</p>
    </CardHeader>
    <CardContent><CommonConfigForm sectionId="message_scrub" inlineSave={false} onSaveState={setSaveState} /></CardContent>
  </Card>;
}

export default function InboundFilterPage() {
  const [section, setSection] = useState<Section>("global");
  const [visited, setVisited] = useState<Section[]>(["global"]);
  function switchSection(value: string) {
    const next = value as Section;
    setSection(next);
    setVisited(previous => previous.includes(next) ? previous : [...previous, next]);
  }
  return <div className="management-page inbound-filter-page page-viewport-chain">
    <PageMasthead title="入站过滤" />
    <SegTabs ariaLabel="入站过滤分区" tone="accent" fullOnNarrow className="management-tabs page-viewport"
      listClassName="self-start" value={section} options={TABS} onValueChange={switchSection}>
      <div className="page-viewport__body space-y-4">
        <p className="text-sm text-muted-foreground">任一词表命中即拦截；群消息在过滤前记录，被拦截内容仍可能保存在聊天历史中</p>
        <p className="text-xs text-muted-foreground">各区独立保存；复读和主动发言发送前也检查三层词表</p>
        {visited.includes("global") && <TabsContent forceMount value="global" hidden={section !== "global"}><GlobalConfig /></TabsContent>}
        {visited.includes("bot") && <TabsContent forceMount value="bot" hidden={section !== "bot"}><ScopedWords scope="bot" /></TabsContent>}
        {visited.includes("group") && <TabsContent forceMount value="group" hidden={section !== "group"}><ScopedWords scope="group" /></TabsContent>}
      </div>
    </SegTabs>
  </div>;
}
