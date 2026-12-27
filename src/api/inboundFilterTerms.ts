import { isAxiosError } from "axios";
import { axiosErrorDetail, http } from "@/api/http";

export type FilterTermScope = "bot" | "group";
export type AppendFilterTermResult = { added: boolean; count: number };

/** The append endpoint merges against the current word list on Bot; never emulate it with a whole-list PUT. */
export async function appendFilterTerm(scope: FilterTermScope, id: number, word: string): Promise<AppendFilterTermResult> {
  const { data } = await http.post<{ ok: boolean; data: AppendFilterTermResult }>(
    "/inbound-filter/terms/append", { scope, id, word },
  );
  if (data?.ok !== true || typeof data.data?.added !== "boolean"
    || !Number.isInteger(data.data?.count) || data.data.count < 0) {
    throw new Error("无法确认添加结果");
  }
  return data.data;
}

export function filterTermError(err: unknown): string {
  if (isAxiosError(err)) {
    if (err.response?.status === 404 || err.response?.status === 405) {
      return "当前 Bot 不支持快捷添加，请升级并重启 Bot";
    }
    if (err.response?.status === 400 || err.response?.status === 422) {
      return axiosErrorDetail(err) || "词条不符合限制";
    }
  }
  return "添加失败，请检查网络或 Bot 日志后重试";
}
