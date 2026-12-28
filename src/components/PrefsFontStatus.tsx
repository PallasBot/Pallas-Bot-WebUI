import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { fetchMiSansStatus, installMiSans, miSansDownloadSize } from "@/api/uiPreferences";
import { ConsoleMetaRow } from "@/components/ConsoleMeta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { applyFontPreference, normalizeFontFamily, readFontState, subscribeFontState, type FontMode } from "@/theme/fontPreferences";

type Props = { mode: FontMode; family: string; enabled: boolean; upgradeRequired: boolean; onChange: (mode: FontMode, family: string) => void };

const installKey = ["preferences", "misans"] as const;

function MiSansInstall({ enabled }: { enabled: boolean }) {
  const client = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState(false);
  const query = useQuery({
    queryKey: installKey,
    queryFn: fetchMiSansStatus,
    retry: false,
    refetchInterval: ({ state }) => state.data?.status === "running" ? 1500 : false,
  });
  const job = query.data;
  const font = useSyncExternalStore(subscribeFontState, readFontState, readFontState);
  const retriedReady = useRef(false);
  useEffect(() => {
    if (job?.status !== "ready") {
      retriedReady.current = false;
      return;
    }
    if (!retriedReady.current && font.mode === "misans" && ["local", "missing", "unknown"].includes(font.status)) {
      retriedReady.current = true;
      applyFontPreference("misans", font.family, true);
    }
  }, [job?.status, font.mode, font.family, font.status]);

  async function start() {
    setSubmitting(true);
    setFailed(false);
    try {
      await client.cancelQueries({ queryKey: installKey });
      client.setQueryData(installKey, await installMiSans());
    } catch {
      setFailed(true);
    } finally {
      setSubmitting(false);
      setConfirming(false);
    }
  }

  if (query.isError) return (
    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-2" role="status">
        <Badge size="compact" variant="warn">下载状态未确认</Badge>
        <span className="text-xs text-muted-foreground">检查连接与 Bot 版本</span>
      </div>
      <Button type="button" size="sm" variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>重试</Button>
    </div>
  );
  if (!job) return null;
  if (job.status === "ready") return <Badge role="status" size="compact" variant="success">Bot 已安装</Badge>;
  if (job.status === "running") {
    const percent = job.percent == null ? null : Math.max(0, Math.min(100, Math.round(job.percent)));
    return (
      <div className="prefs-font-download" role="status">
        <Badge size="compact" variant="pending"><Loader2 className="size-3 motion-safe:animate-spin" aria-hidden />Bot 下载中</Badge>
        <ConsoleMetaRow className="whitespace-nowrap">
          {percent == null ? `${Math.round((job.received ?? 0) / 1048576)} MiB` : (
            <>
              <span className="prefs-font-download__progress" role="progressbar" aria-label="字体下载进度"
                aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
                <span style={{ width: `${percent}%` }} />
              </span>
              <span>{percent}%</span>
            </>
          )}
        </ConsoleMetaRow>
      </div>
    );
  }
  if (confirming) return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <p className="prefs-appearance__hint w-full">Bot 将从小米官网下载{miSansDownloadSize(job.download_bytes_estimate)}，保留约 20 MB 供所有设备使用；下载前请阅读
        <a className="underline" href="https://hyperos.mi.com/font/zh/download/" target="_blank" rel="noopener noreferrer">《MiSans 字体许可协议》</a>
      </p>
      <Button type="button" size="sm" disabled={!enabled || submitting} onClick={start}>{submitting ? "提交中" : "同意并下载"}</Button>
      <Button type="button" size="sm" variant="outline" disabled={submitting} onClick={() => setConfirming(false)}>取消</Button>
    </div>
  );
  return <>
    {failed || job.status === "failed" ? (
      <div className="flex min-w-0 flex-wrap items-center gap-2" role="alert">
        <Badge size="compact" variant="warn">下载失败</Badge>
        <span className="text-xs text-muted-foreground">检查网络与 Bot 日志</span>
      </div>
    ) : null}
    <Button type="button" size="sm" variant="outline" disabled={!enabled} onClick={() => setConfirming(true)}>{failed || job.status === "failed" ? "重试下载" : "下载到 Bot"}</Button>
  </>;
}

