import { formatLocalDateTime } from "@/utils/localDateTime";
import { ChevronRight, Download, RotateCw, ShieldCheck, type LucideIcon, Music2, AudioLines, Play, Cloud } from "lucide-react";
import type { MediaReadiness, ReadinessCheck } from "@/api/mediaReadinessApi";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import type { MediaPanelId } from "@/config/mediaPanels";

import { MEDIA_REDIS_HREF } from "./mediaInstallPlan";

const STATE: Record<string, { label: string; variant: BadgeProps["variant"] }> = {
  ready: { label: "可用", variant: "success" },
  missing: { label: "待配置", variant: "warn" },
  stopped: { label: "未运行", variant: "secondary" },
  error: { label: "异常", variant: "danger" },
  unknown: { label: "待确认", variant: "secondary" },
};
const CHECK: Record<string, { label: string; variant: BadgeProps["variant"] }> = {
  ok: { label: "正常", variant: "success" },
  missing: { label: "缺少", variant: "warn" },
  failed: { label: "异常", variant: "danger" },
  unknown: { label: "未知", variant: "secondary" },
};
const ICONS: Record<string, LucideIcon> = { sing: Music2, tts: AudioLines, request: Cloud, play: Play };
const ACTIONS: Record<string, { label: string; panel?: MediaPanelId; anchor?: string; route?: string }> = {
  install_runtime: { label: "安装与运行", anchor: "media-install-runtime" },
  start_runtime: { label: "启动服务", anchor: "media-install-runtime" },
  restart_runtime: { label: "重启媒体服务", anchor: "media-install-runtime" },
  configure_runtime: { label: "运行设置", anchor: "media-install-runtime" },
  connect_runtime: { label: "连接设置", anchor: "media-connect-runtime" },
  configure_token: { label: "连接设置", anchor: "media-connect-runtime" },
  align_callback: { label: "回调设置", anchor: "media-callback-runtime" },
  install_extension: { label: "插件商店", route: "/plugin-store" },
  download_assets: { label: "媒体资产", panel: "assets" },
  enable_sing: { label: "唱歌设置", panel: "sing" },
  enable_tts: { label: "语音设置", panel: "tts" },
  restart_bot: { label: "等待重启", route: "/plugins" },
  enable_extension: { label: "启用插件", route: "/plugins" },
  configure_device: { label: "安装与运行", anchor: "media-install-runtime" },
  select_models: { label: "媒体资产", panel: "assets" },
  login_ncm: { label: "点歌设置", panel: "ncm" },
};

function CheckRows({ checks, onChoose, onRecheck }: { checks: ReadinessCheck[]; onChoose: (panel: MediaPanelId) => void; onRecheck?: () => void }) {
  const [params] = useSearchParams();
  const location = useLocation();
  const servicePanel = !params.get("panel") || ["service", "runtime", "connection"].includes(params.get("panel") || "");
  const serviceParams = new URLSearchParams(params);
  serviceParams.set("panel", "service");
  return <ul className="divide-y divide-[var(--surface-divider)] text-sm">
    {checks.map(check => {
      const state = CHECK[check.status] || CHECK.unknown;
      const redis = check.id === "redis" && check.status !== "ok";
      const action = !redis && check.action ? ACTIONS[check.action] : undefined;
      const actionStatus = check.status === "ok" ? undefined : ({ download_assets: "待下载", restart_bot: "等待重启", enable_extension: "待启用", enable_sing: "待启用", enable_tts: "待启用", recheck: "待复检", probe: "待复检" } as Record<string, string>)[check.action || ""];
      return <li key={check.id} className="flex min-w-0 items-start justify-between gap-2 py-2.5">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{check.label}</span>
            <Badge variant={state.variant} size="compact">{actionStatus || state.label}</Badge>
          </div>
          <p className="[overflow-wrap:anywhere] text-xs text-muted-foreground">{check.reason}</p>
        </div>
        {redis ? <Button size="sm" variant="outline" asChild><Link to={MEDIA_REDIS_HREF}>任务队列设置</Link></Button> : null}
        {!redis && !action && check.status !== "ok" && ["recheck", "probe"].includes(check.action || "") && onRecheck ? <Button size="sm" variant="outline" onClick={onRecheck}>复检</Button> : null}
        {action && check.status !== "ok" ? action.panel ? (
          <Button size="sm" variant="outline" onClick={() => onChoose(action.panel!)}>{action.label}</Button>
        ) : action.route ? (
          <Button size="sm" variant="outline" asChild><Link to={action.route}>{action.label}</Link></Button>
        ) : action.anchor ? (
          <Button size="sm" variant="outline" asChild>
            <Link to={{
              pathname: servicePanel ? location.pathname : "/media",
              search: servicePanel ? location.search : serviceParams.toString(),
              hash: `#${action.anchor}`,
            }}>{action.label}</Link>
          </Button>
        ) : null : null}
      </li>;
    })}
  </ul>;
}

