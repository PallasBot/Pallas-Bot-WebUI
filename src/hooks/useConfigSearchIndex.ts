import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { http } from "@/api/http";
import type { ConfigSearchIndex } from "@/config/globalSearch";

export async function fetchConfigSearchIndex(): Promise<ConfigSearchIndex | null> {
  try {
    const { data } = await http.get<{ ok: boolean; data: ConfigSearchIndex }>("/config-search-index");
    if (!data?.ok || !Array.isArray(data.data?.fields)) throw new Error("配置索引响应异常");
    return data.data;
  } catch (error) {
    if (isAxiosError(error) && [404, 501].includes(error.response?.status ?? 0)) return null;
    throw error;
  }
}

export function useConfigSearchIndex(enabled: boolean) {
  return useQuery({
    queryKey: ["config-search-index"],
    queryFn: fetchConfigSearchIndex,
    enabled,
    staleTime: 60_000,
    retry: false,
  });
}
