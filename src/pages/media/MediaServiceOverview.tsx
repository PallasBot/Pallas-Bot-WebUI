import { Activity, ArrowRight, type LucideIcon } from "lucide-react";
import type { AiRuntimeStatus } from "@/api/console";
import { aiRuntimeLayoutLabel } from "@/config/aiConstants";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type ServiceState = { label: string; description: string; tone: "success" | "warn" | "secondary" };
type StatusInput = { runtime?: AiRuntimeStatus; loading: boolean; error: boolean; starting: boolean };
type Feature = { value: string; label: string; lead: string; icon: LucideIcon };

export function mediaServiceState({ runtime, loading, error, starting }: StatusInput): ServiceState {
  if (error) return { label: "未能读取状态", description: "未收到 Bot 的状态报告，无法判断媒体服务是否在线。", tone: "warn" };
  if (loading || !runtime) return { label: "检查中", description: "正在向 Bot 查询媒体服务的状态。", tone: "secondary" };
  if (starting) return { label: "启动中", description: "已请求启动或重启，正在等待服务回应。", tone: "secondary" };

  const healthy = runtime.health?.ok;
  const external = runtime.layout === "remote" || runtime.layout === "docker";
  if (healthy === true && external) return { label: "外部服务可连接", description: "Bot 已通过连接检查。请在部署端管理服务的启动和停止。", tone: "success" };
  if (healthy === true && runtime.running === false) return { label: "部分进程未就绪", description: "媒体接口可以连接，但本机媒体进程尚未全部运行。", tone: "warn" };
  if (healthy === true) return { label: "运行正常", description: "Bot 已通过媒体接口的连接检查。", tone: "success" };
  if (healthy === false && external) return { label: "外部服务不可连接", description: "Bot 未能连通媒体服务。请检查连接设置和部署端的运行状态。", tone: "warn" };
  if (healthy === false && runtime.running === true) return { label: "连接异常", description: "媒体进程仍在运行，但 Bot 未通过接口检查。可在下方尝试修复或重启。", tone: "warn" };
  if (healthy === false && runtime.layout === "missing") return { label: "未发现媒体服务", description: "未发现本机媒体服务，也未连通配置的接口。可安装服务或填写外部地址。", tone: "secondary" };
  if (healthy === false && runtime.running === false) return { label: "未运行", description: "本机媒体服务未运行，接口也无法连接。", tone: "secondary" };
  return { label: "连接状态未知", description: "Bot 未报告接口检查结果，暂无法确认媒体功能是否可用。", tone: "secondary" };
}

function FeatureShortcut({ feature, onChoose }: { feature: Feature; onChoose: () => void }) {
  const Icon = feature.icon;
  return (
    <button
      type="button"
      onClick={onChoose}
      className={cn(
        "group grid min-h-16 w-full min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-2 rounded-lg border border-pallas-border p-3 text-left sm:grid-cols-[auto_minmax(0,1fr)_auto]",
        "hover:bg-pallas-muted/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 space-y-0.5">
        <span className="block text-sm font-semibold leading-snug">{feature.label}</span>
        <span className="block text-xs leading-5 text-muted-foreground">{feature.lead}</span>
      </span>
      <ArrowRight className="mt-0.5 hidden size-3.5 shrink-0 sm:block text-muted-foreground group-hover:text-foreground" aria-hidden />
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
        <CardContent className="space-y-2.5 p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <h4 className="flex items-center gap-2 text-sm font-semibold"><Activity className="size-4 text-muted-foreground" aria-hidden />服务状态</h4>
            {deployment && !error ? <span className="text-xs text-muted-foreground">{deployment}</span> : null}
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5" role="status">
            {state.tone === "warn" ? (
              <Badge variant="warn" size="compact" className="shrink-0">{state.label}</Badge>
            ) : <span className="text-sm font-medium">{state.label}</span>}
            <p className="text-xs leading-relaxed text-muted-foreground">{state.description}</p>
          </div>
        </CardContent>
      </Card>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,3fr)]">
        <section className="min-w-0 space-y-2" aria-label="模型与素材">
          <h4 className="text-xs font-medium text-muted-foreground">模型与素材</h4>
          <FeatureShortcut feature={asset} onChoose={() => onChoose(asset.value)} />
        </section>
        <section className="min-w-0 space-y-2" aria-label="功能设置">
          <h4 className="text-xs font-medium text-muted-foreground">功能设置</h4>
          <div className="grid gap-2 min-[375px]:grid-cols-2 xl:grid-cols-4">
            {features.map((feature) => <FeatureShortcut key={feature.value} feature={feature} onChoose={() => onChoose(feature.value)} />)}
          </div>
        </section>
      </div>
    </section>
  );
}