export default function MediaReadinessPanel({ data, loading, error, refreshing, onChoose, onRecheck, capabilityFilter }: {
  data?: MediaReadiness; loading: boolean; error?: string; refreshing?: boolean;
  onChoose: (panel: MediaPanelId) => void;
  onRecheck?: () => void;
  capabilityFilter?: string[];
}) {
  const pendingChecks = data?.preflight.filter(check => check.required && check.status !== "ok").length ?? 0;
  return <Card aria-label="能力就绪">
    <CardContent className="space-y-2 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle withIcon><PanelTitleIcon icon={ShieldCheck} />能力就绪</CardTitle>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {data ? <span className="text-xs text-muted-foreground">{refreshing ? "检查中…" : data.mode === "connect" ? "连接已有服务" : "本机托管"}</span> : null}
          {onRecheck ? <Button size="sm" variant="outline" icon={RotateCw} disabled={refreshing} onClick={onRecheck}>复检</Button> : null}
        </div>
      </div>
      {error ? <p className="text-xs text-muted-foreground" role="status">{error}</p> : null}
      {loading && !data ? <ConsoleBlockSkeleton lines={3} label="检查能力中" /> : null}
      {data ? <>
        <div className="divide-y divide-[var(--surface-divider)]">
          {data.capabilities.filter(cap => !capabilityFilter || capabilityFilter.includes(cap.id)).map(cap => {
            const Icon = ICONS[cap.id] || ShieldCheck;
            const probeExpired = cap.probe_expires_at != null && cap.probe_expires_at * 1000 <= Date.now();
            const state = error || probeExpired || cap.checks.some(check => check.required && check.status !== "ok") && cap.state === "ready" ? STATE.unknown : STATE[cap.state] || STATE.unknown;
            const outstanding = cap.checks.filter(check => check.required && check.status !== "ok").length;
            return <details key={cap.id} className="group">
              <summary className="flex min-w-0 cursor-pointer list-none items-center gap-2 py-2 text-sm [&::-webkit-details-marker]:hidden">
                <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-2">
                  <span className="font-medium">{cap.label}</span>
                  {outstanding > 0 ? <span className="text-xs text-muted-foreground">{outstanding} 项待确认</span> : null}
                </span>
                <Badge variant={state.variant} size="compact">{state.label}</Badge>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
              </summary>
              <CheckRows checks={[...cap.checks].sort((a, b) => Number(a.status === "ok") - Number(b.status === "ok"))} onChoose={onChoose} onRecheck={onRecheck} />
              {cap.probe_checked_at != null ? <p className="py-1 text-xs text-muted-foreground">最近探测：{formatLocalDateTime(new Date(cap.probe_checked_at * 1000))}{probeExpired ? " · 已过期" : ""}</p> : null}
              <Button size="sm" variant="ghost" asChild><Link to={`/ai/tasks?tab=media&capability=${cap.id}&state=failed${cap.latest_failure_task_id ? `&request=${encodeURIComponent(cap.latest_failure_task_id)}` : ""}`}>最近失败任务</Link></Button>
            </details>;
          })}
          {data.preflight.length > 0 && <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-2 py-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
              <ShieldCheck className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="flex-1">环境预检</span>
              {pendingChecks > 0 && <span className="text-xs font-normal text-muted-foreground">{pendingChecks} 项待确认</span>}
              <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
            </summary>
            <CheckRows checks={data.preflight} onChoose={onChoose} onRecheck={onRecheck} />
          </details>}
        </div>
        {data.mode === "connect" ? <div className="space-y-2 border-t border-t-[var(--surface-divider)] pt-2.5">
          <p className="text-xs text-muted-foreground">Docker 媒体编排目前支持 Linux/amd64 + NVIDIA GPU，需要兼容的 Bot 镜像</p>
          <div className="console-control-row console-control-row--compact flex flex-wrap gap-2">
            <Button size="sm" variant="outline" asChild><a href="https://raw.githubusercontent.com/PallasBot/Pallas-Bot/dev/docker-compose.media.yml" target="_blank" rel="noreferrer"><Download className="size-4" aria-hidden />编排模板</a></Button>
            <Button size="sm" variant="outline" asChild><a href="https://raw.githubusercontent.com/PallasBot/Pallas-Bot/dev/config/compose.media.env.example" target="_blank" rel="noreferrer"><Download className="size-4" aria-hidden />环境示例</a></Button>
            <Button size="sm" variant="ghost" asChild><a href="https://github.com/PallasBot/Pallas-Bot/blob/dev/docs/maintainer/deploy/docker.md" target="_blank" rel="noreferrer">部署说明</a></Button>
          </div>
        </div> : null}
      </> : null}
    </CardContent>
  </Card>;
}