export default function PrefsFontStatus({ mode, family, enabled, upgradeRequired, onChange }: Props) {
  const font = useSyncExternalStore(subscribeFontState, readFontState, readFontState);
  const [draft, setDraft] = useState(family);
  const [editing, setEditing] = useState(mode === "custom");
  useEffect(() => { setDraft(family); setEditing(mode === "custom"); }, [family, mode]);
  const validated = normalizeFontFamily(draft);
  const checking = font.status === "checking";
  const status = {
    checking: "检测中", web: "WebUI 已加载", local: "本机已加载", system: "系统默认",
    missing: "未检测到", unknown: "无法检测", deferred: "已就绪，刷新后应用",
  }[font.status];
  return (
    <fieldset className="prefs-appearance__field">
      <legend className="prefs-appearance__label">界面字体</legend>
      <div className="prefs-segment prefs-segment--fill" role="group" aria-label="字体模式">
        {([["misans", "MiSans"], ["system", "系统默认"], ["custom", "自定义"]] as const).map(([value, label]) => (
          <button key={value} type="button" disabled={!enabled}
            className={cn("prefs-segment__btn", (editing ? value === "custom" : mode === value) && "prefs-segment__btn--active")}
            aria-pressed={editing ? value === "custom" : mode === value}
            onClick={() => {
              if (value === "custom") setEditing(true);
              else { setEditing(false); if (mode !== value) onChange(value, family); }
            }}>{label}</button>
        ))}
      </div>
      {editing ? (
        <form className="prefs-font-editor console-control-row console-control-row--compact" onSubmit={(event) => {
          event.preventDefault();
          if (enabled && validated) {
            if (mode === "custom" && validated === family) applyFontPreference(mode, family, true);
            else onChange("custom", validated);
          }
        }}>
          <Input aria-label="本机字体名称" placeholder="如 思源黑体" value={draft} maxLength={80}
            autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={validated === null}
            disabled={!enabled} onChange={(event) => setDraft(event.currentTarget.value)} />
          <Button type="submit" size="sm" variant="outline" disabled={!enabled || !validated}>应用字体</Button>
          {validated === null ? <p className="muted prefs-appearance__hint">请输入单一本机字体名称，不支持 CSS 或网址</p> : null}
        </form>
      ) : null}
      <div className="prefs-font-status">
        <div className="min-w-0" role="status">
          <div className="flex flex-wrap items-center gap-2">
            <span className="prefs-font-current">当前：{font.actual || "系统后备"}</span>
            {font.status !== "system" ? <Badge size="compact" variant={font.status === "web" || font.status === "local" ? "success" : font.status === "checking" ? "pending" : "secondary"}>{status}</Badge> : null}
          </div>
          {font.status === "missing" || font.status === "unknown" ? <p className="muted prefs-appearance__hint">{mode === "misans" ? "未能确认 MiSans，缺失时使用后备字体" : "本机字体不可确认，已使用后备字体"}</p> : null}
          {upgradeRequired ? <p className="muted prefs-appearance__hint">升级 Bot 后支持同步字体偏好</p> : null}
        </div>
        <div className="prefs-font-actions">
          {mode === "misans" && !editing && font.status !== "web" && font.status !== "deferred" ? <MiSansInstall enabled={enabled} /> : null}
          {mode !== "system" ? <Button type="button" size="sm" variant="outline" disabled={checking}
            onClick={() => applyFontPreference(mode, family, true)}>{font.status === "deferred" ? "立即应用" : "重新检测"}</Button> : null}
        </div>
      </div>
    </fieldset>
  );
}
