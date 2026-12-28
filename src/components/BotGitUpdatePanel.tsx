import { queryKeys } from "@/api/queryKeys";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpToLine, ChevronRight, GitBranch, ListOrdered, RotateCcw, Tag, Undo2, Zap, ArrowLeftRight, GitCommit, Clock } from "lucide-react";
import {
  fetchBotGitHistory,
  fetchBotGitStatus,
  putPluginConfig,
} from "@/api/fullConsole";
import type { BotGitHistoryItem, BotGitUiMode } from "@/api/pallasTypes";
import { axiosErrorDetail } from "@/api/http";
import { ConsoleMetaItem, ConsoleMetaRow } from "@/components/ConsoleMeta";
import ConfigHelpTrigger from "@/components/config/ConfigHelpTrigger";
import ChromeField from "@/components/ChromeField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import "@/styles/event-timeline.css";
import { cn } from "@/lib/utils";
import { useConsolePrefs } from "@/hooks/useConsolePrefs";
import { pushConsoleToast } from "@/utils/consoleToast";
import { invalidatePluginCatalogQueries } from "@/utils/catalogQueryInvalidation";

const PB_WEBUI_PLUGIN = "pb_webui";
const BOT_UPDATE_TRACK = "pallas_bot_update_track";
const BOT_UPDATE_BRANCH = "pallas_bot_update_branch";
/** 返回历史条数选项与文案所需的一组逻辑 */
const HISTORY_LIMITS = [5, 10, 20, 50] as const;
/** 分支轨道仅允许官方主干，与后端 BOT_GIT_TRACK_BRANCHES 一致 */
const ALLOWED_TRACK_BRANCHES = ["dev", "main"] as const;
const BTN_ICO = "size-3.5 shrink-0 transition-transform duration-200 ease-out";

