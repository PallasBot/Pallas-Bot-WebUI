import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  fetchBotConfigs, fetchBotConfigById, fetchGroupConfigs, fetchGroupConfigById, putBotConfig, putGroupConfig,
} from "@/api/fullConsole";
import { axiosErrorDetail } from "@/api/http";
import CommonConfigForm from "@/components/CommonConfigForm";
import { useDraftProtection } from "@/components/DraftProtection";
import PageMasthead from "@/components/PageMasthead";
import StateBlock from "@/components/StateBlock";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { Textarea } from "@/components/ui/textarea";
import { pushConsoleToast } from "@/utils/consoleToast";
import "@/styles/management-pages.css";

const scopes = {
  bot: {
    label: "Bot", hint: "适用于该账号的所有群聊和私聊",
    list: async () => (await fetchBotConfigs()).map(row => row.account),
    read: fetchBotConfigById, write: putBotConfig,
  },
  group: {
    label: "群", hint: "适用于本群的所有 Bot，可输入群号后按回车",
    list: async () => (await fetchGroupConfigs(1000)).map(row => row.group_id),
    read: fetchGroupConfigById, write: putGroupConfig,
  },
};
type Scope = keyof typeof scopes;

function parseTerms(text: string) {
  const terms = new Map<string, string>();
  for (const line of text.split("\n")) {
    const word = line.trim();
    if (word && !terms.has(word.toLowerCase())) terms.set(word.toLowerCase(), word);
  }
  return [...terms.values()];
}

function WordEditor({ scope, id, lock }: { scope: Scope; id: number; lock: (locked: boolean) => void }) {
  const { label, read, write } = scopes[scope];
  const client = useQueryClient();
  const queryKey = ["inbound-terms", scope, id];
  const detail = useQuery({
    queryKey, queryFn: async () => (await read(id)).message_scrub_extra ?? null,
    retry: false, refetchOnMount: "always",
  });
  const [draft, setDraft] = useState<string | null>(null);
  const saved = detail.data?.join("\n") ?? "";
  const terms = parseTerms(draft ?? saved);
  const invalid = terms.length > 200 || terms.some(word => [...word].length > 64);
  useDraftProtection(draft !== null);

  function change(value: string | null) {
    setDraft(value);
    lock(value !== null);
  }

  const save = useMutation({
    mutationFn: async () => {
      const result = await write(id, { message_scrub_extra: terms });
      if (!result.message_scrub_extra) throw new Error("无法确认保存结果");
      return result.message_scrub_extra;
    },
    onSuccess: words => {
      client.setQueryData(queryKey, words);
      if (scope === "group") void client.invalidateQueries({ queryKey: ["group-configs"] });
      change(null);
      pushConsoleToast(`${label} ${id} 的屏蔽词已保存`, "ok");
    },
  });

  if (detail.data === null) return <p role="alert">当前后端不支持此词表，请升级 Bot</p>;
  if (detail.data?.some(word => /[\r\n]/.test(word))) {
    return <p role="alert">词表含跨行词条，为避免拆分，请先通过屏蔽词命令处理</p>;
  }
  return <StateBlock loading={detail.isLoading} error={detail.error}>
    <Textarea aria-label={`${label}屏蔽词`} rows={5} value={draft ?? saved} disabled={save.isPending}
      placeholder="每行一个词" onChange={event => change(event.target.value === saved ? null : event.target.value)} />
    <p className="text-xs text-muted-foreground">{terms.length}/200 · 每行一个词，最多 64 个字符，忽略大小写</p>
    {invalid && <p role="alert">词数或单词长度超出限制</p>}
    {save.error && <p role="alert">{axiosErrorDetail(save.error) || "保存失败"}；草稿已保留</p>}
    <div className="flex flex-wrap gap-2">
      <Button size="sm" disabled={draft === null || invalid || save.isPending || detail.isFetching}
        onClick={() => save.mutate()}>{save.isPending ? "保存中…" : `保存 ${label} 屏蔽词`}</Button>
      {draft !== null && <Button size="sm" variant="outline" disabled={save.isPending}
        onClick={() => { change(null); save.reset(); }}>撤销修改</Button>}
    </div>
  </StateBlock>;
}

function ScopedWords({ scope }: { scope: Scope }) {
  const { label, hint, list } = scopes[scope];
  const targets = useQuery({ queryKey: ["inbound-targets", scope], queryFn: list });
  const [selected, setSelected] = useState("");
  const [locked, setLocked] = useState(false);
  const value = selected || String(targets.data?.[0] ?? "");
  const valid = /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));
  return <Card className="min-w-0">
    <CardHeader>
      <CardTitle>{label}追加屏蔽词</CardTitle>
      <p className="text-sm text-muted-foreground">{hint}</p>
    </CardHeader>
    <CardContent className="space-y-3">
      <Combobox ariaLabel={`选择${label}`} value={value} disabled={locked} loading={targets.isLoading}
        options={(targets.data ?? []).map(id => ({ value: String(id), label: String(id) }))}
        allowCustom={scope === "group"} searchThreshold={0} placeholder={`选择${label}`}
        onValueChange={setSelected} />
      {targets.error && <p role="alert">列表读取失败 <Button variant="outline" size="sm" onClick={() => void targets.refetch()}>重试</Button></p>}
      {valid ? <WordEditor key={value} scope={scope} id={Number(value)} lock={dirty => {
        if (dirty) setSelected(value);
        setLocked(dirty);
      }} />
        : !targets.isLoading && <p className="text-sm text-muted-foreground">{scope === "group" ? "请输入有效群号" : "暂无 Bot 配置"}</p>}
    </CardContent>
  </Card>;
}

export default function InboundFilterPage() {
  return <div className="management-page page-viewport">
    <PageMasthead title="入站过滤" responsiveActions actions={<>
      <Button variant="outline" size="sm" asChild><Link to="/blacklist">黑名单</Link></Button>
      <Button variant="outline" size="sm" asChild><Link to="/friends-groups">好友与群聊</Link></Button>
    </>} />
    <div className="page-viewport__body space-y-4">
      <div className="space-y-1 text-sm">
        <p>全局、Bot、群词表任一命中即拦截；群消息在过滤前记录，被拦截的内容仍可能保存在聊天历史中</p>
        <p className="text-muted-foreground">各区独立保存，清空追加词不影响其他范围；复读和主动发言发送前也会检查这三层词表</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ScopedWords scope="bot" />
        <ScopedWords scope="group" />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>全局消息审查</CardTitle>
          <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">本地关键词、文件和追加词与内置词表合并匹配；在线审查仅用于复读链路</p>
        </CardHeader>
        <CardContent><CommonConfigForm sectionId="message_scrub" /></CardContent>
      </Card>
    </div>
  </div>;
}
