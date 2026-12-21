import { ChevronRight, Crosshair } from "lucide-react";
import type { MemoryGraphStats } from "@/api/memoryGraphApi";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import AiSearchInput from "@/components/ai/AiSearchInput";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ReadableRecord } from "./memoryRecordPresentation";

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

const MEMORY_RECORD_TYPES = [
  { id: "all", label: "全部记录" },
  { id: "episodes", label: "记忆条目" },
  { id: "entities", label: "实体" },
  { id: "edges", label: "关系" },
] as const;

export type MemoryRecordType = (typeof MEMORY_RECORD_TYPES)[number]["id"];

export function MemoryScopeSummary({ scopeName, stats, error }: {
  scopeName: string;
  stats: MemoryGraphStats | undefined;
  error: boolean;
}) {
  return (
    <Card className="min-w-0 shadow-none">
      <CardHeader className="border-b border-b-[var(--surface-divider)] p-4">
        <CardTitle className="flex items-center gap-1.5 text-sm"><PanelTitleIcon icon={Crosshair} />记忆范围</CardTitle>
        <CardDescription>{scopeName}</CardDescription>
      </CardHeader>
      <CardContent className="px-4 py-3">
        {stats ? (
          <dl className="space-y-2.5 text-sm">
            <div className="flex justify-between gap-2"><dt>记忆条目</dt><dd className="tabular-nums">{num(stats.episode_count).toLocaleString()}</dd></div>
            <div className="flex justify-between gap-2"><dt>{scopeName === "全部群聊及全局记忆" ? "全局图谱实体" : "图谱实体"}</dt><dd className="tabular-nums">{num(stats.entity_count).toLocaleString()}</dd></div>
            <div className="flex justify-between gap-2"><dt>{scopeName === "全部群聊及全局记忆" ? "全局图谱有效关系" : "有效关系"}</dt><dd className="tabular-nums">{num(stats.active_edge_count).toLocaleString()}</dd></div>
          </dl>
        ) : <p className="text-sm text-muted-foreground">{error ? "暂时无法读取统计" : "正在读取范围统计…"}</p>}
        <p className="mt-3 border-t border-t-[var(--surface-divider)] pt-3 text-xs leading-5 text-muted-foreground">按接口返回统计（最多 200 条），不随筛选变化</p>
      </CardContent>
    </Card>
  );
}

export function MemorySearchHit({ record, onRead }: {
  record: ReadableRecord;
  onRead: (record: ReadableRecord, trigger: HTMLButtonElement) => void;
}) {
  return (
    <button type="button" className="console-route-link flex w-full min-w-0 items-center gap-2 border px-2.5 py-2 text-left"
      onClick={({ currentTarget }) => onRead(record, currentTarget)}>
      <span className="min-w-0 flex-1">
        {record.title ? <strong className="block break-words font-medium">{record.title}</strong> : null}
        {record.content ? <span className="line-clamp-2 break-words">{record.content}</span> : null}
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </button>
  );
}

export function MemorySearchField({ label, query, onChange }: {
  label: string;
  query: string;
  onChange: (value: string) => void;
}) {
  return (
    <AiSearchInput
      className="min-w-[9rem] flex-1 basis-[12rem]"
      placeholder={`${label}…`}
      aria-label={label}
      autoComplete="off"
      value={query}
      onValueChange={onChange}
    />
  );
}

export function MemoryRecordSelect({ value, onChange }: {
  value: MemoryRecordType;
  onChange: (value: MemoryRecordType) => void;
}) {
  return (
    <Select value={value} onValueChange={(type) => onChange(type as MemoryRecordType)}>
      <SelectTrigger aria-label="记录类型" className="w-[7.5rem]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {MEMORY_RECORD_TYPES.map(({ id, label }) => (
          <SelectItem key={id} value={id}>{label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
