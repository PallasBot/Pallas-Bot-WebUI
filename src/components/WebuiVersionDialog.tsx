import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import { useEffect, useId, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, RefreshCw } from "lucide-react";
import {
  fetchWebuiVersions,
  openUpdateApplyJobEventSource,
  postUpdateApply,
} from "@/api/consoleApi";
import type { WebuiReleaseVersionCatalog, WebuiUpdateChannel } from "@/api/pallasTypes";
import { axiosErrorDetail } from "@/api/http";
import ReadmeMarkdown from "@/components/ReadmeMarkdown";
import SegTabs from "@/components/SegTabs";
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
import { TabsContent } from "@/components/ui/tabs";
import { readmeMarkdownToSafeHtml } from "@/utils/pluginReadme";
import { waitForUpdateApplyJob } from "@/utils/updateApplyJobStream";
import { pushConsoleToast } from "@/utils/consoleToast";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApplied?: (message: string, tag: string) => void;
};

const CHANNELS = [
  { value: "stable", label: "正式版" },
  { value: "dev", label: "开发版" },
] as const;
const DEV_TAG = /^dev-([0-9a-f]{40})$/;

function versionLabel(tag: string): string {
  const commit = DEV_TAG.exec(tag)?.[1];
  return commit ? `开发版 ${commit.slice(0, 8)}` : tag;
}

