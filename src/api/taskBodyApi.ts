import { useQuery } from "@tanstack/react-query";
import { http } from "./http";

export type TaskBody = {
  references?: { name: string; thumbnail: string }[];
  input_text?: string | null;
  output_text?: string | null;
  expires_at: number;
};

export type TaskBodySetting = { enabled: boolean; retention_hours: number; failed_draw_hours?: number; max_records?: number };
export const taskBodySettingKey = ["task-body-settings"] as const;

export function isTaskBodyVisible(body: TaskBody | null | undefined, enabled: boolean): body is TaskBody {
  return enabled && body != null && Number.isFinite(body.expires_at) && body.expires_at > Date.now() / 1000;
}

async function unwrap(promise: Promise<{ data: { ok?: boolean; data?: TaskBodySetting } }>) {
  const { data } = await promise;
  if (data?.ok !== true || typeof data.data?.enabled !== "boolean") throw new Error("任务正文设置暂不可用");
  return data.data;
}

export function fetchTaskBodySetting() {
  return unwrap(http.get("/llm/task-body-setting"));
}

export function updateTaskBodySetting(enabled: boolean) {
  return unwrap(http.put("/llm/task-body-setting", { enabled }));
}

export function useTaskBodySetting() {
  return useQuery({ queryKey: taskBodySettingKey, queryFn: fetchTaskBodySetting, retry: false,
    staleTime: 5000, refetchInterval: 30000, refetchOnWindowFocus: true });
}
