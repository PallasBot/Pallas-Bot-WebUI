import { queryKeys } from "@/api/queryKeys";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { axiosErrorDetail } from "@/api/http";
import {
  InstallJobFailedError,
  InstallJobStreamCancelledError,
  InstallJobStreamInterruptedError,
  waitForInstallJob,
} from "@/utils/installJobStream";
import { getActiveJob } from "@/utils/activeJobSession";
import {
  fetchAiExtensionConfig,
  fetchAiInstallStatus,
  fetchAiRuntimeStatus,
  openAiInstallJobEventSource,
  postAiExtensionTest,
  postAiInstall,
  postAiRuntimeStart,
  postAiRuntimeStop,
  putAiExtensionConfig,
} from "@/api/console";
import { fetchAiInstallJobActive } from "@/api/consoleApi";
import { Download, Package, Play, Save, Square, Unplug } from "lucide-react";
import { useRegisterAiConfigChrome } from "@/components/ai/AiConfigChromeContext";
import AiConfigField from "@/components/ai/AiConfigField";
import SegTabs from "@/components/SegTabs";
import StateBlock from "@/components/StateBlock";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  resolveAiInstallPrimary,
  showAiInstallBootstrapSecondary,
} from "@/utils/aiInstallPrimary";
import { pushConsoleToast } from "@/utils/consoleToast";

type Panel = "connection" | "runtime";

const PANEL_OPTIONS = [
  { value: "connection", label: "扩展连接" },
  { value: "runtime", label: "运行时" },
];

function notifyOk(message: string) {
  pushConsoleToast(message, "ok");
}

function notifyErr(message: string) {
  pushConsoleToast(message || "操作失败", "err");
}

