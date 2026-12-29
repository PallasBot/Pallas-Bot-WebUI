import { Activity, ArrowRight, type LucideIcon } from "lucide-react";
import type { AiRuntimeStatus } from "@/api/console";
import { aiRuntimeLayoutLabel } from "@/config/aiConstants";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import { cn } from "@/lib/utils";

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

function FeatureShortcut({ feature, onChoose }: { feature: Feature; onChoose: () => void }) {
  const Icon = feature.icon;
  return (
    <button
      type="button"
      onClick={onChoose}
      className={cn(
        "group flex h-full w-full min-w-0 items-center gap-2.5 rounded-pallas-md border border-transparent bg-muted/45 px-3 py-2.5 text-left transition-colors hover:border-border/60 hover:bg-muted/80",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
      )}
    >
      <Icon className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold leading-snug">{feature.label}</span>
        <span className="block truncate text-xs leading-5 text-muted-foreground">{feature.lead}</span>
      </span>
      <ArrowRight className="size-3.5 shrink-0 text-muted-foreground/70 transition-colors group-hover:text-foreground" aria-hidden />
    </button>
  );
}

export default function MediaServiceOverview<T extends Feature>({
  runtime, loading, error, starting, asset, features, onChoose,
}: StatusInput & { asset: T; features: T[]; onChoose: (panel: T["value"]) => void }) {
  const state = mediaServiceState({ runtime, loading, error, starting });
  const external = runtime?.layout === "remote" || runtime?.layout === "docker";
  const deployment = external ? "外部托管" : runtime?.layout && runtime.layout !== "missing" ? aiRuntimeLayoutLabel(runtime.layout) : null;

  return (
    <section className="space-y-3" aria-label="媒体服务概览">
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5" role="status">
              <CardTitle withIcon><PanelTitleIcon icon={Activity} />服务状态</CardTitle>
              <Badge variant={state.tone} size="compact" className="shrink-0">{state.label}</Badge>
              <p className="text-xs leading-relaxed text-muted-foreground">{state.description}</p>
            </div>
            {deployment && !error ? <Badge variant="outline" size="compact" className="shrink-0">{deployment}</Badge> : null}
          </div>
          <div className="grid gap-4 border-t border-[var(--surface-divider)] pt-4 lg:grid-cols-[minmax(200px,1fr)_minmax(0,3.2fr)]">
            <section className="grid min-w-0 grid-rows-[auto_1fr] gap-2" aria-label="模型与素材">
              <h4 className="text-xs font-medium text-muted-foreground">模型与素材</h4>
              <FeatureShortcut feature={asset} onChoose={() => onChoose(asset.value)} />
            </section>
            <section className="min-w-0 space-y-2" aria-label="功能设置">
              <h4 className="text-xs font-medium text-muted-foreground">功能设置</h4>
              <div className="grid gap-2 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(168px,1fr))]">
                {features.map((feature) => <FeatureShortcut key={feature.value} feature={feature} onChoose={() => onChoose(feature.value)} />)}
              </div>
            </section>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
