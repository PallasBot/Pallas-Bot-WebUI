import { http } from "./http";

export type DrawArchiveRow = {
  id: string;
  created_at: number;
  bot_id: string | null;
  group_id: string;
  user_id: string;
  size: number;
};

export type DrawArchiveFilter = {
  bot_id?: string;
  group_id?: string;
  user_id?: string;
  created_from?: number;
  created_to?: number;
};

export const drawArchiveQueryKey = ["draw-archive"] as const;

export async function fetchDrawArchive(filters: DrawArchiveFilter, offset: number, limit: number) {
  const { data } = await http.get<{ ok: boolean; data: { total: number; total_bytes: number; items: DrawArchiveRow[] } }>(
    "/draw-archive", { params: { ...filters, offset, limit } },
  );
  if (!data?.ok || !Array.isArray(data.data?.items)) throw new Error("当前 Bot 不支持绘图归档");
  return data.data;
}

export async function deleteDrawArchive(ids: string[]) {
  const { data } = await http.post<{ ok: boolean; data: { removed: number } }>("/draw-archive/delete", { ids });
  if (!data?.ok) throw new Error("清理归档失败");
  return data.data.removed;
}

export async function restoreDrawArchive(ids: string[]) {
  const { data } = await http.post<{ ok: boolean; data: { restored: number } }>("/draw-archive/restore", { ids });
  if (!data?.ok) throw new Error("恢复归档失败");
  return data.data.restored;
}

function imageUrl(path: string, params: Record<string, string | number | boolean | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined) query.set(key, String(value));
  return `${http.defaults.baseURL}${path}?${query}`;
}

export function drawArchiveImageUrl(id: string, options: { thumbnail?: boolean; download?: boolean } = {}) {
  return imageUrl(`/draw-archive/${encodeURIComponent(id)}/image`, options);
}

export function taskDrawImageUrl(requestId: string, botId: number, groupId: number,
  options: { thumbnail?: boolean; download?: boolean } = {}) {
  return imageUrl(`/llm/media-tasks/${encodeURIComponent(requestId)}/draw-image`, {
    bot_id: botId, group_id: groupId, ...options,
  });
}
