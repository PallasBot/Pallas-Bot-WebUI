import { useEffect, useId, useLayoutEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { axiosErrorDetail } from "@/api/http";
import {
  fetchLlmProviderModels,
  fetchLlmModelAdminStatus,
  postLlmModelAdminNumGpu,
  postLlmModelAdminReload,
  postLlmModelAdminSwitch,
  postLlmModelAdminUnload,
} from "@/api/console";
import { ArrowLeftRight, Cpu, PackageX, RefreshCw, Server } from "lucide-react";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import StateBlock from "@/components/StateBlock";
import AiConfigField, { AiModelSelect } from "@/components/ai/AiConfigField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { pushConsoleToast } from "@/utils/consoleToast";

function notifyOk(message: string) {
  pushConsoleToast(message, "ok");
}

function notifyErr(message: string) {
  pushConsoleToast(message || "操作失败", "err");
}

type Props = {
  /** 嵌在接入页「本地」Tab 内时去掉外层 Card，避免双重卡片。 */
  embedded?: boolean;
  providerId?: string;
  providerAddress?: string;
  onBusyChange?: (busy: boolean) => void;
};

export default function AiModelAdminPanel({ embedded = false, providerId, providerAddress, onBusyChange }: Props) {
  const qc = useQueryClient();
  const gpuId = useId();
  const pullId = useId();
  const [model, setModel] = useState("");
  const [numGpu, setNumGpu] = useState("");
  const [pull, setPull] = useState(true);
  const [models, setModels] = useState<string[]>([]);

  const statusQ = useQuery({ queryKey: ["llm-model-admin", providerId ?? null], queryFn: () => fetchLlmModelAdminStatus(providerId) });

  const scoped = providerId === undefined || statusQ.data?.provider_id === providerId;
  const verified = statusQ.isSuccess && scoped;
  useEffect(() => {
    if (!verified || (providerId !== undefined && !providerAddress?.trim())) return;
    let active = true;
    void fetchLlmProviderModels(providerId ?? "local", { kind: "local", ...(providerAddress ? { base_url: providerAddress } : {}) })
      .then((result) => {
        if (active && result.ok && (providerId === undefined || !result.provider_id || result.provider_id === providerId)) setModels(result.models || []);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [providerId, providerAddress, verified]);

  useEffect(() => {
    if (!statusQ.data || !verified) return;
    if (!model) setModel(statusQ.data.model || "");
    if (!numGpu && statusQ.data.num_gpu != null) setNumGpu(String(statusQ.data.num_gpu));
  }, [statusQ.data, model, numGpu, verified]);

  const onDone = async (label: string) => {
    notifyOk(providerId ? `${providerId} · ${label}成功` : `${label}成功`);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["llm-model-admin", providerId ?? null] }),
      qc.invalidateQueries({ queryKey: ["llm-local-routing", providerId ?? null] }),
    ]);
  };

  const sharedEndpoint = statusQ.data?.shared_endpoint === true;
  const switchMut = useMutation({
    mutationFn: () => postLlmModelAdminSwitch(model.trim(), sharedEndpoint ? false : pull, providerId),
    onSuccess: () => void onDone("切换模型"),
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const reloadMut = useMutation({
    mutationFn: () => postLlmModelAdminReload(providerId),
    onSuccess: () => void onDone("重载"),
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const unloadMut = useMutation({
    mutationFn: () => postLlmModelAdminUnload(providerId),
    onSuccess: () => void onDone("卸载"),
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const gpuMut = useMutation({
    mutationFn: () => postLlmModelAdminNumGpu(Number(numGpu), providerId),
    onSuccess: () => void onDone("保存 GPU 层数"),
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });

  const busy = switchMut.isPending || reloadMut.isPending || unloadMut.isPending || gpuMut.isPending;

  useLayoutEffect(() => {
    onBusyChange?.(busy);
    return () => onBusyChange?.(false);
  }, [busy, onBusyChange]);

  const unavailable = !verified || busy || statusQ.isFetching;
  const gpuUnsupported = statusQ.data?.num_gpu_supported === false;
  const body = (
    <div className="space-y-3 text-sm">
      <StateBlock loading={statusQ.isLoading} error={statusQ.error || (!scoped && statusQ.data ? new Error("当前 Bot 未确认所选 Ollama 实例；更新 Bot 后重试") : null)}>
        {verified ? <>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Badge variant={statusQ.data?.ai_reachable ? "success" : "warn"}>
            Ollama {statusQ.data?.ai_reachable ? "可达" : "不可达"}
          </Badge>
          <span className="max-w-full whitespace-normal break-all">配置模型：{statusQ.data?.model || "—"}</span>
          <span className="tabular-nums">配置 GPU 层数 {statusQ.data?.num_gpu ?? "—"}</span>
        </div>
        {statusQ.data?.shared_endpoint ? <p role="status" className="text-sm text-muted-foreground">多个已启用服务商共用此 Ollama 地址；拉取、重载与卸载已禁用，避免影响其他服务商</p> : null}
        {gpuUnsupported ? <p role="status" className="text-sm text-muted-foreground">当前请求方式不支持 GPU 层数参数；可在连接配置中选择 Ollama 原生</p> : null}
        <div className="mt-3 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          <AiConfigField label="模型名" description="选择或输入本机 Ollama 模型">
            <AiModelSelect
              value={model}
              disabled={unavailable}
              options={[...(statusQ.data?.model ? [statusQ.data.model] : []), ...models]}
              placeholder="选择模型"
              onValueChange={setModel}
            />
          </AiConfigField>
          <AiConfigField label="GPU 层数" htmlFor={gpuId} description="保存推理参数，不代表实际显存占用或已验证加载">
            <Input id={gpuId} disabled={unavailable || gpuUnsupported} value={numGpu} onChange={(e) => setNumGpu(e.target.value)} type="number" />
          </AiConfigField>
        </div>
        <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
          <Switch id={pullId} checked={!sharedEndpoint && pull} disabled={unavailable || sharedEndpoint} onCheckedChange={setPull} />
          <Label htmlFor={pullId} className="cursor-pointer text-xs font-normal">切换时尝试拉取模型</Label>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            size="sm"
            icon={ArrowLeftRight}
            disabled={unavailable || !model.trim()}
            onClick={() => switchMut.mutate()}
          >
            切换模型
          </Button>
          <Button
            size="sm"
            variant="outline"
            icon={RefreshCw}
            iconMotion="spin"
            iconBusy={busy}
            disabled={unavailable || sharedEndpoint}
            onClick={() => reloadMut.mutate()}
          >
            重载模型
          </Button>
          <Button
            size="sm"
            variant="outline"
            icon={PackageX}
            disabled={unavailable || sharedEndpoint}
            onClick={() => unloadMut.mutate()}
          >
            卸载模型
          </Button>
          <Button
            size="sm"
            variant="outline"
            icon={Cpu}
            disabled={unavailable || gpuUnsupported || !numGpu.trim() || !Number.isInteger(Number(numGpu)) || Number(numGpu) < -1}
            onClick={() => gpuMut.mutate()}
          >
            保存 GPU 层数
          </Button>
        </div>
        </> : null}
      </StateBlock>
    </div>
  );

  if (embedded) {
    return (
      <section aria-label="Ollama 运行" className="space-y-3">
        {body}
      </section>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle withIcon>
          <PanelTitleIcon icon={Server} />
          本地模型管理
        </CardTitle>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
