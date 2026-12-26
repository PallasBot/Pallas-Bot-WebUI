import { formatLocalDateTime } from "@/utils/localDateTime";
import ConsolePagerBar from "@/components/ConsolePagerBar";
import { useConsoleLocalPager } from "@/hooks/useConsoleLocalPager";
import { slicePage } from "@/utils/paginate";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, ClipboardCheck } from "lucide-react";
import { fetchObservations, reviewObservation, type Observation } from "@/api/agentPlatformApi";
import AiSearchInput from "@/components/ai/AiSearchInput";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";

const kinds = { ip: "IP 知识", person: "人物偏好", group: "群内说法" };
const states = { pending: "待确认", conflict: "有冲突", accepted: "已采纳", publishing: "写入中" };
const date = (seconds: number) => formatLocalDateTime(new Date(seconds * 1000));
const ALL_FILTER = "all";

export function ObservationReview({ bot, group }: { bot: number; group: number }) {
  const [filter, setFilter] = useState(ALL_FILTER);
  const [query, setQuery] = useState("");
  const qc = useQueryClient();
  const key = ["observations", bot, group];
  const list = useQuery({ queryKey: key, queryFn: () => fetchObservations(bot, group) });
  const mutation = useMutation({
    mutationFn: reviewObservation,
    onSettled: async () => {
      await Promise.all([key, ["agent-person-facts"], ["memory-graph-episodes"], ["memory-timeline"]].map(
        (queryKey) => qc.invalidateQueries({ queryKey }),
      ));
    },
  });
  const rows = list.data ?? [];
  const visible = rows.filter(r => (filter === ALL_FILTER || filter === r.kind || filter === r.status)
    && `${r.content} ${r.user}`.includes(query.trim()));
  const pager = useConsoleLocalPager(visible.length, JSON.stringify([bot, group, filter, query]));
  const filters = Object.entries({ ...kinds, ...states });
  return (
    <Card className="min-w-0" role="region" aria-label="群聊发现">
      <CardHeader className="gap-1 px-3 pb-2 pt-3 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle density="compact" withIcon className="font-semibold">
            <PanelTitleIcon icon={ClipboardCheck} />
            群聊发现
          </CardTitle>
          <span className="text-xs text-muted-foreground">群 {group}</span>
        </div>
        <CardDescription>近 30 天从群聊提炼的内容，尚未写入记忆</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2 px-3 pb-3 text-sm sm:px-4">
        <div className="flex flex-wrap gap-2">
          <div className="min-w-0 basis-44 grow sm:max-w-56">
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger aria-label="筛选群聊发现">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_FILTER}>全部（{rows.length}）</SelectItem>
                {filters.map(([id, name]) => (
                  <SelectItem key={id} value={id}>
                    {name}（{rows.filter(r => r.kind === id || r.status === id).length}）
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <AiSearchInput className="min-w-0 flex-1 basis-44" aria-label="搜索群聊发现" placeholder="搜索内容或人物 QQ" value={query} onValueChange={setQuery} />
        </div>
        {list.isError ? <p role="alert" className="py-2 text-muted-foreground">暂时无法读取群聊发现，请检查服务端版本</p> : list.isLoading ? <p role="status" className="py-2 text-muted-foreground">正在读取…</p> : !visible.length && <p className="py-2 text-muted-foreground">{rows.length ? "没有匹配的记录" : "最近 30 天暂无群聊发现"}</p>}
        {mutation.isError && <p role="alert">操作失败，记录可能已更新</p>}
        {slicePage(visible, pager.page, pager.pageSize).map(row => (
          <ObservationItem key={`${row.id}:${row.version}`} row={row} rows={rows} busy={mutation.isPending}
            submit={(action, content, target) => mutation.mutate({
              bot_id: bot, group_id: group, id: row.id, version: row.version, action, content, target,
            })} />
        ))}
        {pager.showPager && <ConsolePagerBar {...pager} />}
      </CardContent>
    </Card>
  );
}

function ObservationItem({ row, rows, busy, submit }: {
  row: Observation; rows: Observation[]; busy: boolean;
  submit: (action: "confirm" | "forget" | "merge", content: string, target: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(row.content);
  const [target, setTarget] = useState("");
  const { confirm, confirmDialog } = useConsoleConfirm();
  const options = rows.filter(r => r.id !== row.id && r.user === row.user && r.kind === row.kind && r.status === "pending");
  return (
    <div className="min-w-0 border-t border-pallas-border [overflow-wrap:anywhere]">
      <Button
        type="button"
        variant="ghost"
        className="h-auto w-full min-w-0 justify-start gap-2 whitespace-normal px-2 py-2 text-left font-normal"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-foreground">{row.content}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span>{kinds[row.kind]}{row.user ? ` · QQ ${row.user}` : ""}</span>
            {row.status === "conflict" || row.status === "pending" ? (
              <Badge variant={row.status === "conflict" ? "warn" : "outline"} size="compact">{states[row.status]}</Badge>
            ) : <span>{states[row.status]}</span>}
          </span>
        </span>
        {open ? <ChevronDown className="size-4 shrink-0" aria-hidden /> : <ChevronRight className="size-4 shrink-0" aria-hidden />}
      </Button>
      {open ? <>
        <p className="my-2 text-muted-foreground">首次 {date(row.created)} · 更新 {date(row.updated)} · {row.count} 条证据 · 观察权重 {row.confidence.toFixed(2)}</p>
        {row.conflict && <p>冲突记录：{rows.find(r => r.id === row.conflict)?.content || "已移除"}</p>}
        {row.evidence.map((e, i) => <blockquote className="my-1 border-l-2 pl-2" key={i}>{e.user} · {date(e.time)}：{e.text}</blockquote>)}
        {(row.status === "pending" || row.status === "conflict") && (
          <div className="mt-2 flex min-w-0 flex-wrap gap-2">
            {row.kind === "ip" || row.kind === "person" ? <>
              <Textarea className="min-h-20 w-full min-w-0" aria-label="更正候选内容" maxLength={500} value={text} onChange={e => setText(e.target.value)} />
              <Button disabled={busy || !text.trim()} onClick={() => submit("confirm", text, "")}>确认写入</Button>
            </> : <p>群内用语请在黑话库维护</p>}
            <Button variant="outline" disabled={busy} onClick={async () => {
              if (await confirm({
                title: "遗忘候选",
                subtitle: "遗忘这条候选及其证据？相同内容将不再进入审核",
                confirmLabel: "遗忘",
                confirmVariant: "destructive",
              })) submit("forget", "", "");
            }}>遗忘</Button>
            {!!options.length && <>
              <div className="w-full min-w-0">
                <Select value={target || "none"} onValueChange={(value) => setTarget(value === "none" ? "" : value)}>
                  <SelectTrigger aria-label="合并目标">
                    <SelectValue placeholder="合并到另一条待确认记录…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">合并到另一条待确认记录…</SelectItem>
                    {options.map(r => <SelectItem key={r.id} value={r.id}>{r.content}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <Button variant="outline" disabled={busy || !target} onClick={() => submit("merge", "", target)}>合并证据</Button>
            </>}
          </div>
        )}
      </> : null}
      {confirmDialog}
    </div>
  );
}