export default function AiConfigConnectionSection() {
  const qc = useQueryClient();
  const [panel, setPanel] = useState<Panel>("connection");
  const [baseUrl, setBaseUrl] = useState("");
  const [timeoutSec, setTimeoutSec] = useState("30");
  const [installProgress, setInstallProgress] = useState("");
  const [withMedia, setWithMedia] = useState(false);
  const [remoteOnly, setRemoteOnly] = useState(true);
  const [useGpu, setUseGpu] = useState(false);
  const [noStart, setNoStart] = useState(false);
  const jobWatchersRef = useRef(new Set<AbortController>());
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      for (const controller of jobWatchersRef.current) controller.abort();
      jobWatchersRef.current.clear();
    };
  }, []);

  const aiCfgQ = useQuery({ queryKey: ["ai-extension-config"], queryFn: fetchAiExtensionConfig });
  const runtimeQ = useQuery({ queryKey: ["ai-runtime"], queryFn: fetchAiRuntimeStatus });
  const installQ = useQuery({ queryKey: queryKeys.aiInstall, queryFn: fetchAiInstallStatus });

  useEffect(() => {
    if (!aiCfgQ.data) return;
    setBaseUrl(aiCfgQ.data.base_url || "");
    setTimeoutSec(String(aiCfgQ.data.timeout_sec ?? 30));
  }, [aiCfgQ.data]);

  const invalidate = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["ai-extension-config"] }),
      qc.invalidateQueries({ queryKey: ["ai-runtime"] }),
      qc.invalidateQueries({ queryKey: queryKeys.aiInstall }),
    ]);
  };

  const saveMut = useMutation({
    mutationFn: () =>
      putAiExtensionConfig({
        base_url: baseUrl.trim(),
        api_prefix: (aiCfgQ.data?.api_prefix || "/api").trim() || "/api",
        timeout_sec: Number(timeoutSec) || 30,
      }),
    onSuccess: async () => {
      notifyOk("扩展连接已保存");
      await invalidate();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });

  const testMut = useMutation({
    mutationFn: () => postAiExtensionTest(),
    onSuccess: (r) =>
      r.ok
        ? notifyOk(r.status_code != null ? `连通性 OK (HTTP ${r.status_code})` : "连通性 OK")
        : notifyErr(r.error || "不可达"),
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });

  const startMut = useMutation({
    mutationFn: () => postAiRuntimeStart({ with_media: withMedia }),
    onSuccess: async () => {
      notifyOk("运行时已启动");
      await invalidate();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });

  const stopMut = useMutation({
    mutationFn: () => postAiRuntimeStop(),
    onSuccess: async () => {
      notifyOk("运行时已停止");
      await invalidate();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });

  const installMut = useMutation({
    mutationFn: async (action: "clone" | "bootstrap" | "clone_and_bootstrap" | "update") => {
      const controller = new AbortController();
      jobWatchersRef.current.add(controller);
      try {
        const job = await postAiInstall({
          action,
          no_start: noStart,
          remote_only: remoteOnly,
          with_media: withMedia,
          use_gpu: useGpu,
        });
        return await waitForInstallJob(job.job_id, openAiInstallJobEventSource, (p) => {
          setInstallProgress(p.message || `${p.percent}%`);
        }, controller.signal);
      } finally {
        jobWatchersRef.current.delete(controller);
      }
    },
    onSuccess: async () => {
      if (!mountedRef.current) return;
      notifyOk("安装任务已完成");
      setInstallProgress("");
      await invalidate();
    },
    onError: (e) => {
      if (!mountedRef.current || e instanceof InstallJobStreamCancelledError) return;
      if (e instanceof InstallJobStreamInterruptedError) {
        setInstallProgress((prev) => prev || "安装仍在后台进行，返回本页可续看进度");
        return;
      }
      setInstallProgress("");
      notifyErr(e instanceof InstallJobFailedError ? e.message : axiosErrorDetail(e));
    },
  });

  useEffect(() => {
    let cancelled = false;
    let watcher: AbortController | null = null;
    const resume = async () => {
      let jobId = "";
      try {
        const active = await fetchAiInstallJobActive();
        if (cancelled) return;
        if (active?.job_id && (active.phase === "queued" || active.phase === "running")) {
          jobId = active.job_id;
          setInstallProgress(active.message || "正在恢复安装进度…");
        }
      } catch {
        /* ignore */
      }
      if (!jobId) {
        const saved = getActiveJob("ai-install");
        if (!saved?.jobId) return;
        jobId = saved.jobId;
        setInstallProgress("正在恢复安装进度…");
      }
      watcher = new AbortController();
      jobWatchersRef.current.add(watcher);
      void waitForInstallJob(jobId, openAiInstallJobEventSource, (p) => {
        if (cancelled || watcher?.signal.aborted) return;
        setInstallProgress(p.message || `${p.percent}%`);
      }, watcher.signal)
        .then(async () => {
          if (cancelled || watcher?.signal.aborted) return;
          notifyOk("安装任务已完成");
          setInstallProgress("");
          await invalidate();
        })
        .catch((e) => {
          if (cancelled || e instanceof InstallJobStreamCancelledError || e instanceof InstallJobStreamInterruptedError) return;
          if (!mountedRef.current) return;
          setInstallProgress("");
          notifyErr(e instanceof InstallJobFailedError ? e.message : axiosErrorDetail(e));
        })
        .finally(() => {
          if (watcher) jobWatchersRef.current.delete(watcher);
        });
    };
    void resume();
    return () => {
      cancelled = true;
      watcher?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const busy =
    saveMut.isPending || testMut.isPending || startMut.isPending || stopMut.isPending || installMut.isPending;

  const canClone = installQ.data?.can_clone === true;
  const canBootstrap = installQ.data?.can_bootstrap === true;
  const canUpdate = installQ.data?.can_update === true;
  const hasUpdate = installQ.data?.has_update;
  const canManageRuntime = runtimeQ.data?.can_manage === true;
  const installPrimary = resolveAiInstallPrimary({ canClone, canBootstrap, canUpdate, hasUpdate });
  const showBootstrapSecondary = showAiInstallBootstrapSecondary({ canBootstrap, canUpdate });

  const chromeMiddle = useMemo(
    () => (
      <SegTabs
        size="toolbar"
        ariaLabel="媒体服务分区"
        value={panel}
        onValueChange={(v) => setPanel(v as Panel)}
        options={PANEL_OPTIONS}
      />
    ),
    [panel],
  );

  useRegisterAiConfigChrome({ middle: chromeMiddle });

  return (
    <Card>
      <CardContent className="space-y-3 pt-5">
        {installProgress ? <p className="text-xs text-muted-foreground">{installProgress}</p> : null}

        {panel === "connection" ? (
          <StateBlock loading={aiCfgQ.isLoading} error={aiCfgQ.error}>
            <div className="grid grid-cols-2 gap-3">
              <AiConfigField label="服务地址" description="例如 http://127.0.0.1:9099">
                <Input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
              </AiConfigField>
              <AiConfigField label="超时（秒）" description="请求超时限制">
                <Input type="number" value={timeoutSec} onChange={(e) => setTimeoutSec(e.target.value)} />
              </AiConfigField>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                size="sm"
                icon={Save}
                iconMotion="scale"
                disabled={busy}
                onClick={() => void saveMut.mutateAsync()}
              >
                保存
              </Button>
              <Button
                size="sm"
                variant="outline"
                icon={Unplug}
                disabled={busy}
                onClick={() => void testMut.mutateAsync()}
              >
                测试连通
              </Button>
            </div>
          </StateBlock>
        ) : null}

        {panel === "runtime" ? (
          <StateBlock loading={runtimeQ.isLoading || installQ.isLoading} error={runtimeQ.error || installQ.error}>
            <div className="flex flex-wrap gap-2">
              <Badge variant={runtimeQ.data?.running ? "success" : "secondary"}>
                {runtimeQ.data?.running ? "运行中" : "未运行"}
              </Badge>
              <Badge variant="outline">{installQ.data?.detected ? "已安装" : "未安装"}</Badge>
            </div>
            <div className="mt-3 space-y-2 text-xs text-muted-foreground">
              <label className="flex items-center gap-2">
                <Switch checked={withMedia} onCheckedChange={setWithMedia} />
                同时拉起媒体服务
              </label>
              <label className="flex items-center gap-2">
                <Switch checked={remoteOnly} onCheckedChange={setRemoteOnly} />
                仅远程依赖
              </label>
              <label className="flex items-center gap-2">
                <Switch checked={useGpu} onCheckedChange={setUseGpu} />
                使用 GPU
              </label>
              <label className="flex items-center gap-2">
                <Switch checked={noStart} onCheckedChange={setNoStart} />
                安装后不自动启动
              </label>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                size="sm"
                icon={Play}
                disabled={busy || !canManageRuntime}
                onClick={() => void startMut.mutateAsync()}
              >
                启动
              </Button>
              <Button
                size="sm"
                variant="outline"
                icon={Square}
                disabled={busy || !canManageRuntime}
                onClick={() => void stopMut.mutateAsync()}
              >
                停止
              </Button>
              {installPrimary.visible !== false ? (
                <Button
                  size="sm"
                  icon={Package}
                  variant={
                    installPrimary.enabled && (canClone || hasUpdate === true || hasUpdate == null)
                      ? "default"
                      : "outline"
                  }
                  disabled={busy || !installPrimary.enabled}
                  title={installPrimary.title}
                  onClick={() => installMut.mutate(installPrimary.action)}
                >
                  {installPrimary.label}
                </Button>
              ) : null}
              {showBootstrapSecondary ? (
                <Button
                  size="sm"
                  variant={installPrimary.visible === false ? "outline" : "ghost"}
                  icon={Download}
                  iconMotion="down"
                  disabled={busy || !canBootstrap}
                  title="只重跑 bootstrap（不 git pull），用于修复依赖或切换 GPU 开关后重装"
                  onClick={() => installMut.mutate("bootstrap")}
                >
                  仅重装依赖
                </Button>
              ) : null}
            </div>
          </StateBlock>
        ) : null}
      </CardContent>
    </Card>
  );
}
