import { useEffect, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import type { PluginConfigField } from "@/api/console";
import type { components } from "@/api/generated/pallasConsoleOpenapi";
import { http } from "@/api/http";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type ProbeResult = components["schemas"]["SearchProbeResult"];
type ServiceHealth = components["schemas"]["SearchServiceHealth"];

function HealthSummary({ row }: { row: ServiceHealth }) {
  const { requests, successes, last_status, cooldown_seconds, consecutive_failures } = row;
  if (!requests && !last_status) return <p className="text-xs text-muted-foreground">暂无请求记录</p>;
  const labels: Record<string, string> = { ok: "成功", empty: "无结果", timeout: "超时", failed: "失败" };
  const recent = labels[last_status] ?? (/^http_\d{3}$/.test(last_status) ? `HTTP ${last_status.slice(5)}` : "未知");
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-muted-foreground">
      {cooldown_seconds > 0 && <span className="text-destructive">暂停中，剩余约 {cooldown_seconds} 秒</span>}
      {consecutive_failures > 0 && <span>连续失败 {consecutive_failures} 次</span>}
      {last_status && <span>最近{recent} · {row.last_ms} ms</span>}
      {requests > 0 && (
        <span>{requests} 次请求 · 成功率 {Math.round(successes * 1000 / requests) / 10}% · 平均 {row.average_ms} ms</span>
      )}
    </div>
  );
}

export function serviceStatus(inputs: PluginConfigField[], values: Record<string, string>) {
  const required = inputs.filter((field) => field.kind !== "bool");
  if (required.length && required.every((field) => values[field.name]?.trim())) return "已配置";
  if (inputs.some((field) => field.kind === "bool" && values[field.name] === "true")) return "匿名访问";
  return "未配置";
}

async function probeService(provider: string) {
  const { data } = await http.post<{ ok: boolean; data: ProbeResult }>(
    "/llm/tools/search/probe", { provider }, { timeout: 12000 },
  );
  if (!data.ok || !data.data || !Number.isInteger(data.data.elapsed_ms)) throw new Error("invalid_search_probe");
  const { status, count, elapsed_ms } = data.data;
  if (status === "ok") return `连接成功，返回 ${count} 条结果 · ${elapsed_ms} ms`;
  if (status === "empty") return `服务已响应，未返回结果 · ${elapsed_ms} ms`;
  if (status === "timeout") return "连接超时，稍后重试";
  if (status === "unconfigured") return "服务尚未配置，先保存再测试";
  if (status === "http_429") return "请求过于频繁，稍后重试";
  if (/^http_\d{3}$/.test(status)) return `服务返回 HTTP ${status.slice(5)}，检查密钥和访问限制`;
  return "测试失败，检查服务配置和网络";
}

type Props = {
  name: string;
  label: string;
  status: string;
  primary: boolean;
  position: number;
  expanded: boolean;
  onToggle: () => void;
  canProbe: boolean;
  health?: ServiceHealth;
  onProbed?: () => void;
  dirty: boolean;
  children: ReactNode;
};

export default function SearchServiceRow({
  name, label, status, primary, position, expanded, onToggle, canProbe, dirty, children, health, onProbed,
}: Props) {
  const probe = useMutation({ mutationFn: probeService, onSuccess: onProbed });
  const message = probe.isError ? "测试请求失败，检查控制台连接和权限" : probe.data;
  useEffect(() => {
    if (dirty) probe.reset();
  }, [dirty, probe.reset]);
  return (
    <div className="min-w-0 space-y-2 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="break-words text-sm font-medium">{label}</span>
          {primary && <Badge size="compact">主用</Badge>}
          {position > 0 && <Badge size="compact" variant="outline">备用 {position}</Badge>}
          <span className="text-xs text-muted-foreground">{status}</span>
        </div>
        <div className="ml-auto flex gap-2">
          {canProbe && (
            <Button
              type="button" size="sm" variant="outline" aria-label={`测试 ${label}`}
              disabled={dirty || status === "未配置" || probe.isPending}
              onClick={() => probe.mutate(name)}
            >
              {probe.isPending ? "测试中…" : "测试"}
            </Button>
          )}
          <Button
            type="button" size="sm" variant="secondary" aria-expanded={expanded}
            aria-label={`${expanded ? "收起" : "配置"} ${label}`} onClick={onToggle}
          >
            {expanded ? "收起" : "配置"}
          </Button>
        </div>
      </div>
      {health && !dirty && status !== "未配置" && <HealthSummary row={health} />}
      {canProbe && (dirty || message) && (
        <p className="text-xs text-muted-foreground" role="status">{dirty ? "保存配置后可测试" : message}</p>
      )}
      {expanded && <div className="grid min-w-0 gap-3 py-2">{children}</div>}
    </div>
  );
}
