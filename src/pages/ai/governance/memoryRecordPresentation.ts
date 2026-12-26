import { formatLocalDateTime } from "@/utils/localDateTime";
import type { MemoryEpisode } from "@/api/memoryGraphApi";

export type ReadableRecord = {
  kind: string;
  id: string;
  title?: string;
  content: string;
  source?: string;
  sourceGroup?: number;
  time?: string;
  keywords?: string;
  editableEpisodeId?: number;
};

export function episodeRecord(item: MemoryEpisode): ReadableRecord {
  const id = Number(item.id);
  return {
    kind: "记忆条目",
    id: item.id,
    content: item.content,
    source: item.source,
    sourceGroup: item.group_id,
    time: formatTs(item.updated_at ?? item.created_at),
    keywords: item.keywords,
    editableEpisodeId: Number.isSafeInteger(id) && id > 0 ? id : undefined,
  };
}

export function relativeTimeAgo(raw: string | number | null | undefined): string {
  if (!raw) return "";
  const ts = Number(raw);
  if (!Number.isFinite(ts) || ts <= 0) return "";
  const sec = Math.max(0, Math.floor(Date.now() / 1000 - ts));
  if (sec < 60) return "刚刚";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} 分钟前`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour} 小时前`;
  const day = Math.floor(hour / 24);
  if (day < 30) return `${day} 天前`;
  const month = Math.floor(day / 30);
  if (month < 12) return `${month} 个月前`;
  return `${Math.floor(month / 12)} 年前`;
}

export function formatTs(ts?: number | null): string {
  if (!ts) return "—";
  try {
    return formatLocalDateTime(new Date(ts * 1000));
  } catch {
    return String(ts);
  }
}

export function memorySourceLabel(value: unknown): string {
  const key = String(value || "");
  const labels: Record<string, string> = {
    auto_ip_knowledge: "IP 知识",
    auto_ip_knowledg: "IP 知识",
    auto_episode: "群聊事件",
    auto_episode_summary: "群聊摘要",
    auto_episode_sum: "群聊摘要",
    episode_note: "群聊事件",
    teach: "明确教导",
    memory: "长期记忆",
  };
  return labels[key] || key || "记忆";
}
