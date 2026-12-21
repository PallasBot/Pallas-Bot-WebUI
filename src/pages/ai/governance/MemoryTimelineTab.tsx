import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Clock3 } from "lucide-react";
import { fetchConversationKernelMemoryTimeline, type MemoryTimelineEvent } from "@/api/fullConsole";
import { useAiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import AiSearchInput from "@/components/ai/AiSearchInput";
import { formatTs, relativeTimeAgo } from "./memoryRecordPresentation";
import StateBlock from "@/components/StateBlock";
import { Badge } from "@/components/ui/badge";
import "@/styles/event-timeline.css";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const categories = [
  { id: "all", label: "全部记录" },
  { id: "memory", label: "记忆条目" },
  { id: "observation", label: "群聊发现" },
  { id: "person", label: "人物偏好" },
  { id: "relationship", label: "关系备注" },
  { id: "summary", label: "会话回顾" },
  { id: "preference", label: "对话约束" },
] as const;

const categoryLabels: Record<string, string> = Object.fromEntries(categories.slice(1).map((item) => [item.id, item.label]));
const actionLabels: Record<string, string> = {
  created: "新增",
  updated: "更新",
  corrected: "修正",
  forgotten: "遗忘",
  restored: "恢复",
  cleared: "清空",
  accepted: "已采纳",
  pending: "待确认",
  conflict: "有冲突",
  merged: "已合并",
  write_failed: "写入失败",
  active: "生效中",
  frozen: "已冻结",
  summarized: "已生成",
  deleted: "已删除",
};
const sourceLabels: Record<string, string> = {
  auto_ip_knowledge: "自动提炼 IP 知识",
  auto_episode: "群聊事件",
  auto_episode_summary: "群聊摘要",
  auto_episode_sum: "群聊摘要",
  auto_ip_knowledg: "IP 知识",
  teach: "明确教导",
  manual: "手动维护",
  conversation: "对话观察",
  sticker_habit: "表情习惯",
  observe: "对话观察",
  auto: "自动更新",
  summary: "会话回顾",
};

function sourceLabel(value: unknown): string {
  const key = String(value || "");
  return sourceLabels[key] || key || "记忆";
}

export default function MemoryTimelineTab() {
  const { scope } = useAiGovernanceScope();
  const bot = scope?.botId ?? 0;
  const group = scope?.groupId ?? null;
  const [view, setView] = useState<"changes" | "all">("changes");
  const changesOnly = view === "changes";
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const list = useQuery({
    queryKey: ["memory-timeline", bot, group, view, category, query.trim()],
    enabled: bot > 0,
    queryFn: () =>
      fetchConversationKernelMemoryTimeline({
        botId: bot,
        groupId: group,
        category: category === "all" ? "" : category,
        query: query.trim(),
        limit: 100,
        changesOnly,
      }),
  });
  if (!bot) return <p className="text-sm text-muted-foreground">请先选择机器人</p>;
  const returned = list.data?.items ?? [];
  const items = changesOnly ? returned.filter((item) => item.source === "audit") : returned;
  const legacyLimited = changesOnly && list.data?.changes_only !== true && returned.length >= (list.data?.limit ?? 100);
  return (
    <div className="space-y-3">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <PanelTitleIcon icon={Clock3} /> 记忆变更
          </CardTitle>
          <CardDescription>
            按时间查看新增、修正、审核与遗忘；可切换包含当前状态快照
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-0 basis-36 grow sm:max-w-44">
              <Select value={view} onValueChange={(value) => {
                setView(value === "all" ? "all" : "changes");
                setExpanded(null);
              }}>
                <SelectTrigger aria-label="显示范围"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="changes">仅变更</SelectItem>
                  <SelectItem value="all">含状态快照</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0 basis-44 grow sm:max-w-56">
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger aria-label="筛选记忆类型">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((item) => (
                    <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <AiSearchInput
              className="min-w-0 flex-[2] basis-56"
              aria-label="搜索记忆变更"
              placeholder="搜索记录内容"
              value={query}
              onValueChange={setQuery}
            />
            <span className="text-xs text-muted-foreground">
              {list.isFetching ? "正在读取…" : list.isError ? "暂时无法读取" : `显示 ${items.length} 条`}
            </span>
          </div>
          {legacyLimited && <p className="text-xs text-muted-foreground">旧版 Bot 仅在返回的最近记录中筛选变更</p>}
          <StateBlock loading={list.isLoading} error={list.error} empty={!items.length}
            emptyText={changesOnly ? "没有匹配的变更记录；可切换查看状态快照" : "暂无记忆记录"}>
            <ul className="ai-memory-timeline event-timeline">
              {items.map((item) => (
                <TimelineItem
                  key={item.id}
                  item={item}
                  showSource={!changesOnly}
                  open={expanded === item.id}
                  onToggle={() => setExpanded((current) => current === item.id ? null : item.id)}
                />
              ))}
            </ul>
          </StateBlock>
        </CardContent>
      </Card>
    </div>
  );
}

function TimelineItem({ item, showSource, open, onToggle }: { item: MemoryTimelineEvent; showSource: boolean; open: boolean; onToggle: () => void }) {
  const metadata = item.metadata || {};
  const evidence = Array.isArray(metadata.evidence) ? metadata.evidence : [];
  return (
    <li data-action={item.action} className="min-w-0 text-sm">
      <Button
        type="button"
        variant="ghost"
        className="h-auto w-full min-w-0 items-start justify-start gap-2 whitespace-normal p-0 text-left font-normal hover:bg-transparent"
        aria-expanded={open}
        onClick={onToggle}
      >
        {open ? <ChevronDown className="mt-0.5 size-4 shrink-0" aria-hidden /> : <ChevronRight className="mt-0.5 size-4 shrink-0" aria-hidden />}
        <span className="min-w-0 flex-1 space-y-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <Badge variant="secondary">{categoryLabels[item.category] || item.category}</Badge>
            <span className="event-tag">{actionLabels[item.action] || item.action}</span>
            {showSource && item.source === "state" ? <span className="text-xs text-muted-foreground">状态快照</span> : null}
            {item.group_id ? <span className="text-xs text-muted-foreground">群 {item.group_id}</span> : <span className="text-xs text-muted-foreground">全部范围</span>}
            <span className="ml-auto text-xs text-muted-foreground" title={formatTs(item.time)}>{relativeTimeAgo(item.time) || "—"}</span>
          </span>
          <span className="block break-words font-medium">{item.title || item.summary}</span>
        </span>
      </Button>
      {open ? (
        <div className="mt-2 space-y-2 pl-6 text-xs text-muted-foreground">
          <p className="whitespace-pre-wrap break-words text-sm text-foreground">{item.summary || item.title}</p>
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {metadata.source ? <span>来源：{sourceLabel(metadata.source)}</span> : null}
            {metadata.user_id ? <span>用户：{String(metadata.user_id)}</span> : null}
            {metadata.entry_id ? <span>条目 ID：{String(metadata.entry_id)}</span> : null}
            {metadata.fact_id ? <span>偏好 ID：{String(metadata.fact_id)}</span> : null}
            {metadata.observation_id ? <span>观察 ID：{String(metadata.observation_id)}</span> : null}
            {metadata.count ? <span>证据数：{String(metadata.count)}</span> : null}
            {metadata.confidence ? <span>观察权重：{Number(metadata.confidence).toFixed(2)}</span> : null}
          </div>
          {typeof metadata.old_content === "string" && metadata.old_content ? (
            <div className="rounded border px-2 py-1.5">
              <div className="font-medium text-foreground">修改前</div>
              <div className="whitespace-pre-wrap break-words">{metadata.old_content}</div>
            </div>
          ) : null}
          {evidence.length ? (
            <div className="space-y-1">
              <div className="font-medium text-foreground">发言证据</div>
              {(evidence as Array<Record<string, unknown>>).map((row, index) => (
                <blockquote className="border-l-2 pl-2" key={index}>
                  {String(row.user || "")} · {formatTs(Number(row.time || 0))}：{String(row.text || "")}
                </blockquote>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
