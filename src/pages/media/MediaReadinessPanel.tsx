import { formatLocalDateTime } from "@/utils/localDateTime";
import {
  AlertTriangle,
  AudioLines,
  CheckCircle2,
  ChevronRight,
  Clock,
  Cloud,
  Download,
  HelpCircle,
  Music2,
  Play,
  RotateCw,
  Server,
  ShieldCheck,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import type { MediaReadiness, ReadinessCheck } from "@/api/mediaReadinessApi";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ConsoleMetaItem, ConsoleMetaRow } from "@/components/ConsoleMeta";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import BtnIco from "@/components/BtnIco";
import TaskProgressTrack from "@/components/TaskProgressTrack";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import type { MediaPanelId } from "@/config/mediaPanels";
import { MEDIA_REDIS_HREF } from "./mediaInstallPlan";
import "./media-page.css";

const STATE: Record<string, { label: string; variant: BadgeProps["variant"] }> = {
  ready: { label: "可用", variant: "success" },
  missing: { label: "待配置", variant: "warn" },
  stopped: { label: "未运行", variant: "secondary" },
  error: { label: "异常", variant: "danger" },
  unknown: { label: "待确认", variant: "secondary" },
};
const CHECK: Record<string, { label: string; variant: BadgeProps["variant"]; icon: LucideIcon }> = {
  ok: { label: "正常", variant: "success", icon: CheckCircle2 },
  missing: { label: "缺少", variant: "warn", icon: AlertTriangle },
  failed: { label: "异常", variant: "danger", icon: XCircle },
  unknown: { label: "未知", variant: "secondary", icon: HelpCircle },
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

function CheckRows({ checks, onChoose, onRecheck, checking = false }: { checks: ReadinessCheck[]; onChoose: (panel: MediaPanelId) => void; onRecheck?: () => void; checking?: boolean }) {
  const [params] = useSearchParams();
  const location = useLocation();
  const servicePanel = !params.get("panel") || ["service", "runtime", "connection"].includes(params.get("panel") || "");
  const serviceParams = new URLSearchParams(params);
  serviceParams.set("panel", "service");
  return (
    <ul className="media-readiness__checks text-sm">
      {checks.map((check) => {
        const state = CHECK[check.status] || CHECK.unknown;
        const StatusIcon = state.icon;
        const redis = check.id === "redis" && check.status !== "ok";
        const action = !redis && check.action ? ACTIONS[check.action] : undefined;
        const actionStatus = check.status === "ok" ? undefined : ({
          download_assets: "待下载",
          restart_bot: "等待重启",
          enable_extension: "待启用",
          enable_sing: "待启用",
          enable_tts: "待启用",
          recheck: "待复检",
          probe: "待复检",
        } as Record<string, string>)[check.action || ""];
        const actionVariant = check.status === "failed" ? "secondary" : "outline";

        return (
          <li key={check.id} className="media-readiness__check" data-status={check.status}>
            <div className="media-readiness__check-body">
              <StatusIcon className="media-readiness__check-ico" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-foreground">{check.label}</span>
                  <Badge variant={state.variant} size="compact">{actionStatus || state.label}</Badge>
                </div>
                <p className="[overflow-wrap:anywhere] text-xs leading-relaxed text-muted-foreground">{check.reason}</p>
              </div>
            </div>
            {redis ? (
              <div className="media-readiness__check-action">
                <Button size="sm" variant={actionVariant} asChild><Link to={MEDIA_REDIS_HREF}>任务队列设置</Link></Button>
              </div>
            ) : null}
            {!redis && !action && check.status !== "ok" && ["recheck", "probe"].includes(check.action || "") && onRecheck ? (
              <div className="media-readiness__check-action">
                <Button size="sm" variant={actionVariant} disabled={checking} onClick={onRecheck}>复检</Button>
              </div>
            ) : null}
            {action && check.status !== "ok" ? (
              <div className="media-readiness__check-action">
                {action.panel ? (
                  <Button size="sm" variant={actionVariant} onClick={() => onChoose(action.panel!)}>{action.label}</Button>
                ) : action.route ? (
                  <Button size="sm" variant={actionVariant} asChild><Link to={action.route}>{action.label}</Link></Button>
                ) : action.anchor ? (
                  <Button size="sm" variant={actionVariant} asChild>
                    <Link to={{
                      pathname: servicePanel ? location.pathname : "/media",
                      search: servicePanel ? location.search : serviceParams.toString(),
                      hash: `#${action.anchor}`,
                    }}>{action.label}</Link>
                  </Button>
                ) : null}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export default function MediaReadinessPanel({ data, loading, error, refreshing, onChoose, onRecheck, capabilityFilter }: {
  data?: MediaReadiness; loading: boolean; error?: string; refreshing?: boolean;
  onChoose: (panel: MediaPanelId) => void;
  onRecheck?: () => void;
  capabilityFilter?: string[];
}) {
  const checking = loading || Boolean(refreshing);
  const now = Date.now();
  const visibleCapabilities = (data?.capabilities ?? [])
    .filter((cap) => !capabilityFilter || capabilityFilter.includes(cap.id))
    .map((cap) => {
      const probeExpired = cap.probe_expires_at != null && cap.probe_expires_at * 1000 <= now;
      const requiredPending = cap.checks.filter((check) => check.required && check.status !== "ok");
      const stateKey = error || probeExpired || (requiredPending.length > 0 && cap.state === "ready")
        ? "unknown"
        : cap.state in STATE ? cap.state : "unknown";
      return {
        cap,
        probeExpired,
        requiredPending,
        stateKey,
        state: STATE[stateKey] || STATE.unknown,
      };
    });

  const pendingChecks = data?.preflight.filter((check) => check.required && check.status !== "ok").length ?? 0;
  const preflightIssues = data?.preflight.filter((check) => check.status !== "ok").length ?? 0;
  const preflightHint = pendingChecks > 0
    ? `${pendingChecks} 项待确认`
    : preflightIssues > 0
      ? `${preflightIssues} 项可选检查未通过`
      : error ? "上次预检通过" : "全部检查通过";
  const readyCount = visibleCapabilities.filter((item) => item.stateKey === "ready").length;
  const totalCapabilities = visibleCapabilities.length;
  const capabilityIssues = visibleCapabilities.reduce((sum, item) => sum + item.requiredPending.length, 0);
  const totalAttention = capabilityIssues + pendingChecks;
  const hasErrorState = visibleCapabilities.some((item) => item.stateKey === "error")
    || (data?.preflight.some((check) => check.required && check.status === "failed") ?? false);

  const panelTone: "success" | "warn" | "danger" | "secondary" = checking ? "secondary" : !data
    ? (error ? "warn" : "secondary")
    : hasErrorState
      ? "danger"
      : error || totalAttention > 0 || (totalCapabilities > 0 && readyCount < totalCapabilities)
        ? "warn"
        : totalCapabilities > 0
          ? "success"
          : "secondary";

  const diagnostics = (
    <Card aria-label="能力就绪" aria-busy={checking} className="media-workbench-card media-readiness" data-tone={panelTone}>
      <CardContent className="media-readiness__body">
        <div className="media-readiness__head">
          <CardTitle withIcon><PanelTitleIcon icon={ShieldCheck} />能力就绪</CardTitle>
          <div className="media-readiness__head-actions">
            {data ? (
              <span className="media-readiness__mode">
                <Server className="size-3.5 shrink-0" aria-hidden="true" />
                {data.mode === "connect" ? "连接已有服务" : "本机托管"}
              </span>
            ) : null}
            {onRecheck ? (
              <Button size="sm" variant="outline" icon={RotateCw} iconMotion="spin" iconBusy={checking} disabled={checking} aria-busy={checking} onClick={onRecheck}>
                {checking ? "检查中" : "复检"}
              </Button>
            ) : null}
          </div>
        </div>

        {checking ? (
          <div className="media-readiness__checking" role="status">
            <span><BtnIco icon={RotateCw} motion="spin" busy />正在检查{data ? " · 下方为上次结果" : ""}</span>
            <TaskProgressTrack label="能力检查中" />
          </div>
        ) : error ? <p className="media-readiness__error" role="status">{error}</p> : null}
        {checking && !data ? <ConsoleBlockSkeleton lines={3} label="检查能力中" /> : null}

        {data ? (
          <>
            {totalCapabilities > 0 ? (
              <div className="media-readiness__summary">
                <div className="media-readiness__summary-top">
                  <span className={`media-readiness__stat ${readyCount === totalCapabilities && !error && pendingChecks === 0 ? "media-readiness__stat--ok" : ""}`}>
                    {checking ? "上次就绪" : "已就绪"} {readyCount}/{totalCapabilities}
                  </span>
                  {totalAttention > 0 ? (
                    <span className={`media-readiness__stat ${hasErrorState ? "media-readiness__stat--danger" : "media-readiness__stat--warn"}`}>
                      {totalAttention} 项需处理
                    </span>
                  ) : !error && data.preflight.length > 0 && !preflightIssues ? (
                    <span className="media-readiness__stat media-readiness__stat--ok">基础预检通过</span>
                  ) : null}
                </div>
                <div className="media-readiness__segments" aria-hidden="true">
                  {visibleCapabilities.map((item) => (
                    <span key={item.cap.id} className="media-readiness__segment" data-state={item.stateKey} />
                  ))}
                </div>
              </div>
            ) : null}

            <div className="media-readiness__list">
              {visibleCapabilities.map(({ cap, probeExpired, requiredPending, stateKey, state }) => {
                const Icon = ICONS[cap.id] || ShieldCheck;
                const outstanding = requiredPending.length;
                const firstBlocker = requiredPending[0]?.label;
                const summaryHint = outstanding > 0
                  ? `${outstanding} 项待确认${firstBlocker ? ` · ${firstBlocker}` : ""}`
                  : probeExpired
                    ? "探测已过期"
                    : stateKey === "ready" && cap.checks.length > 0 && cap.checks.every((check) => check.status === "ok")
                      ? "全部检查通过"
                      : stateKey === "stopped"
                        ? "服务未运行"
                        : null;

                return (
                  <details key={cap.id} className="group media-readiness__item" data-state={stateKey}>
                    <summary className="media-readiness__trigger">
                      <span className="media-readiness__cap-icon" aria-hidden="true">
                        <Icon className="size-4" />
                      </span>
                      <span className="media-readiness__cap-main">
                        <span className="media-readiness__cap-line">
                          <span className="media-readiness__cap-label">{cap.label}</span>
                          {summaryHint ? <span className="media-readiness__cap-hint">{summaryHint}</span> : null}
                        </span>
                      </span>
                      <span className="media-readiness__cap-right">
                        <Badge variant={state.variant} size="compact">{state.label}</Badge>
                        <ChevronRight className="media-readiness__chevron" aria-hidden="true" />
                      </span>
                    </summary>
                    <div className="media-readiness__drawer">
                      <CheckRows
                        checks={[...cap.checks].sort((a, b) => Number(a.status === "ok") - Number(b.status === "ok"))}
                        onChoose={onChoose}
                        onRecheck={onRecheck}
                        checking={checking}
                      />
                      <div className="media-readiness__drawer-foot">
                        {cap.probe_checked_at != null ? (
                          <ConsoleMetaRow>
                            <ConsoleMetaItem icon={Clock} label="最近探测" showLabel>
                              {formatLocalDateTime(new Date(cap.probe_checked_at * 1000))}{probeExpired ? " · 已过期" : ""}
                            </ConsoleMetaItem>
                          </ConsoleMetaRow>
                        ) : <span />}
                        <Button size="sm" variant="ghost" asChild>
                          <Link to={`/tasks?tab=media&capability=${cap.id}&state=failed${cap.latest_failure_task_id ? `&request=${encodeURIComponent(cap.latest_failure_task_id)}` : ""}`}>
                            最近失败任务
                          </Link>
                        </Button>
                      </div>
                    </div>
                  </details>
                );
              })}

              {data.preflight.length > 0 ? (
                <details
                  className="group media-readiness__item media-readiness__item--preflight"
                  data-state={pendingChecks > 0 ? (data.preflight.some((c) => c.required && c.status === "failed") ? "error" : "missing") : preflightIssues || error ? "unknown" : "ready"}
                >
                  <summary className="media-readiness__trigger">
                    <span className="media-readiness__cap-icon" aria-hidden="true">
                      <ShieldCheck className="size-4" />
                    </span>
                    <span className="media-readiness__cap-main">
                      <span className="media-readiness__cap-line">
                        <span className="media-readiness__cap-label">环境预检</span>
                        <span className="media-readiness__cap-hint">
                          {preflightHint}
                        </span>
                      </span>
                    </span>
                    <span className="media-readiness__cap-right">
                      <ChevronRight className="media-readiness__chevron" aria-hidden="true" />
                    </span>
                  </summary>
                  <div className="media-readiness__drawer">
                    <CheckRows checks={data.preflight} onChoose={onChoose} onRecheck={onRecheck} checking={checking} />
                  </div>
                </details>
              ) : null}
            </div>

            {data.mode === "connect" ? (
              <div className="media-readiness__connect-strip">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Docker 媒体编排目前支持 Linux/amd64 + NVIDIA GPU，需要兼容的 Bot 镜像
                </p>
                <div className="console-control-row console-control-row--compact flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" asChild>
                    <a href="https://raw.githubusercontent.com/PallasBot/Pallas-Bot/dev/docker-compose.media.yml" target="_blank" rel="noreferrer">
                      <Download className="size-4" aria-hidden />
                      编排模板
                    </a>
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <a href="https://raw.githubusercontent.com/PallasBot/Pallas-Bot/dev/config/compose.media.env.example" target="_blank" rel="noreferrer">
                      <Download className="size-4" aria-hidden />
                      环境示例
                    </a>
                  </Button>
                  <Button size="sm" variant="ghost" asChild>
                    <a href="https://github.com/PallasBot/Pallas-Bot/blob/dev/docs/maintainer/deploy/docker.md" target="_blank" rel="noreferrer">
                      部署说明
                    </a>
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </CardContent>
    </Card>
  );

  if (!capabilityFilter || (!checking && (!data || error || !totalCapabilities))) return diagnostics;
  return (
    <details className="media-diagnostics" key={capabilityFilter.join(",")}>
      <summary>
        <ChevronRight className="size-4" aria-hidden />
        <span>能力检查</span>
        {checking ? (
          <Badge variant="secondary" size="compact" className="gap-1" role="status"><BtnIco icon={RotateCw} motion="spin" busy />检查中</Badge>
        ) : visibleCapabilities.map(({ cap, state, requiredPending, probeExpired }) => (
          <Badge key={cap.id} variant={state.variant} size="compact">
            {cap.label} · {probeExpired ? "探测已过期" : state.label}
            {requiredPending.length > 0 && ` · ${requiredPending[0].label}`}
          </Badge>
        ))}
        {!checking && preflightIssues > 0 && <Badge variant="warn" size="compact">预检 · {preflightHint}</Badge>}
      </summary>
      {diagnostics}
    </details>
  );
}
