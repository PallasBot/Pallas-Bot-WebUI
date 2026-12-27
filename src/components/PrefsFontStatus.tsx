import { useEffect, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchMiSansStatus, installMiSans } from "@/api/uiPreferences";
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
  useEffect(() => {
    const current = readFontState();
    if (job?.status === "ready" && current.mode === "misans" && ["missing", "unknown"].includes(current.status)) {
      applyFontPreference("misans", current.family, true);
    }
  }, [job?.status]);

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

  if (query.isError) return <span className="muted">无法获取下载状态，请检查连接和 Bot 版本</span>;
  if (!job) return null;
  if (job.status === "ready") return <span role="status" className="muted">Bot 已安装</span>;
  if (job.status === "running") return <span role="status">Bot 下载中 {job.percent != null
    ? `${job.percent}%` : `${Math.round((job.received ?? 0) / 1048576)} MiB`}</span>;
  if (confirming) return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <p className="prefs-appearance__hint w-full">Bot 将从小米官网下载约 228 MB，保留约 20 MB 供所有设备使用；下载前请阅读
        <a className="underline" href="https://hyperos.mi.com/font/zh/download/" target="_blank" rel="noopener noreferrer">《MiSans 字体许可协议》</a>
      </p>
      <Button type="button" size="sm" disabled={!enabled || submitting} onClick={start}>同意并下载</Button>
      <Button type="button" size="sm" variant="outline" disabled={submitting} onClick={() => setConfirming(false)}>取消</Button>
    </div>
  );
  return <>
    {failed || job.status === "failed" ? <span role="alert">下载失败，请检查网络和 Bot 日志后重试</span> : null}
    <Button type="button" size="sm" variant="outline" disabled={!enabled} onClick={() => setConfirming(true)}>下载到 Bot</Button>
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
    missing: "未检测到", unknown: "无法检测",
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
        <div className="flex flex-wrap gap-2">
          {mode === "misans" && !editing && font.status !== "web" ? <MiSansInstall enabled={enabled} /> : null}
          {mode !== "system" ? <Button type="button" size="sm" variant="outline" disabled={checking}
            onClick={() => applyFontPreference(mode, family, true)}>重新检测</Button> : null}
        </div>
      </div>
    </fieldset>
  );
}
