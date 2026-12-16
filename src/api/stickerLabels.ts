import { http } from "@/api/http";
import type { components } from "@/api/generated/pallasConsoleOpenapi";

const ROOT = "/common-config/llm/persona/sticker-labels";

export type StickerLabelFilter = "all" | "review" | "sticker" | "not_sticker";

export type StickerLabelItem = components["schemas"]["_StickerCatalogItemData"];
type StickerLabelList = components["schemas"]["_StickerCatalogData"];

export async function fetchStickerLabelItems(
  params: { status: StickerLabelFilter; q: string; limit: number; offset: number },
  signal?: AbortSignal,
): Promise<StickerLabelList> {
  const { data } = await http.get<{ ok: true; data: StickerLabelList }>(
    `${ROOT}/items`, { params, signal },
  );
  if (!Array.isArray(data?.data?.items)) throw new Error("Bot 未返回表情标签列表。");
  return data.data;
}

export async function fetchStickerLabelPreview(contentHash: string, signal: AbortSignal): Promise<Blob> {
  const { data } = await http.get<Blob>(`${ROOT}/items/${encodeURIComponent(contentHash)}/preview`, {
    responseType: "blob", signal,
  });
  if (data.type !== "image/png") throw new Error("未取得表情预览");
  return data;
}
