import { useCallback, useEffect, useId, useState } from "react";
import { ChevronDown, ExternalLink, Eye, EyeOff, KeyRound, RefreshCw, Save, Trash2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { fetchPluginConfig, putPluginConfig } from "@/api/console";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ConsoleConfirmOptions } from "@/hooks/useConsoleConfirm";
import { invalidatePluginCatalogQueries } from "@/utils/catalogQueryInvalidation";
import { pushConsoleToast } from "@/utils/consoleToast";

const PLUGIN = "pb_protocol";
const FIELD = "pallas_protocol_github_token";
const TOKEN_CREATE_URL = "https://github.com/settings/personal-access-tokens/new";
const TOKEN_GUIDE_URL = "https://docs.github.com/zh/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens";

type TokenStatus = "loading" | "configured" | "empty" | "unavailable" | "error";
type Props = {
  disabled: boolean;
  onBusyChange: (busy: boolean) => void;
  onDirtyChange: (dirty: boolean) => void;
  confirm: (options: ConsoleConfirmOptions) => Promise<boolean>;
};

export default function GithubUpdateTokenSettings({ disabled, onBusyChange, onDirtyChange, confirm }: Props) {
  const qc = useQueryClient();
  const bodyId = useId();
  const [expanded, setExpanded] = useState(false);
  const [status, setStatus] = useState<TokenStatus>("loading");
  const [revision, setRevision] = useState<string | null>();
  const [draft, setDraft] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState<"save" | "clear" | null>(null);
  const [error, setError] = useState("");
  const [saveFailed, setSaveFailed] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let current = true;
    setStatus("loading");
    setError("");
    setSaveFailed(false);
    void fetchPluginConfig(PLUGIN).then((data) => {
      if (!current) return;
      const field = data.fields.find((row) => row.name === FIELD);
      setRevision(data.revision);
      setStatus(!field ? "unavailable" : String(field.current ?? "").trim() ? "configured" : "empty");
    }).catch(() => {
      if (current) {
        setStatus("error");
        setError("无法读取令牌配置，重试后再操作");
      }
    });
    return () => { current = false; };
  }, [reload]);

  useEffect(() => () => {
    onBusyChange(false);
    onDirtyChange(false);
  }, [onBusyChange, onDirtyChange]);

  const changeDraft = useCallback((value: string) => {
    setDraft(value);
    onDirtyChange(Boolean(value.trim()));
  }, [onDirtyChange]);

  const canEdit = status === "configured" || status === "empty";
  const locked = disabled || Boolean(busy) || !canEdit;

  async function persist(next: string) {
    setBusy(next ? "save" : "clear");
    onBusyChange(true);
    setError("");
    setSaveFailed(false);
    try {
      const saved = await putPluginConfig(PLUGIN, { [FIELD]: next }, ...(revision ? [revision] : []));
      setRevision(saved.revision);
      setStatus(next ? "configured" : "empty");
      changeDraft("");
      setRevealed(false);
      await invalidatePluginCatalogQueries(qc);
      pushConsoleToast(next ? "GitHub 令牌已保存；若未立即生效可重启 Bot" : "GitHub 令牌已清除；若未立即生效可重启 Bot", "ok");
    } catch {
      // 不透传可能含请求参数的错误，保留草稿；刷新配置后可安全重试
      setError("令牌保存失败，刷新配置后重试");
      setSaveFailed(true);
      pushConsoleToast("GitHub 令牌保存失败", "err");
    } finally {
      setBusy(null);
      onBusyChange(false);
    }
  }

  async function clearToken() {
    if (await confirm({
      title: "清除 GitHub 令牌",
      subtitle: "清除后将以匿名方式检查更新；新令牌草稿也会清除",
      confirmLabel: "清除",
    })) await persist("");
  }

  const statusText = { loading: "加载中", configured: "已配置", empty: "未配置", unavailable: "不支持", error: "读取失败" }[status];
  return (
    <section className="git-mirror-dialog__block git-mirror-dialog__settings" aria-label="GitHub 令牌配置">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={bodyId}
        className="flex min-h-9 w-full cursor-pointer items-center gap-2 rounded text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        onClick={() => { setExpanded(!expanded); setRevealed(false); }}
      >
        <KeyRound size={15} className="shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1 text-sm font-semibold">GitHub 令牌</span>
        <Badge variant={status === "configured" ? "success" : status === "error" ? "warn" : "outline"} size="compact">{statusText}</Badge>
        <ChevronDown size={16} aria-hidden="true" className={expanded ? "shrink-0 rotate-180" : "shrink-0"} />
      </button>
      {expanded && (
        <div id={bodyId} className="grid min-w-0 gap-3">
          <p className="muted m-0 text-xs leading-relaxed">
            可选；用于 GitHub 官方版本检查和下载，缓解 API 限流
          </p>
          <div className="grid min-w-0 gap-1.5 rounded-[var(--radius-control,8px)] border border-[var(--border)] px-3 py-2.5">
            <p className="m-0 text-xs font-medium">获取令牌</p>
            <p className="muted m-0 text-xs leading-relaxed">创建细粒度令牌（Fine-grained PAT），设置有效期，仓库范围选择公开仓库即可，无需写入权限或私有仓库访问</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <a href={TOKEN_CREATE_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-[var(--accent)] underline underline-offset-2">创建令牌 <ExternalLink size={12} aria-hidden="true" /></a>
              <a href={TOKEN_GUIDE_URL} target="_blank" rel="noopener noreferrer" className="muted text-xs underline underline-offset-2">GitHub 官方说明</a>
            </div>
          </div>
          {status === "unavailable" ? (
            <p className="muted text-sm">当前 Bot 版本未提供令牌配置</p>
          ) : (
            <form name="github-token-settings" autoComplete="off" onSubmit={(event) => event.preventDefault()} className="git-mirror-dialog__toolbar">
              <div className="git-mirror-dialog__preferred relative">
                <Input
                  id="update-github-token"
                  name="github-access-token"
                  aria-label="GitHub 访问令牌"
                  type={revealed ? "text" : "password"}
                  className="h-9 w-full pr-10"
                  autoComplete="new-password"
                  spellCheck={false}
                  autoCapitalize="off"
                  placeholder={status === "configured" ? "输入新令牌以替换" : "输入 GitHub 访问令牌"}
                  disabled={locked}
                  value={draft}
                  onChange={(event) => changeDraft(event.target.value)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  icon={revealed ? EyeOff : Eye}
                  className="absolute inset-y-0 right-0.5 my-auto text-muted-foreground"
                  aria-label={revealed ? "隐藏内容" : "显示内容"}
                  aria-pressed={revealed}
                  disabled={locked}
                  onClick={() => setRevealed((value) => !value)}
                />
              </div>
              <div className="git-mirror-dialog__actions">
                <Button type="button" size="sm" icon={Save} iconBusy={busy === "save"} disabled={locked || !draft.trim() || saveFailed} onClick={() => void persist(draft.trim())}>
                  {busy === "save" ? "保存中…" : "保存令牌"}
                </Button>
                {status === "configured" && (
                  <Button type="button" variant="outline" size="sm" icon={Trash2} disabled={locked || saveFailed} onClick={() => void clearToken()}>
                    {busy === "clear" ? "清除中…" : "清除"}
                  </Button>
                )}
              </div>
            </form>
          )}
          {error && (
            <div role="alert" className="flex flex-wrap items-center gap-2">
              <p className="git-mirror-dialog__err text-xs">{error}</p>
              <Button type="button" size="sm" variant="outline" icon={RefreshCw} disabled={disabled || Boolean(busy)} onClick={() => setReload((value) => value + 1)}>刷新配置</Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
