import { Activity, AlertTriangle, ArrowRight, Cpu, Globe, Server, type LucideIcon } from "lucide-react";
import type { AiRuntimeStatus } from "@/api/console";
import { aiRuntimeLayoutLabel } from "@/config/aiConstants";
import { ConsoleMetaItem, ConsoleMetaRow } from "@/components/ConsoleMeta";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import "./media-page.css";

type ServiceState = { label: string; description: string; tone: "success" | "warn" | "secondary" };
type StatusInput = { runtime?: AiRuntimeStatus; loading: boolean; error: boolean; starting: boolean };
type Feature = { value: string; label: string; lead: string; icon: LucideIcon };

export function mediaServiceState({ runtime, loading, error, starting }: StatusInput): ServiceState {
  if (error) return { label: "未能读取状态", description: "未收到 Bot 状态，无法判断是否在线", tone: "warn" };
  if (loading || !runtime) return { label: "检查中", description: "正在向 Bot 查询媒体服务的状态", tone: "secondary" };
  if (starting) return { label: "启动中", description: "已请求启动或重启，正在等待服务回应", tone: "secondary" };

  const healthy = runtime.health?.ok;
  const external = runtime.layout === "remote" || runtime.layout === "docker";
  if (healthy === true && external) return { label: "外部服务可连接", description: "连接正常；请在部署端管理启停", tone: "success" };
  if (healthy === true && runtime.running === false) return { label: "部分进程未就绪", description: "接口可用，但本机进程尚未全部运行", tone: "warn" };
  if (healthy === true) return { label: "运行正常", description: "Bot 已通过媒体接口的连接检查", tone: "success" };
  if (healthy === false && external) return { label: "外部服务不可连接", description: "无法连接媒体服务，请检查地址与部署状态", tone: "warn" };
  if (healthy === false && runtime.running === true) return { label: "连接异常", description: "进程在运行，但接口检查失败，可尝试修复或重启", tone: "warn" };
  if (healthy === false && runtime.layout === "missing") return { label: "未发现媒体服务", description: "未发现本机服务，也未连上配置地址；可安装或填写外部地址", tone: "secondary" };
  if (healthy === false && runtime.running === false) return { label: "未运行", description: "本机媒体服务未运行，接口也无法连接", tone: "secondary" };
  return { label: "连接状态未知", description: "尚未收到接口检查结果", tone: "secondary" };
}

function formatEndpoint(runtime?: AiRuntimeStatus): string | null {
  const host = runtime?.endpoint?.host?.trim();
  if (!host) return null;
  const port = runtime?.endpoint?.port;
  return port != null ? `${host}:${port}` : host;
}

function formatProcessCount(runtime?: AiRuntimeStatus): string | null {
  if (!runtime?.services) return null;
  const entries = Object.values(runtime.services);
  if (!entries.length) return null;
  const running = entries.filter((item) => item?.running).length;
  return `进程 ${running}/${entries.length}`;
}

function FeatureShortcut({ feature, featured = false, onChoose }: {
  feature: Feature;
  featured?: boolean;
  onChoose: () => void;
}) {
  const Icon = feature.icon;
  return (
    <button
      type="button"
      onClick={onChoose}
      title={feature.lead}
      className={featured ? "media-overview__entry media-overview__entry--featured" : "media-overview__entry"}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      <span>
        {feature.label}
        {featured && <span className="media-overview__entry-lead">{feature.lead}</span>}
      </span>
      {featured && <ArrowRight className="media-overview__arrow" aria-hidden="true" />}
    </button>
  );
}

export default function MediaServiceOverview<T extends Feature>({
  runtime, loading, error, starting, asset, features, onChoose,
}: StatusInput & { asset: T; features: T[]; onChoose: (panel: T["value"]) => void }) {
  const state = mediaServiceState({ runtime, loading, error, starting });
  const external = runtime?.layout === "remote" || runtime?.layout === "docker";
  const deployment = external ? "外部托管" : runtime?.layout && runtime.layout !== "missing" ? aiRuntimeLayoutLabel(runtime.layout) : null;
  const endpoint = !error ? formatEndpoint(runtime) : null;
  const processSummary = !error ? formatProcessCount(runtime) : null;
  const callbackAlert = !error && runtime?.callback?.aligned === false
    ? "回调地址未对齐"
    : !error && runtime?.callback?.probe?.ok === false
      ? "回调探活失败"
      : null;
  const hasTelemetry = Boolean((deployment && !error) || endpoint || processSummary || callbackAlert);

  return (
    <section className="media-overview" aria-label="媒体服务概览">
      <Card className="media-workbench-card" data-tone={state.tone}>
        <CardContent className="media-overview__body">
          <div className="media-overview__header">
            <div className="media-overview__status" role="status">
              <div className="media-overview__title-row">
                <CardTitle withIcon><PanelTitleIcon icon={Activity} />服务状态</CardTitle>
                <Badge variant={state.tone} size="compact" className="shrink-0">{state.label}</Badge>
              </div>
              <p className="media-overview__desc">{state.description}</p>
            </div>
            {hasTelemetry ? (
              <div className="media-overview__telemetry">
                <ConsoleMetaRow>
                  {deployment && !error ? (
                    <ConsoleMetaItem icon={Server} label="部署方式" outline>{deployment}</ConsoleMetaItem>
                  ) : null}
                  {endpoint ? (
                    <ConsoleMetaItem icon={Globe} label="服务地址">
                      <span className="font-mono">{endpoint}</span>
                    </ConsoleMetaItem>
                  ) : null}
                  {processSummary ? (
                    <ConsoleMetaItem icon={Cpu} label="本机进程">{processSummary}</ConsoleMetaItem>
                  ) : null}
                  {callbackAlert ? (
                    <ConsoleMetaItem icon={AlertTriangle} label="回调状态">
                      <span className="text-[var(--status-warn-text,var(--warn))]">{callbackAlert}</span>
                    </ConsoleMetaItem>
                  ) : null}
                </ConsoleMetaRow>
              </div>
            ) : null}
          </div>

          <div className="media-overview__dock">
            <section className="media-overview__group" aria-label="模型与素材">
              <FeatureShortcut feature={asset} featured onChoose={() => onChoose(asset.value)} />
            </section>
            <section className="media-overview__group" aria-label="功能设置">
              <div className="media-overview__feature-grid">
                {features.map((feature) => (
                  <FeatureShortcut key={feature.value} feature={feature} onChoose={() => onChoose(feature.value)} />
                ))}
              </div>
            </section>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
