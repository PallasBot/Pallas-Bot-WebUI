import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import {
  fetchWebuiVersions,
  openUpdateApplyJobEventSource,
  postUpdateApply,
} from "@/api/consoleApi";
import { axiosErrorDetail } from "@/api/http";
import ReadmeMarkdown from "@/components/ReadmeMarkdown";
import VersionDialogFooter from "@/components/VersionDialogFooter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { readmeMarkdownToSafeHtml } from "@/utils/pluginReadme";
import { waitForUpdateApplyJob } from "@/utils/updateApplyJobStream";
import { pushConsoleToast } from "@/utils/consoleToast";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApplied?: (message: string, tag: string) => void;
};

export default function WebuiVersionDialog({ open, onOpenChange, onApplied }: Props) {
  const [selectedTag, setSelectedTag] = useState("");
  const [compatibleOnly, setCompatibleOnly] = useState(true);
  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState(0);
  const [hint, setHint] = useState("");
  const [error, setError] = useState("");

  const versionsQ = useQuery({
    queryKey: ["webui-release-versions"],
    queryFn: () => fetchWebuiVersions(20),
    enabled: open,
    staleTime: 60_000,
    retry: 1,
  });

  useEffect(() => {
    if (!open) {
      setSelectedTag("");
      setBusy(false);
      setPercent(0);
      setHint("");
      setError("");
    }
  }, [open]);

  const versions = versionsQ.data?.versions ?? [];
  const visible = useMemo(
    () => versions.filter((entry) => !compatibleOnly || entry.compatible),
    [versions, compatibleOnly],
  );
  const selected = versions.find((entry) => entry.tag === selectedTag) || null;

  useEffect(() => {
    if (!open || selectedTag || !versions.length) return;
    const preferred = versions.find((entry) => entry.current) || versions.find((entry) => entry.compatible);
    if (preferred) setSelectedTag(preferred.tag);
  }, [open, selectedTag, versions]);

  async function applySelected() {
    if (!selected || !selected.compatible || busy) return;
    setBusy(true);
    setPercent(1);
    setHint("排队中…");
    setError("");
    try {
      const started = await postUpdateApply(selected.tag);
      if (!started.job_id) throw new Error("未返回更新任务 ID");
      const done = await waitForUpdateApplyJob(
        started.job_id,
        openUpdateApplyJobEventSource,
        (progress) => {
          setPercent(progress.percent);
          setHint(progress.message || "正在应用更新…");
        },
        { kind: "web" },
      );
      setPercent(100);
      const message = done.result?.message || done.message || "WebUI 已更新";
      pushConsoleToast(message, "ok");
      onOpenChange(false);
      onApplied?.(message, selected.tag);
      window.setTimeout(() => window.location.reload(), 1200);
    } catch (err) {
      const detail = axiosErrorDetail(err) || "WebUI 版本切换失败";
      setError(detail);
      pushConsoleToast(detail, "err");
    } finally {
      setBusy(false);
      setPercent(0);
      setHint("");
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="version-select-dialog flex max-h-[min(820px,calc(100dvh-24px))] w-[min(700px,calc(100vw-24px))] max-w-[min(700px,calc(100vw-24px))] flex-col gap-0 overflow-hidden bg-card p-0">
        <DialogHeader className="shrink-0 border-b border-b-[var(--surface-divider)] px-4 py-3 text-left">
          <DialogTitle>WebUI · 版本选择</DialogTitle>
          <DialogDescription>
            {versionsQ.data?.current_tag ? `当前安装 ${versionsQ.data.current_tag}` : "选择兼容当前 Bot 的控制台版本"}
          </DialogDescription>
        </DialogHeader>
        <div className="version-select-dialog__body flex min-h-0 flex-1 flex-col gap-3 overflow-auto overscroll-contain px-4 py-3">
          {versionsQ.isLoading ? <p className="muted" role="status">正在读取发布版本…</p> : null}
          {versionsQ.isError ? (
            <p className="alert alert--err">{axiosErrorDetail(versionsQ.error) || "WebUI 版本列表加载失败"}</p>
          ) : null}
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={compatibleOnly}
                onCheckedChange={(value) => setCompatibleOnly(value === true)}
              />
              仅显示兼容版本
            </label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={RefreshCw}
              iconMotion="spin"
              iconBusy={versionsQ.isFetching}
              className="ml-auto"
              disabled={versionsQ.isFetching}
              onClick={() => void versionsQ.refetch()}
            >
              刷新
            </Button>
          </div>
          <div className="flex flex-col gap-1.5" role="radiogroup" aria-label="WebUI 版本">
            {visible.map((entry) => {
              const active = entry.tag === selectedTag;
              return (
                <button
                  key={entry.tag}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={!entry.compatible}
                  className={`flex w-full flex-col gap-1 rounded-md border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                    active ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"
                  }`}
                  onClick={() => setSelectedTag(entry.tag)}
                >
                  <span className="flex flex-wrap items-center gap-1.5">
                    <strong>{entry.tag}</strong>
                    {entry.current ? <Badge variant="outline">当前</Badge> : null}
                    {entry.tag === versions.find((v) => v.compatible)?.tag ? <Badge>推荐</Badge> : null}
                    <span className="ml-auto text-xs text-muted-foreground">
                      {entry.published_at ? entry.published_at.slice(0, 10) : ""}
                    </span>
                  </span>
                  <span className={`text-xs ${entry.compatible ? "text-muted-foreground" : "text-destructive"}`}>
                    {entry.compatible ? "兼容当前 Bot" : entry.reason || "与当前 Bot 不兼容"}
                  </span>
                </button>
              );
            })}
            {!visible.length ? <p className="muted text-sm">没有符合筛选条件的版本</p> : null}
          </div>
          {selected?.notes ? (
            <div className="rounded-md border p-3">
              <div className="mb-2 text-sm font-medium">{selected.tag} 更新内容</div>
              <ReadmeMarkdown
                html={readmeMarkdownToSafeHtml(selected.notes)}
                className="max-h-48 overflow-auto text-sm"
              />
            </div>
          ) : null}
          {error ? <p className="alert alert--err">{error}</p> : null}
          {busy ? (
            <div className="text-sm" role="status">
              <div className="mb-1 flex justify-between">
                <span>{hint || "正在处理…"}</span>
                <span>{percent}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded bg-muted">
                <div className="h-full bg-primary transition-all" style={{ width: `${percent}%` }} />
              </div>
            </div>
          ) : null}
        </div>
        <VersionDialogFooter details={<p className="muted m-0 text-xs">切换 WebUI 不会重启 Bot；不兼容的版本不会提供下载</p>}>
          <Button type="button" variant="outline" className="shrink-0" disabled={busy} onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button type="button" className="h-auto min-w-0 whitespace-normal break-all" disabled={!selected?.compatible || busy} onClick={() => void applySelected()}>
            {busy ? "切换中…" : selected?.current ? "重新安装此版本" : selected ? `切换至 ${selected.tag}` : "选择版本"}
          </Button>
        </VersionDialogFooter>
      </DialogContent>
    </Dialog>
  );
}
