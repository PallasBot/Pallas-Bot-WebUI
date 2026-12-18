import { http } from "./http";

export type ReadinessCheck = {
  id: string;
  label: string;
  status: "ok" | "missing" | "failed" | "unknown";
  reason: string;
  required: boolean;
  action?: string | null;
  reason_code?: string | null;
  capabilities?: string[];
};

export type MediaReadiness = {
  mode: "local" | "connect";
  capability_preparation_supported?: boolean;
  capabilities: Array<{
    id: "sing" | "tts" | "request" | "play";
    label: string;
    state: "ready" | "missing" | "stopped" | "error" | "unknown";
    checks: ReadinessCheck[];
    latest_failure_task_id?: string | null;
    probe_checked_at?: number | null;
    probe_expires_at?: number | null;
  }>;
  preflight: ReadinessCheck[];
};

export async function fetchMediaReadiness(): Promise<MediaReadiness> {
  const { data: body } = await http.get<{ ok?: boolean; data?: MediaReadiness }>("/ai-extension/readiness");
  if (!body?.ok || !body.data || !Array.isArray(body.data.capabilities) || !Array.isArray(body.data.preflight)) {
    throw new Error("媒体能力检查结果不可用");
  }
  return body.data;
}

export async function alignMediaToken(): Promise<{ changed: boolean; generated: boolean; restart_required: boolean }> {
  const { data: body } = await http.post("/ai-extension/runtime/token/align", {});
  if (!body?.ok || !body.data) throw new Error("共享密钥补齐失败");
  return body.data;
}

/** 显式探测；不用于页面轮询或挂载。 */
export async function probeMediaReadiness(capabilities: string[]): Promise<MediaReadiness> {
  const {data} = await http.post<{ok?: boolean; data?: MediaReadiness}>("/ai-extension/readiness/probe", { capabilities });
  if (!data?.ok || !data.data || !Array.isArray(data.data.capabilities)) throw new Error("能力探测结果不可用");
  return data.data;
}