export default function WebuiVersionDialog({ open, onOpenChange, onApplied }: Props) {
  const [channel, setChannel] = useState<WebuiUpdateChannel>("stable");
  const [selectedTag, setSelectedTag] = useState("");
  const [expandedTag, setExpandedTag] = useState("");
  const notesId = useId();
  const [compatibleOnly, setCompatibleOnly] = useState(true);
  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState(0);
  const [hint, setHint] = useState("");
  const [error, setError] = useState("");

  const [preview, setPreview] = useState<WebuiReleaseVersionCatalog | null>(null);
  const versionsQ = useQuery({
    queryKey: channel === "dev" ? ["webui-release-versions", "dev"] : ["webui-release-versions"],
    queryFn: async ({ signal }) => {
      setPreview(null);
      let catalog = await fetchWebuiVersions(20, channel, -1);
      while (catalog.next_batch != null && !signal.aborted) {
        setPreview(catalog);
        const offset = catalog.next_batch;
        const batch = await fetchWebuiVersions(20, channel, offset);
        if (batch.channel !== catalog.channel || batch.current_tag !== catalog.current_tag ||
            batch.repo !== catalog.repo || batch.versions.some((entry, index) => entry.tag !== catalog.versions[offset + index]?.tag) ||
            (batch.next_batch != null && (batch.next_batch <= offset || batch.next_batch >= catalog.versions.length))) {
          throw new Error("版本列表已变化，请刷新");
        }
        const checked = new Map(batch.versions.map(entry => [entry.tag, entry]));
        catalog = {
          ...catalog,
          next_batch: batch.next_batch,
          versions: catalog.versions.map(entry => checked.get(entry.tag) ?? entry),
        };
      }
      if (!signal.aborted) {
        if (catalog.versions.some(entry => entry.pending)) throw new Error("版本列表已变化，请刷新");
        setPreview(null);
      }
      return catalog;
    },
    enabled: open,
    staleTime: 60_000,
    retry: false,
  });

  useEffect(() => {
    if (!open) {
      setPreview(null);
      setChannel("stable");
      setSelectedTag("");
      setExpandedTag("");
      setBusy(false);
      setPercent(0);
      setHint("");
      setError("");
    }
  }, [open]);

  const catalog = preview ?? versionsQ.data;
  const wrongChannel = Boolean(catalog && (
    channel === "dev" ? catalog.channel !== "dev" : catalog.channel === "dev"
  ));
  const versions = useMemo(
    () => wrongChannel ? [] : (catalog?.versions ?? []).filter((entry) => (
      channel === "dev" ? DEV_TAG.test(entry.tag) : !entry.tag.startsWith("dev-")
    )),
    [catalog, channel, wrongChannel],
  );
  const visible = useMemo(
    () => versions.filter((entry) => !compatibleOnly || entry.compatible || entry.pending),
    [versions, compatibleOnly],
  );
  const expandedEntry = visible.find((entry) => entry.tag === expandedTag);
  const expandedNotes = expandedEntry?.notes;
  const notesHtml = useMemo(() => readmeMarkdownToSafeHtml(expandedNotes ?? ""), [expandedNotes]);
  const recommended = versions.find((entry) => entry.compatible);
  const selected = selectedTag
    ? visible.find((entry) => entry.tag === selectedTag)
    : visible.find((entry) => entry.current && entry.compatible) || recommended;
  const canApply = Boolean(selected?.compatible && !selected.pending && !busy &&
    (preview || (versionsQ.isSuccess && !versionsQ.isFetching)));

  function changeChannel(next: string) {
    if (busy || (next !== "stable" && next !== "dev") || next === channel) return;
    setPreview(null);
    setSelectedTag("");
    setExpandedTag("");
    setError("");
    setChannel(next);
  }

  function toggleVersion(tag: string, compatible: boolean) {
    if (compatible) setSelectedTag(tag);
    setExpandedTag((expanded) => expanded === tag ? "" : tag);
  }

  async function applySelected() {
    if (!selected || !canApply) return;
    setBusy(true);
    setPercent(1);
    setHint("排队中…");
    setError("");
    try {
      const started = await (channel === "dev"
        ? postUpdateApply(selected.tag, "dev")
        : postUpdateApply(selected.tag));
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
            {catalog?.current_tag ? `当前安装 ${versionLabel(catalog.current_tag)}` : "选择兼容当前 Bot 的控制台版本"}
          </DialogDescription>
        </DialogHeader>
        <div className="version-select-dialog__body flex min-h-0 flex-1 flex-col gap-3 overflow-auto overscroll-contain px-4 py-3">
          <SegTabs
            value={channel}
            onValueChange={changeChannel}
            options={CHANNELS}
            ariaLabel="WebUI 更新频道"
            size="toolbar"
            tone="inset"
            fullOnNarrow
            disabled={busy}
          >
            <TabsContent key={channel} value={channel} className="mt-2 flex min-w-0 flex-col gap-3">
              {channel === "dev" ? <p className="muted text-xs">开发版可能不稳定，仅手动安装</p> : null}
              {wrongChannel ? (
                <p className="alert alert--err" role="alert">
                  {channel === "dev" ? "当前 Bot 不支持开发版频道，更新 Bot 后重试" : "返回的版本频道不匹配，刷新后重试"}
                </p>
              ) : null}
              {versionsQ.isError ? (
                <p className="alert alert--err">{axiosErrorDetail(versionsQ.error) || "WebUI 版本列表加载失败"}</p>
              ) : null}
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={compatibleOnly}
                    disabled={busy}
                    onCheckedChange={(value) => {
                      setCompatibleOnly(value === true);
                      if (value === true && !expandedEntry?.compatible) setExpandedTag("");
                    }}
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
                  disabled={busy || versionsQ.isFetching}
                  onClick={() => void versionsQ.refetch()}
                >
                  刷新
                </Button>
              </div>
              {versionsQ.isLoading && !catalog ? <ConsoleBlockSkeleton lines={4} label="读取 WebUI 版本列表" /> : null}
              <div className="flex flex-col gap-1.5" role="radiogroup" aria-label="WebUI 版本">
                {visible.map((entry) => {
                  const active = entry.tag === selected?.tag;
                  const expanded = entry.tag === expandedTag;
                  const detailId = `${notesId}-${entry.tag}`;
                  return (
                    <div
                      key={entry.tag}
                      className={`min-w-0 rounded-md border ${active ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"}`}
                    >
                      <div className="flex min-w-0 items-center gap-1 pr-2">
                        <button
                          type="button"
                          role="radio"
                          aria-checked={active}
                          disabled={!entry.compatible || busy}
                          className="flex min-w-0 flex-1 flex-col gap-1 rounded-md px-3 py-2 text-left disabled:cursor-not-allowed disabled:opacity-60"
                          onClick={() => toggleVersion(entry.tag, true)}
                        >
                          <span className="flex w-full flex-wrap items-center gap-1.5">
                            <strong className="min-w-0 break-all">{versionLabel(entry.tag)}</strong>
                            {entry.current ? <Badge variant="outline">当前</Badge> : null}
                            {entry.tag === recommended?.tag ? <Badge>推荐</Badge> : null}
                            <span className="ml-auto whitespace-nowrap text-xs text-muted-foreground">
                              {entry.published_at ? entry.published_at.slice(0, 10) : ""}
                            </span>
                          </span>
                          <span className={`break-words text-xs ${entry.compatible || entry.pending ? "text-muted-foreground" : "text-destructive"}`}>
                            {entry.pending ? versionsQ.isError ? "未完成验证" : "正在验证兼容性" : entry.compatible ? "兼容当前 Bot" : entry.reason || "与当前 Bot 不兼容"}
                          </span>
                        </button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="shrink-0"
                          aria-label={`${versionLabel(entry.tag)} 更新内容`}
                          aria-expanded={expanded}
                          aria-controls={detailId}
                          disabled={busy}
                          onClick={() => toggleVersion(entry.tag, entry.compatible === true)}
                        >
                          <ChevronDown aria-hidden="true" className={expanded ? "rotate-180" : undefined} />
                        </Button>
                      </div>
                      <div id={detailId} hidden={!expanded} className="min-w-0 border-t border-[var(--surface-divider)] px-3 py-2.5">
                        {expanded ? (
                          notesHtml ? (
                            <ReadmeMarkdown html={notesHtml} className="readme-markdown markdown-body min-w-0 overflow-x-auto" />
                          ) : (
                            <p className="m-0 text-sm text-muted-foreground">暂无更新说明</p>
                          )
                        ) : null}
                      </div>
                    </div>
                  );
                })}
                {!visible.length && versionsQ.isSuccess && !wrongChannel ? <p className="muted text-sm">没有符合筛选条件的版本</p> : null}
              </div>
            </TabsContent>
          </SegTabs>
          {error ? <p className="alert alert--err">{error}</p> : null}
          {busy ? (
            <div className="text-sm" role="status">
              <div className="mb-1 flex justify-between">
                <span>{hint || "正在处理…"}</span>
                <span>{percent}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded bg-muted">
                <div className="h-full bg-primary transition-[width] duration-200 ease-out" style={{ width: `${percent}%` }} />
              </div>
            </div>
          ) : null}
        </div>
        <VersionDialogFooter details={<p className="muted m-0 text-xs">切换 WebUI 不会重启 Bot；不兼容的版本不会提供下载</p>}>
          <Button type="button" variant="outline" className="shrink-0" disabled={busy} onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button type="button" className="h-auto min-w-0 whitespace-normal break-all" disabled={!canApply} onClick={() => void applySelected()}>
            {busy ? "切换中…" : selected?.current ? "重新安装此版本" : selected ? `切换至 ${versionLabel(selected.tag)}` : "选择版本"}
          </Button>
        </VersionDialogFooter>
      </DialogContent>
    </Dialog>
  );
}