function coerceTrackBranch(value: string | undefined | null): (typeof ALLOWED_TRACK_BRANCHES)[number] {
  const name = String(value || "")
    .trim()
    .replace(/^origin\//, "");
  return ALLOWED_TRACK_BRANCHES.includes(name as (typeof ALLOWED_TRACK_BRANCHES)[number])
    ? (name as (typeof ALLOWED_TRACK_BRANCHES)[number])
    : "dev";
}

function trackToMode(track: string | undefined): BotGitUiMode {
  return track === "branch" || track === "commit" ? "commit" : "release";
}

function modeToTrack(mode: BotGitUiMode): "release" | "branch" {
  return mode === "commit" ? "branch" : "release";
}

function formatGitDate(raw: string): string {
  const s = (raw || "").trim();
  if (!s) return "—";
  // 2026-08-02 17:05:00 +0800 / ISO
  const m = s.match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (m) return `${m[2]}-${m[3]} ${m[4]}:${m[5]}`;
  const d = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (d) return `${d[2]}-${d[3]}`;
  return s.length > 16 ? s.slice(0, 16) : s;
}

export type BotBranchSnapshot = {
  branch: string;
  local: string;
  tip: string;
  atTip: boolean;
};

type Props = {
  onBranchSnapshot?: (snapshot: BotBranchSnapshot | null) => void;
  disabled?: boolean;
  expectedDeploymentMode?: string;
  applyBusy?: boolean;
  showApplyProgress?: boolean;
  applyPercent?: number;
  applyHint?: string;
  onApply: (opts: {
    mode: BotGitUiMode;
    branch: string;
    ref: string;
    strategy: "safe" | "force";
    restart: boolean;
  }) => Promise<void>;
  confirm: (opts: {
    title: string;
    subtitle: string;
    confirmLabel?: string;
    confirmVariant?: "default" | "destructive";
  }) => Promise<boolean>;
};

export default function BotGitUpdatePanel({
  disabled = false,
  expectedDeploymentMode,
  onBranchSnapshot,
  applyBusy = false,
  showApplyProgress = true,
  applyPercent = 0,
  applyHint = "",
  onApply,
  confirm,
}: Props) {
  const qc = useQueryClient();
  const { botGitHistoryLimit: historyLimit, setBotGitHistoryLimit } = useConsolePrefs();
  const [selectedMode, setMode] = useState<BotGitUiMode>("release");
  const [branch, setBranch] = useState("");
  const [configBusy, setConfigBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [showForce, setShowForce] = useState(false);
  const historyHeader = useRef<HTMLDivElement>(null);

  const statusQ = useQuery({
    queryKey: ["bot-git-status"],
    queryFn: fetchBotGitStatus,
    staleTime: 30_000,
    retry: 1,
  });
  const releaseOnly = statusQ.data?.deployment_mode === "docker";
  const mode = releaseOnly ? "release" : selectedMode;
  const statusMismatch = Boolean(expectedDeploymentMode &&
    statusQ.data && statusQ.data.deployment_mode !== expectedDeploymentMode &&
    (releaseOnly || expectedDeploymentMode === "docker"));
  const supportsForce = !releaseOnly;
  const historyEnabled =
    !statusMismatch && (Boolean(statusQ.data?.git_available) || (releaseOnly && mode === "release")) &&
    (mode === "release" || Boolean(branch));

  useEffect(() => {
    const data = statusQ.data;
    if (!data) return;
    setMode(data.deployment_mode === "docker" ? "release" : trackToMode(String(data.update_track || "")));
    const preferred = String(data.update_branch || "").trim();
    const cur = String(data.current_branch || "").trim();
    const next = coerceTrackBranch(preferred || (cur !== "HEAD" ? cur : "") || "dev");
    setBranch((prev) => (ALLOWED_TRACK_BRANCHES.includes(prev as (typeof ALLOWED_TRACK_BRANCHES)[number]) ? prev : next));
  }, [statusQ.data]);

  const historyQ = useQuery({
    queryKey: ["bot-git-history", mode, branch, historyLimit],
    queryFn: () =>
      fetchBotGitHistory({
        mode,
        branch: mode === "commit" ? branch : "",
        limit: historyLimit,
      }),
    enabled: historyEnabled,
    staleTime: 20_000,
    retry: 1,
  });

  useEffect(() => {
    if (!onBranchSnapshot) return;
    if (!historyEnabled || mode !== "commit") {
      onBranchSnapshot(null);
      return;
    }
    // Changing only the row limit should not replace the last verified tip with a stale summary.
    if (!historyQ.isSuccess || historyQ.isFetching || historyQ.isPlaceholderData) return;
    const history = historyQ.data;
    const newest = history?.items.find((item) => item.is_latest);
    if (history?.mode !== "commit" || history.branch !== branch || !newest) {
      onBranchSnapshot(null);
      return;
    }
    const local = history.head?.short_sha || history.head?.sha || history.items.find((item) => item.is_head)?.short_ref || "";
    const tip = newest.short_ref || newest.ref;
    onBranchSnapshot({ branch, local, tip, atTip: Boolean(newest.is_head) });
  }, [branch, historyEnabled, historyQ.data, historyQ.isSuccess, historyQ.isFetching, historyQ.isPlaceholderData, mode, onBranchSnapshot]);

  const branches = [...ALLOWED_TRACK_BRANCHES];

  const items = historyQ.data?.items || [];
  const previewItems = items.filter((item, index) => index === 0 || item.is_head || item.is_latest);
  const collapsed = !expanded && items.length > previewItems.length;
  const visibleItems = collapsed ? previewItems : items;
  const headIndex = useMemo(() => items.findIndex((it) => it.is_head), [items]);
  const head = historyQ.data?.head || statusQ.data?.head;
  // Loading or stale placeholder rows cannot establish the current commit is outside the result.
  const headOutsideHistory = historyEnabled && historyQ.isSuccess && !historyQ.isFetching && !historyQ.isPlaceholderData
    && headIndex < 0 && Boolean(head?.short_sha || head?.tag);

  const locked = disabled || applyBusy || configBusy || statusMismatch;
  async function persistModeAndBranch(nextMode: BotGitUiMode, nextBranch: string) {
    setConfigBusy(true);
    try {
      await putPluginConfig(PB_WEBUI_PLUGIN, {
        [BOT_UPDATE_TRACK]: modeToTrack(nextMode),
        [BOT_UPDATE_BRANCH]: nextMode === "commit" ? nextBranch : "",
      });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["bot-git-status"] }),
        qc.invalidateQueries({ queryKey: ["bot-git-history"] }),
        qc.invalidateQueries({ queryKey: queryKeys.updateCheckAll }),
        qc.invalidateQueries({ queryKey: queryKeys.autoUpdate }),
        invalidatePluginCatalogQueries(qc),
      ]);
    } catch (e) {
      const detail = axiosErrorDetail(e) || (e instanceof Error ? e.message : String(e));
      pushConsoleToast(detail, "err");
      throw e;
    } finally {
      setConfigBusy(false);
    }
  }

  async function onModeChange(next: BotGitUiMode) {
    if (next === mode) return;
    setMode(next);
    try {
      await persistModeAndBranch(next, branch);
      pushConsoleToast(next === "commit" ? "已切换为分支更新" : "已切换为正式版本更新", "ok");
    } catch {
      setMode(trackToMode(String(statusQ.data?.update_track || "")));
    }
  }

  async function onBranchChange(next: string) {
    const allowed = coerceTrackBranch(next);
    if (allowed === branch) return;
    setBranch(allowed);
    try {
      await persistModeAndBranch("commit", allowed);
      pushConsoleToast(`已跟踪分支 ${allowed}`, "ok");
    } catch {
      setBranch(coerceTrackBranch(statusQ.data?.update_branch || statusQ.data?.current_branch));
    }
  }

  async function runApply(opts: {
    ref: string;
    strategy: "safe" | "force";
    restart: boolean;
    label: string;
    /** 由提交祖先关系确定方向；未知或其他分支时使用中性切换。 */
    direction?: "update" | "rollback" | "switch";
  }) {
    if (locked || (releaseOnly && opts.strategy === "force")) return;
    const force = opts.strategy === "force";
    const rollback = opts.direction === "rollback";
    const switching = opts.direction === "switch";
    const safeTitle = rollback ? "回退 Bot" : switching ? `切换 Bot ${mode === "commit" ? "提交" : "版本"}` : "更新 Bot";
    const forceTitle = rollback ? "强制回退 Bot" : switching ? "强制切换 Bot" : "强制更新 Bot";
    const safeConfirm = rollback ? "回退到此"
      : switching ? mode === "commit" ? "切换到此提交" : releaseOnly ? "覆盖到此" : "切换到此版本"
      : releaseOnly ? (opts.restart ? "覆盖并重启" : "覆盖更新")
      : opts.restart ? "更新并重启" : "更新";
    const forceConfirm = rollback ? "强制回退" : switching ? "强制切换" : "强制更新";
    if (
      !(await confirm({
        title: force ? forceTitle : safeTitle,
        subtitle: releaseOnly
          ? `将当前容器${rollback ? "回退" : "覆盖更新"}到 ${opts.label}；${opts.restart ? "随后重启 Bot" : "需要手动重启 Bot"}，重建容器会恢复镜像版本`
          : force
          ? `将执行 git reset --hard 到 ${opts.label}；未提交改动及目标后的本地提交可能丢失；${opts.restart ? "随后重启 Bot" : "需手动重启 Bot"}`
          : mode === "commit" && (rollback || switching)
            ? `将 Bot ${rollback ? "回退" : "切换"}到 ${opts.label}；独立提交保留原有分支，需手动重启 Bot`
            : rollback
              ? `将 Bot 回退到 ${opts.label}；${opts.restart ? "随后重启 Bot" : "需手动重启 Bot"}`
              : `将 Bot 更新到 ${opts.label}；${opts.restart ? "随后重启 Bot" : "需手动重启 Bot"}`,
        confirmLabel: force ? forceConfirm : safeConfirm,
        confirmVariant: force || rollback || switching ? "destructive" : "default",
      }))
    ) {
      return;
    }
    await onApply({
      mode,
      branch: mode === "commit" ? branch : "",
      ref: opts.ref,
      strategy: opts.strategy,
      restart: opts.restart,
    });
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["bot-git-status"] }),
      qc.invalidateQueries({ queryKey: ["bot-git-history"] }),
      qc.invalidateQueries({ queryKey: queryKeys.updateCheckAll }),
    ]);
  }

  function rowLabel(item: BotGitHistoryItem): string {
    const raw = item.short_ref || item.ref;
    if (item.kind === "commit" || mode === "commit") {
      return raw.slice(0, 7);
    }
    return raw;
  }

  if (statusQ.isLoading) {
    return <p className="muted text-sm">正在检查 Bot 的安装方式和更新状态…</p>;
  }

  if (statusQ.isError || !statusQ.data) {
    return <p className="muted text-sm">无法确认 Bot 的更新方式，请重新检查</p>;
  }

  if (statusMismatch) {
    return <p className="alert alert--warn text-sm">部署状态不一致，重新检查版本后再更新</p>;
  }

  if (statusQ.data.git_available === false && !releaseOnly) {
    return <p className="muted text-sm">当前安装不支持从此处更新 Bot，请使用原来的安装方式更新</p>;
  }

  return (
    <div className="bot-git-panel">
      <div className="bot-git-panel__toolbar console-control-row console-control-row--compact" data-mode={releaseOnly ? "docker" : mode}>
          {!releaseOnly ? <ChromeField label="版本来源" icon={Tag}>
            <Select
              value={mode}
              onValueChange={(v) => void onModeChange(v === "commit" ? "commit" : "release")}
              disabled={locked || releaseOnly}
            >
              <SelectTrigger className="bot-git-panel__select" title={mode === "commit" ? "分支提交" : "正式版本"}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="release">正式版本</SelectItem>
                {!releaseOnly ? <SelectItem value="commit">分支提交</SelectItem> : null}
              </SelectContent>
            </Select>
          </ChromeField> : null}

          {!releaseOnly && mode === "commit" ? (
            <ChromeField label="分支" icon={GitBranch}>
              <Select
                value={branch || undefined}
                onValueChange={(v) => void onBranchChange(v)}
                disabled={locked || !branches.length}
              >
                <SelectTrigger className="bot-git-panel__select" title={branch}>
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  {branches.map((b) => (
                    <SelectItem key={b} value={b}>
                      {b}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </ChromeField>
          ) : null}

          <ChromeField label="显示条数" icon={ListOrdered}>
            <Select
              value={String(historyLimit)}
              onValueChange={(v) => setBotGitHistoryLimit(Number(v))}
              disabled={locked}
            >
              <SelectTrigger className="bot-git-panel__select" title={`近 ${historyLimit} 条`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {HISTORY_LIMITS.map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    近 {n} 条
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </ChromeField>

      </div>


      {applyBusy && showApplyProgress ? (
        <div className="bot-git-panel__progress muted text-sm" role="status">
          {applyHint || "正在更新 Bot…"}
          {applyPercent > 0 ? ` · ${Math.round(applyPercent)}%` : ""}
        </div>
      ) : null}

      {historyQ.isError ? (
        <p className="alert alert--err text-sm">历史加载失败：{axiosErrorDetail(historyQ.error)}</p>
      ) : null}

      <div ref={historyHeader} className="bot-git-panel__history-head">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <h4>{mode === "commit" ? "提交历史" : "版本历史"}</h4>
          <ConfigHelpTrigger title="版本操作">
            <p>{releaseOnly
              ? "仅覆盖当前容器；历史版本更新或回退后需手动重启，重建容器会清除覆盖"
              : "历史提交需手动重启 Bot；独立提交保留原有分支；强制操作可能丢失本地改动"}</p>
          </ConfigHelpTrigger>
          <ConsoleMetaRow>
            {mode === "commit" && statusQ.data.upstream_ref && <ConsoleMetaItem icon={GitBranch} label="跟踪" outline>{statusQ.data.upstream_ref}</ConsoleMetaItem>}
            {headOutsideHistory && <ConsoleMetaItem icon={GitCommit} label="本地当前" showLabel>{head?.tag || head?.short_sha}（不在近 {historyLimit} 条内）</ConsoleMetaItem>}
            {mode === "commit" && statusQ.data.current_branch === "HEAD" && <Badge variant="warn" size="compact">独立提交</Badge>}
            {mode === "commit" && (statusQ.data.commits_behind ?? 0) > 0 && <Badge variant="warn" size="compact">落后 {statusQ.data.commits_behind} 个提交</Badge>}
          </ConsoleMetaRow>
        </div>
        <div className="bot-git-panel__history-tools">
          {items.length > previewItems.length ? (
            <Button type="button" variant="ghost" size="sm" className="hover:bg-transparent active:bg-transparent" aria-expanded={expanded}
              aria-label={expanded ? "收起版本历史" : `查看全部 ${items.length} 条版本记录`}
              onClick={() => {
                if (expanded) historyHeader.current?.scrollIntoView?.({ block: "nearest" });
                setExpanded((current) => !current);
              }}>
              <ChevronRight className={cn("size-4", expanded && "rotate-90")} aria-hidden />
              {expanded ? "收起" : `全部 ${items.length} 条`}
            </Button>
          ) : null}
          {supportsForce ? (
            <Button type="button" variant="ghost" size="sm" aria-expanded={showForce} disabled={locked}
              onClick={() => setShowForce((current) => !current)}>
              {showForce ? "隐藏强制操作" : "显示强制操作"}
            </Button>
          ) : null}
        </div>
      </div>
      {supportsForce && showForce ? <p className="alert alert--warn text-xs">强制操作可能丢失本地改动</p> : null}
      {historyQ.isLoading ? (
        <p className="muted text-sm">加载历史…</p>
      ) : !items.length ? (
        <p className="muted text-sm">暂无记录</p>
      ) : (
        <ol className="event-timeline bot-git-panel__timeline" aria-label={mode === "commit" ? "提交历史" : "版本历史"}>
          {visibleItems.map((item) => {
            const otherBranch = statusQ.data?.current_branch && statusQ.data.current_branch !== "HEAD"
              && statusQ.data.current_branch !== branch;
            const direction = mode === "commit"
              ? otherBranch ? "switch"
                : item.relation === "ancestor" ? "rollback"
                  : item.relation === "descendant" ? "update" : "switch"
              : headIndex >= 0 ? items.indexOf(item) > headIndex ? "rollback" : "update"
                : item.is_latest ? "update" : "switch";
            const rollback = direction === "rollback";
            const switching = direction === "switch";
            // Latest follows the existing update action and restart capability.
            // Unknown / diverged commits are exact selections, not assumed updates.
            const latestUpdate = Boolean(item.is_latest) && direction === "update";
            const restart = latestUpdate && Boolean(statusQ.data?.restart_available);
            const safeLabel = rollback ? "回退到此"
              : switching ? mode === "commit" ? "切换到此提交" : releaseOnly ? "覆盖到此" : "切换到此版本"
              : latestUpdate
                ? releaseOnly ? restart ? "覆盖并重启" : "覆盖到最新" : restart ? "更新并重启" : "更新到最新"
                : releaseOnly ? "覆盖到此" : "更新到此";
            const forceLabel = rollback ? "强制回退" : switching ? "强制切换"
              : latestUpdate ? "强制更新到最新" : "强制更新";
            const targetRef = latestUpdate ? "" : item.ref;
            const targetLabel = latestUpdate ? mode === "commit" ? `origin/${branch} 最新` : "最新 Release" : rowLabel(item);
            return (
              <li key={`${item.kind}:${item.ref}`} data-tone={item.is_head ? "info" : item.is_latest ? "success" : "neutral"}
                className="bot-git-panel__timeline-row">
                <div className="bot-git-panel__timeline-content">
                  <div className="bot-git-panel__timeline-meta">
                    <code title={item.ref}>{rowLabel(item)}</code>
                    <ConsoleMetaRow className="bot-git-panel__date">
                      <ConsoleMetaItem icon={Clock} label={mode === "commit" ? "提交时间" : "发布时间"} title={item.date}>{formatGitDate(item.date)}</ConsoleMetaItem>
                    </ConsoleMetaRow>
                    {item.is_latest ? <Badge size="compact" variant="success">最新</Badge> : null}
                    {item.is_head ? <Badge size="compact" variant="secondary">本地当前</Badge> : null}
                  </div>
                  <div className="bot-git-panel__msg">{item.message || "—"}</div>
                </div>
                {!item.is_head ? (
                  <div className="bot-git-panel__row-actions">
                    <Button
                      type="button"
                      size="sm"
                      variant={latestUpdate ? "default" : "outline"}
                      className="group"
                      disabled={locked}
                      onClick={() => void runApply({ ref: targetRef, strategy: "safe", restart, label: targetLabel, direction })}
                    >
                      {rollback ? <Undo2 className={cn(BTN_ICO, "group-hover:-rotate-12")} aria-hidden />
                        : switching ? <ArrowLeftRight className={BTN_ICO} aria-hidden />
                          : <ArrowUpToLine className={cn(BTN_ICO, "group-hover:-translate-y-0.5")} aria-hidden />}
                      {safeLabel}
                    </Button>
                    {supportsForce && showForce ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        className="group"
                        disabled={locked}
                        onClick={() => void runApply({ ref: targetRef, strategy: "force", restart, label: targetLabel, direction })}
                      >
                        {rollback ? <RotateCcw className={cn(BTN_ICO, "group-hover:-rotate-45")} aria-hidden />
                          : <Zap className={cn(BTN_ICO, "group-hover:scale-110 group-hover:rotate-6")} aria-hidden />}
                        {forceLabel}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}

    </div>
  );
}
