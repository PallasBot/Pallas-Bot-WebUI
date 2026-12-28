import { queryKeys } from "@/api/queryKeys";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import "@/styles/git-mirror-dialog.css";
import { axiosErrorDetail } from "@/api/http";
import {
  fetchGitMirrorInfo,
  postGitMirrorApplyBot,
  postGitMirrorApplyCommunity,
  postGitMirrorApplyOfficial,
  postGitMirrorApplyPlugin,
  postGitMirrorProbe,
  putGitMirrorPreferred,
  putUpdateNetwork,
  postUpdateNetworkProbe,
} from "@/api/fullConsole";
import type { GitMirrorApplySummary, GitMirrorInfo, GitMirrorOption, GitMirrorProbeResult, GitMirrorScopes, GitMirrorTargetRow, UpdateNetworkSettings, UpdateNetworkProbeResult } from "@/api/pallasTypes";
import SettingsFormField from "@/components/config/SettingsFormField";
import GithubUpdateTokenSettings from "@/components/GithubUpdateTokenSettings";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import SearchInput from "@/components/SearchInput";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { pushConsoleToast } from "@/utils/consoleToast";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import {
  ArrowLeftRight,
  Globe,
  Network,
  Link,
  ShieldCheck,
  Package,
  Monitor,
  ChevronDown,
  GitBranch,
  RefreshCw,
  Save,
  Unplug,
  X,
} from "lucide-react";

const INHERIT = "__inherit__";

type Props = {
  open: boolean;
  onClose: () => void;
};

function shortRemote(url: string): string {
  const raw = (url || "").trim();
  if (!raw) return "—";
  if (raw.length <= 72) return raw;
  return `${raw.slice(0, 36)}…${raw.slice(-28)}`;
}

function scopeToSelect(value: string | undefined): string {
  return (value || "").trim() || INHERIT;
}

function selectToScope(value: string): string {
  return value === INHERIT ? "" : value;
}

function rowTitle(row: GitMirrorTargetRow): string {
  return row.label || row.id;
}

function canSwitch(row: GitMirrorTargetRow): boolean {
  if (row.kind === "official" || row.kind === "webui") return true;
  return Boolean(row.can_apply_remote ?? row.is_git_repo);
}

function mirrorOptionType(option: GitMirrorOption) {
  return option.type === "default" ? "官方源" : option.type === "proxy" ? "镜像" : "自定义";
}

function MirrorOption({ option }: { option: GitMirrorOption }) {
  const Icon = option.type === "default" ? Globe : Link;
  return (
    <span className="git-mirror-dialog__option">
      <Icon size={16} aria-hidden="true" />
      <span>{option.label}</span>
      <Badge variant="outline" size="compact">{mirrorOptionType(option)}</Badge>
    </span>
  );
}

function TargetIcon({ kind }: { kind: GitMirrorTargetRow["kind"] }) {
  const Icon = kind === "bot" ? GitBranch : kind === "webui" ? Monitor : kind === "official" ? ShieldCheck : Package;
  return <Icon size={17} className="git-mirror-dialog__target-icon" aria-hidden="true" />;
}

export default function GitMirrorDialog({ open, onClose }: Props) {
  const { confirm, confirmDialog } = useConsoleConfirm();
  const qc = useQueryClient();
  const [network, setNetwork] = useState<UpdateNetworkSettings>({ mode: "environment", proxy_url: "" });
  const [networkBusy, setNetworkBusy] = useState<"save" | "probe" | null>(null);
  const [networkProbe, setNetworkProbe] = useState<UpdateNetworkProbeResult | null>(null);
  const [tokenBusy, setTokenBusy] = useState(false);
  const [tokenDirty, setTokenDirty] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadErr, setLoadErr] = useState("");
  const [info, setInfo] = useState<GitMirrorInfo | null>(null);
  const [preferredId, setPreferredId] = useState("github");
  const [customPrefix, setCustomPrefix] = useState("");
  const [scopeBot, setScopeBot] = useState(INHERIT);
  const [scopeWebui, setScopeWebui] = useState(INHERIT);
  const [scopeCommunity, setScopeCommunity] = useState(INHERIT);
  const [saveBusy, setSaveBusy] = useState(false);
  const [applyAllBusy, setApplyAllBusy] = useState(false);
  const [probeBusy, setProbeBusy] = useState(false);
  const [probeResult, setProbeResult] = useState<GitMirrorProbeResult | null>(null);
  const [batchResult, setBatchResult] = useState<GitMirrorApplySummary | null>(null);
  const [targetSearch, setTargetSearch] = useState("");
  const [applyBusyKey, setApplyBusyKey] = useState<string | null>(null);
  const [confirmApplyBotOpen, setConfirmApplyBotOpen] = useState(false);
  const [switchTarget, setSwitchTarget] = useState<GitMirrorTargetRow | null>(null);
  const [switchMirrorId, setSwitchMirrorId] = useState("github");

  const selectedMirror = useMemo(
    () => info?.available_mirrors.find((row) => row.id === preferredId) ?? null,
    [info, preferredId],
  );
  const showCustomPrefix = preferredId === "custom" || selectedMirror?.type === "custom";

  const mirrorLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of info?.available_mirrors ?? []) map.set(row.id, row.label);
    map.set("unknown", "未知");
    map.set("ssh", "SSH");
    return map;
  }, [info]);

  const mirrorLabel = useCallback((id: string) => mirrorLabelMap.get(id) ?? id, [mirrorLabelMap]);

  const targetRows = useMemo(() => (info?.targets ?? []).filter((row) => row.kind !== "official"), [info]);
  const officialRows = useMemo(() => (info?.plugins ?? []).filter((row) => row.kind === "official"), [info]);
  const pluginRows = useMemo(() => (info?.plugins ?? []).filter((row) => row.kind !== "official"), [info]);

  const networkPayload: UpdateNetworkSettings = {
    mode: network.mode,
    proxy_url: network.mode === "custom" ? network.proxy_url.trim() : "",
  };
  const networkDirty = Boolean(info?.update_network &&
    (info.update_network.mode !== networkPayload.mode || info.update_network.proxy_url !== networkPayload.proxy_url));
  const networkInvalid = networkPayload.mode === "custom" && !networkPayload.proxy_url;
  const dialogBusy = tokenBusy || Boolean(networkBusy) || loading || saveBusy || applyAllBusy || probeBusy || Boolean(applyBusyKey);
  const probeVisible = probeResult?.mirror_id === preferredId && !isFormDirty();
  const matchesSearch = (row: GitMirrorTargetRow) => {
    const term = targetSearch.trim().toLowerCase();
    return !term || [row.id, row.label, row.path, row.remote_url, mirrorLabel(row.mirror)].some((value) => value?.toLowerCase().includes(term));
  };

  function syncFormFromInfo(data: GitMirrorInfo) {
    setInfo(data);
    setPreferredId(data.preferred_id || "github");
    setCustomPrefix(data.custom_proxy_prefix || "");
    const scopes = data.scopes || ({ bot: "", webui: "", community: "" } as GitMirrorScopes);
    setScopeBot(scopeToSelect(scopes.bot));
    setScopeWebui(scopeToSelect(scopes.webui));
    setScopeCommunity(scopeToSelect(scopes.community));
  }

  function currentScopesPayload(): GitMirrorScopes {
    return {
      bot: selectToScope(scopeBot),
      webui: selectToScope(scopeWebui),
      community: selectToScope(scopeCommunity),
    };
  }

  function effectiveMirrorId(scopeSelect: string): string {
    return scopeSelect === INHERIT ? preferredId : scopeSelect;
  }

  function isFormDirty(): boolean {
    if (!info) return false;
    const savedPreferred = info.preferred_id || "github";
    const savedCustom = info.custom_proxy_prefix || "";
    const saved = info.scopes || { bot: "", webui: "", community: "" };
    if (preferredId !== savedPreferred) return true;
    if (showCustomPrefix && customPrefix !== savedCustom) return true;
    const next = currentScopesPayload();
    return (
      next.bot !== (saved.bot || "")
      || next.webui !== (saved.webui || "")
      || next.community !== (saved.community || "")
    );
  }

  const loadInfo = useCallback(async (resetNetwork = false) => {
    setLoading(true);
    setLoadErr("");
    try {
      const data = await fetchGitMirrorInfo();
      syncFormFromInfo(data);
      if (resetNetwork) {
        setNetwork(data.update_network ?? { mode: "environment", proxy_url: "" });
        setNetworkProbe(null);
      }
    } catch (e) {
      setInfo(null);
      setLoadErr(axiosErrorDetail(e) || "加载 Git 镜像配置失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setProbeResult(null);
      setNetworkProbe(null);
      setBatchResult(null);
      setTargetSearch("");
      void loadInfo(true);
    }
    else {
      setConfirmApplyBotOpen(false);
      setApplyBusyKey(null);
      setSwitchTarget(null);
    }
  }, [open, loadInfo]);

  function networkProbeLabel(probe: UpdateNetworkProbeResult) {
    if (probe.ok) return "连通正常";
    if (probe.failure_kind === "rate_limited") return "请求限流";
    const status = probe.http_status ?? Number(probe.error?.match(/GitHub 返回 HTTP (\d{3})/)?.[1]);
    if (status === 429) return "请求限流";
    if (status === 403 || status === 401) return "访问被拒绝";
    if (probe.failure_kind === "http_error" || Number.isFinite(status)) return "HTTP 请求失败";
    if (probe.failure_kind === "network_error" || probe.error?.startsWith("GitHub 连接失败")) return "连接异常";
    return "检测失败";
  }

  function changeNetwork(next: UpdateNetworkSettings) {
    setNetwork(next);
    setNetworkProbe(null);
  }

  async function saveNetwork() {
    setNetworkBusy("save");
    try {
      const saved = await putUpdateNetwork(networkPayload);
      setInfo((current) => current ? { ...current, update_network: saved } : current);
      setNetwork(saved);
      pushConsoleToast("更新网络配置已保存", "ok");
      void qc.invalidateQueries({ queryKey: queryKeys.updateCheckAll });
      void qc.invalidateQueries({ queryKey: ["webui-release-versions"] });
    } catch (e) {
      pushConsoleToast(axiosErrorDetail(e) || "保存网络配置失败", "err");
    } finally {
      setNetworkBusy(null);
    }
  }

  async function testNetwork() {
    setNetworkBusy("probe");
    setNetworkProbe(null);
    try {
      setNetworkProbe(await postUpdateNetworkProbe(networkPayload));
    } catch (e) {
      setNetworkProbe({ ok: false, elapsed_ms: 0, error: axiosErrorDetail(e) || "连接检测失败" });
    } finally {
      setNetworkBusy(null);
    }
  }

  async function savePreferred(): Promise<boolean> {
    if (saveBusy) return false;
    setSaveBusy(true);
    try {
      syncFormFromInfo(
        await putGitMirrorPreferred({
          preferred_id: preferredId,
          custom_proxy_prefix: showCustomPrefix ? customPrefix : "",
          scopes: currentScopesPayload(),
        }),
      );
      pushConsoleToast("Git 镜像偏好已保存", "ok");
      return true;
    } catch (e) {
      pushConsoleToast(axiosErrorDetail(e) || "保存失败", "err");
      return false;
    } finally {
      setSaveBusy(false);
    }
  }

  async function ensureSavedIfDirty(): Promise<boolean> {
    if (!isFormDirty()) return true;
    return savePreferred();
  }

  async function runProbe() {
    if (probeBusy) return;
    if (!(await ensureSavedIfDirty())) return;
    setProbeBusy(true);
    try {
      const result = await postGitMirrorProbe({ mirror_id: preferredId });
      setProbeResult({ ...result, mirror_id: result.mirror_id || preferredId });
      if (result.ok) {
        pushConsoleToast(`连通正常：${mirrorLabel(result.mirror_id || preferredId)}`, "ok");
      } else {
        pushConsoleToast(
          `${mirrorLabel(result.mirror_id || preferredId)} 不可用${result.error ? `：${result.error}` : ""}`,
          "err",
        );
      }
    } catch (e) {
      const error = axiosErrorDetail(e) || "连通检测失败";
      setProbeResult({ ok: false, mirror_id: preferredId, error });
      pushConsoleToast(error, "err");
    } finally {
      setProbeBusy(false);
    }
  }

  async function applyBotRemote() {
    if (applyAllBusy) return;
    if (!(await ensureSavedIfDirty())) return;
    setApplyAllBusy(true);
    try {
      const result = await postGitMirrorApplyBot({
        preferred_id: effectiveMirrorId(scopeBot),
      });
      pushConsoleToast(
        result.success ? `Bot：${result.message}` : `Bot 失败：${result.message}`,
        result.success ? "ok" : "err",
      );
      await loadInfo();
    } catch (e) {
      pushConsoleToast(axiosErrorDetail(e) || "改写 Bot remote 失败", "err");
    } finally {
      setApplyAllBusy(false);
      setConfirmApplyBotOpen(false);
    }
  }

  async function applyCommunityBatch() {
    if (applyBusyKey) return;
    const ok = await confirm({
      title: "改写社区 remote",
      subtitle: `将按社区插件通道（${mirrorLabel(effectiveMirrorId(scopeCommunity))}）批量改写 Git remote`,
      confirmVariant: "default",
      confirmLabel: "确认改写",
    });
    if (!ok || !(await ensureSavedIfDirty())) return;
    setApplyBusyKey("community-batch");
    try {
      const summary = await postGitMirrorApplyCommunity({
        preferred_id: effectiveMirrorId(scopeCommunity),
      });
      setBatchResult(summary);
      const { total, success_count, fail_count } = summary.summary;
      const level = fail_count === 0 ? "ok" : success_count === 0 ? "err" : "warn";
      pushConsoleToast(`已改写社区 remote：${success_count}/${total} 成功`, level);
      await loadInfo();
    } catch (e) {
      pushConsoleToast(axiosErrorDetail(e) || "改写社区 remote 失败", "err");
    } finally {
      setApplyBusyKey(null);
    }
  }

  async function confirmSwitch() {
    const row = switchTarget;
    if (!row || applyBusyKey) return;
    if (!(await ensureSavedIfDirty())) return;
    const key = `${row.kind}:${row.id}`;
    setApplyBusyKey(key);
    try {
      if (row.kind === "bot") {
        const result = await postGitMirrorApplyBot({ preferred_id: switchMirrorId });
        pushConsoleToast(
          result.success ? `Bot：${result.message}` : `Bot 失败：${result.message}`,
          result.success ? "ok" : "err",
        );
      } else if (row.kind === "webui") {
        syncFormFromInfo(
          await putGitMirrorPreferred({
            preferred_id: preferredId,
            custom_proxy_prefix: showCustomPrefix ? customPrefix : "",
            scopes: { ...currentScopesPayload(), webui: switchMirrorId },
          }),
        );
        pushConsoleToast(`WebUI 下载源已设为 ${mirrorLabel(switchMirrorId)}`, "ok");
      } else if (row.kind === "official") {
        const result = await postGitMirrorApplyOfficial(row.id, { preferred_id: switchMirrorId });
        pushConsoleToast(
          result.success ? `${rowTitle(row)}：${result.message}` : `${rowTitle(row)} 失败：${result.message}`,
          result.success ? "ok" : "err",
        );
      } else {
        const result = await postGitMirrorApplyPlugin(row.id, { preferred_id: switchMirrorId });
        pushConsoleToast(
          result.success ? `${row.id}：${result.message}` : `${row.id} 失败：${result.message}`,
          result.success ? "ok" : "err",
        );
      }
      await loadInfo();
      setSwitchTarget(null);
    } catch (e) {
      pushConsoleToast(axiosErrorDetail(e) || "切换失败", "err");
    } finally {
      setApplyBusyKey(null);
    }
  }

  async function requestClose() {
    if (dialogBusy) return;
    if ((networkDirty || tokenDirty) && !(await confirm({
      title: "放弃修改？",
      subtitle: networkDirty && tokenDirty ? "出站代理和 GitHub 令牌尚未保存" : tokenDirty ? "GitHub 令牌尚未保存" : "出站代理配置尚未保存",
      confirmLabel: "放弃修改",
    }))) return;
    onClose();
  }

  function openSwitch(row: GitMirrorTargetRow) {
    setSwitchTarget(row);
    setSwitchMirrorId(info?.available_mirrors.some((option) => option.id === row.mirror) ? row.mirror : preferredId);
  }

  function renderTargetBlock({
    rows, title, empty, headerAction, footer, total,
  }: {
    rows: GitMirrorTargetRow[];
    title: string;
    empty: string;
    headerAction?: ReactNode;
    footer?: ReactNode;
    total?: number;
  }) {
    return (
      <section className="git-mirror-dialog__group" aria-label={title}>
        <div className="git-mirror-dialog__group-head">
          <h3>{title} <span>{total === undefined || total === rows.length ? rows.length : `${rows.length}/${total}`}</span></h3>
          {headerAction}
        </div>
        {!rows.length ? <p className="git-mirror-dialog__empty muted">{empty}</p> : (
          <ul className="git-mirror-dialog__rows">
            {rows.map((row) => (
              <li key={`${row.kind}:${row.id}`} className="git-mirror-dialog__row">
                <div className="git-mirror-dialog__row-name" title={row.path || undefined}>
                  <TargetIcon kind={row.kind} />
                  <strong>{rowTitle(row)}</strong>
                </div>
                <span className="git-mirror-dialog__remote muted" title={row.remote_url || row.note || row.path || undefined}>
                  {row.remote_url ? shortRemote(row.remote_url) : row.note || row.path || "—"}
                </span>
                <span className="git-mirror-dialog__row-source">
                  <Badge variant={row.mirror === "unknown" ? "muted" : "outline"} title="当前源">{mirrorLabel(row.mirror)}</Badge>
                </span>
                <span className="git-mirror-dialog__row-action">
                  {canSwitch(row) ? (
                    <Button type="button" variant="outline" size="sm" icon={ArrowLeftRight} aria-label={`切换镜像源 · ${rowTitle(row)}`} disabled={dialogBusy} onClick={() => openSwitch(row)}>
                      切换
                    </Button>
                  ) : <span className="muted" title="非 Git 仓库">—</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
        {footer}
      </section>
    );
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) requestClose();
        }}
      >
        <DialogContent
          aria-labelledby="git-mirror-dialog-title"
          className="plugin-config-dialog git-mirror-dialog flex max-h-[min(860px,calc(100dvh-32px))] w-[min(1000px,calc(100vw-32px))] max-w-[min(1000px,calc(100vw-32px))] gap-0 overflow-hidden bg-card p-0"
          onEscapeKeyDown={(e) => {
            if (dialogBusy) e.preventDefault();
          }}
          onPointerDownOutside={(e) => {
            if (dialogBusy) e.preventDefault();
          }}
        >
          <DialogHeader className="plugin-config-dialog__head border-b border-[color-mix(in_srgb,var(--border)_70%,transparent)] px-4 py-3 text-left sm:text-left">
            <DialogTitle id="git-mirror-dialog-title" className="text-left">
              <Network size={20} aria-hidden="true" /> 网络与镜像
            </DialogTitle>
            <DialogDescription className="muted">
              更新代理、GitHub 令牌与仓库镜像来源
            </DialogDescription>
          </DialogHeader>

          <div className="plugin-config-dialog__bd git-mirror-dialog__bd min-h-0 flex-1 overflow-auto px-4 py-3">
            {open && <GithubUpdateTokenSettings disabled={dialogBusy && !tokenBusy} onBusyChange={setTokenBusy} onDirtyChange={setTokenDirty} confirm={confirm} />}
            {loading ? (
              <div className="git-mirror-dialog__state muted" role="status">
                正在加载…
              </div>
            ) : loadErr ? (
              <div className="git-mirror-dialog__state" role="status">
                <p className="git-mirror-dialog__err">{loadErr}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  icon={RefreshCw}
                  iconMotion="spin"
                  iconBusy={loading}
                  onClick={() => void loadInfo(true)}
                >
                  重试
                </Button>
              </div>
            ) : info ? (
              <>
                <section className="git-mirror-dialog__block git-mirror-dialog__settings">
                  <div>
                    <h3 className="m-0 flex items-center gap-2 text-sm font-semibold"><Network size={15} aria-hidden="true" /> 出站代理</h3>
                    <p className="muted mt-1 text-xs">仅影响 Bot / WebUI 的版本检查和在线更新，不改变聊天、AI 或数据库连接</p>
                  </div>
                  {info.update_network ? (
                    <>
                      <div className="git-mirror-dialog__toolbar">
                        <div className="git-mirror-dialog__preferred">
                          <Select value={network.mode} disabled={dialogBusy} onValueChange={(mode: UpdateNetworkSettings["mode"]) => changeNetwork({ ...network, mode })}>
                            <SelectTrigger aria-label="出站代理模式" className="h-9 w-full">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="environment">跟随运行环境（默认）</SelectItem>
                              <SelectItem value="direct">直连（不使用代理）</SelectItem>
                              <SelectItem value="custom">自定义代理</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="git-mirror-dialog__actions">
                          <Button type="button" variant="outline" icon={Unplug} disabled={dialogBusy || networkInvalid} onClick={() => void testNetwork()}>
                            {networkBusy === "probe" ? "检测中…" : "测试连接"}
                          </Button>
                          <Button type="button" icon={Save} disabled={dialogBusy || networkInvalid || !networkDirty} onClick={() => void saveNetwork()}>
                            {networkBusy === "save" ? "保存中…" : "保存代理"}
                          </Button>
                        </div>
                      </div>
                      {network.mode === "custom" && (
                        <SettingsFormField label="代理地址" hint="填写 Bot 所在机器能访问的 HTTP(S) 或 SOCKS5(h) 代理地址及端口；暂不支持认证信息">
                          <Input aria-label="代理地址" className="h-9 w-full" value={network.proxy_url} placeholder="http://127.0.0.1:7890" autoComplete="off" disabled={dialogBusy} onChange={(e) => changeNetwork({ ...network, proxy_url: e.target.value })} />
                        </SettingsFormField>
                      )}
                      {networkProbe && <div className="git-mirror-dialog__probe" role="status">
                        <Badge variant={networkProbe.ok ? "success" : "warn"}>{networkProbeLabel(networkProbe)}</Badge>
                        <span>GitHub{networkProbe.elapsed_ms > 0 ? ` · ${networkProbe.elapsed_ms} ms` : ""}{networkProbe.error ? ` · ${networkProbe.error}` : ""}</span>
                        {networkProbe.auth_mode && <span>{networkProbe.auth_mode === "anonymous" ? "匿名请求" : networkProbe.ok ? "令牌验证通过" : "已携带令牌"}</span>}
                        {networkProbe.remaining != null && networkProbe.rate_limit != null && (
                          <span>API 剩余 {networkProbe.remaining} / {networkProbe.rate_limit}
                            {networkProbe.reset_at ? ` · ${new Date(networkProbe.reset_at * 1000).toLocaleTimeString()} 重置` : ""}
                          </span>
                        )}
                      </div>}
                    </>
                  ) : <p className="muted text-sm">当前 Bot 版本不支持出站代理设置，升级 Bot 后可用</p>}
                </section>
                <section className="git-mirror-dialog__block git-mirror-dialog__settings">
                  <div>
                    <h3 className="m-0 flex items-center gap-2 text-sm font-semibold"><GitBranch size={15} aria-hidden="true" /> 镜像源</h3>
                  </div>
                  <div className="git-mirror-dialog__toolbar">
                  <div className="git-mirror-dialog__preferred">
                    <Select value={preferredId} disabled={dialogBusy} onValueChange={(value) => { setPreferredId(value); setProbeResult(null); }}>
                      <SelectTrigger id="git-mirror-preferred" aria-label="全局首选" title="全局首选；保存偏好不会改写已有仓库" className="h-9 w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {info.available_mirrors.map((opt) => (
                          <SelectItem key={opt.id} value={opt.id}>
                            <MirrorOption option={opt} />
                          </SelectItem>
                        ))}
                        {!info.available_mirrors.some((row) => row.id === "custom") ? (
                          <SelectItem value="custom">自定义镜像前缀</SelectItem>
                        ) : null}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="git-mirror-dialog__actions">
                    <Button type="button" variant="outline" size="icon" icon={RefreshCw} iconMotion="spin" aria-label="刷新镜像源" title="刷新镜像源（保存修改后可刷新）" disabled={dialogBusy || isFormDirty() || networkDirty} onClick={() => void loadInfo(true)} />
                    <Button type="button" variant="outline" icon={Unplug} disabled={dialogBusy} onClick={() => void runProbe()}>
                      {probeBusy ? "检测中…" : "测试连通"}
                    </Button>
                    <Button type="button" icon={Save} disabled={dialogBusy || !isFormDirty()} onClick={() => void savePreferred()}>
                      {saveBusy ? "保存中…" : "保存镜像"}
                    </Button>
                  </div>
                  </div>
                  {probeVisible && probeResult && <div className="git-mirror-dialog__probe" role="status">
                    <Badge variant={probeResult.ok ? "success" : "warn"}>{probeResult.ok ? "连通正常" : "连接失败"}</Badge>
                    <span>{mirrorLabel(preferredId)}{probeResult.error ? ` · ${probeResult.error}` : ""}</span>
                  </div>}

                  {showCustomPrefix ? (
                    <SettingsFormField
                      label="自定义 https 前缀"
                      hint="用作 GitHub 等上游的 HTTPS 镜像前缀，例如 https://ghproxy.example"
                    >
                      <Input
                        id="git-mirror-custom-prefix"
                        className="h-9"
                        type="url"
                        value={customPrefix}
                        placeholder="https://ghproxy.example"
                        autoComplete="off"
                        disabled={dialogBusy}
                        onChange={(e) => { setCustomPrefix(e.target.value); setProbeResult(null); }}
                      />
                    </SettingsFormField>
                  ) : null}

                  <details className="git-mirror-dialog__scope-settings">
                    <summary>
                      <span>独立通道设置 <small>{[scopeBot, scopeWebui, scopeCommunity].every((scope) => scope === INHERIT) ? "全部跟随全局" : `${[scopeBot, scopeWebui, scopeCommunity].filter((scope) => scope !== INHERIT).length} 项独立配置`}</small></span>
                      <ChevronDown size={16} aria-hidden="true" />
                    </summary>
                    <div className="git-mirror-dialog__scopes">
                    <SettingsFormField
                      label="Bot 更新"
                      hint="Bot git 拉取与更新页；packages/ 内核插件随 Bot"
                    >
                      <Select value={scopeBot} onValueChange={setScopeBot} disabled={dialogBusy}>
                        <SelectTrigger id="git-mirror-scope-bot" className="h-9 w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={INHERIT}>跟随全局 · {mirrorLabel(preferredId)}</SelectItem>
                          {info.available_mirrors.map((opt) => (
                            <SelectItem key={`bot-${opt.id}`} value={opt.id}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </SettingsFormField>
                    <SettingsFormField
                      label="WebUI 下载"
                      hint="控制台 dist / Release 下载；无 git remote，仅走此通道"
                    >
                      <Select value={scopeWebui} onValueChange={setScopeWebui} disabled={dialogBusy}>
                        <SelectTrigger id="git-mirror-scope-webui" className="h-9 w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={INHERIT}>跟随全局 · {mirrorLabel(preferredId)}</SelectItem>
                          {info.available_mirrors.map((opt) => (
                            <SelectItem key={`webui-${opt.id}`} value={opt.id}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </SettingsFormField>
                    <SettingsFormField
                      label="社区插件"
                      hint="local/plugins/ 下从 Git 安装的插件默认跟随此通道"
                    >
                      <Select value={scopeCommunity} onValueChange={setScopeCommunity} disabled={dialogBusy}>
                        <SelectTrigger id="git-mirror-scope-community" className="h-9 w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={INHERIT}>跟随全局 · {mirrorLabel(preferredId)}</SelectItem>
                          {info.available_mirrors.map((opt) => (
                            <SelectItem key={`community-${opt.id}`} value={opt.id}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </SettingsFormField>
                    </div>
                  </details>
                </section>

                {batchResult && (
                  <details className="git-mirror-dialog__batch" open>
                    <summary><span>最近一次批量改写 · {batchResult.summary.success_count}/{batchResult.summary.total} 成功</span><ChevronDown size={16} aria-hidden="true" /></summary>
                    <ul>{batchResult.results.map((result, index) => (
                      <li key={result.id || result.name || index}>
                        <Badge variant={result.success ? "success" : "warn"}>{result.success ? "成功" : "失败"}</Badge>
                        <strong>{result.name || result.id || "仓库"}</strong>
                        <span>{result.message}</span>
                      </li>
                    ))}</ul>
                  </details>
                )}
                <SearchInput className="git-mirror-dialog__list-search" aria-label="搜索插件或镜像源"
                  placeholder="搜索仓库、插件或镜像源…" value={targetSearch} onValueChange={setTargetSearch} />
                <div className="git-mirror-dialog__list">
                  <div className="git-mirror-dialog__list-head" aria-hidden="true"><span>目标</span><span>Remote / 说明</span><span>当前源</span><span>操作</span></div>
                {renderTargetBlock({
                  rows: targetRows.filter(matchesSearch),
                  total: targetRows.length,
                  title: "Bot / WebUI",
                  empty: targetSearch.trim() ? "没有匹配的 Bot / WebUI" : "暂无 Bot / WebUI 项",
                  headerAction:
                    !confirmApplyBotOpen ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        icon={GitBranch}
                        iconMotion="settings"
                        disabled={dialogBusy}
                        onClick={() => setConfirmApplyBotOpen(true)}
                      >
                        改写 Bot remote
                      </Button>
                    ) : null,
                  footer:
                    confirmApplyBotOpen ? (
                      <div className="git-mirror-dialog__confirm">
                        <p className="git-mirror-dialog__confirm-msg">
                          将按 Bot 更新通道（{mirrorLabel(effectiveMirrorId(scopeBot))}）改写 Bot 的 Git origin，不影响 WebUI 下载或插件仓库；确认继续？
                        </p>
                        <div className="git-mirror-dialog__confirm-actions">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            icon={X}
                            iconMotion="close"
                            disabled={dialogBusy}
                            onClick={() => setConfirmApplyBotOpen(false)}
                          >
                            取消
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            iconMotion="scale"
                            disabled={dialogBusy}
                            onClick={() => void applyBotRemote()}
                          >
                            {applyAllBusy ? "改写中…" : "确认改写"}
                          </Button>
                        </div>
                      </div>
                    ) : null,
                })}

                {renderTargetBlock({
                  rows: officialRows.filter(matchesSearch),
                  total: officialRows.length,
                  title: "官方商店插件",
                  empty: targetSearch.trim() ? "没有匹配的官方插件" : "暂无官方扩展清单",
                })}
                {renderTargetBlock({
                  rows: pluginRows.filter(matchesSearch),
                  total: pluginRows.length,
                  title: "社区插件",
                  empty: targetSearch.trim() ? "没有匹配的社区插件" : "暂无社区插件",
                  headerAction: (
                    <Button type="button" variant="outline" size="sm" icon={GitBranch} disabled={dialogBusy || !pluginRows.some(canSwitch)} onClick={() => void applyCommunityBatch()}>
                      {applyBusyKey === "community-batch" ? "改写中…" : "改写全部社区 remote"}
                    </Button>
                  ),
                })}
                </div>
              </>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(switchTarget)}
        onOpenChange={(next) => {
          if (!next && !applyBusyKey) setSwitchTarget(null);
        }}
      >
        <DialogContent
          className="git-mirror-switch-dialog flex max-h-[min(480px,calc(100dvh-32px))] w-[min(420px,calc(100vw-32px))] max-w-[min(420px,calc(100vw-32px))] gap-0 overflow-hidden bg-card p-0"
          onEscapeKeyDown={(e) => {
            if (applyBusyKey) e.preventDefault();
          }}
          onPointerDownOutside={(e) => {
            if (applyBusyKey) e.preventDefault();
          }}
        >
          <DialogHeader className="border-b border-[color-mix(in_srgb,var(--border)_70%,transparent)] px-4 py-3 text-left">
            <DialogTitle id="git-mirror-switch-title">切换镜像源</DialogTitle>
            <DialogDescription className="muted">
              {switchTarget ? `${rowTitle(switchTarget)} · 选择镜像后确认` : "选择镜像后确认"}
            </DialogDescription>
          </DialogHeader>
          <div className="px-4 py-3">
            {switchTarget && info ? (
              <div className="git-mirror-dialog__section">
                <SettingsFormField
                  label="镜像源"
                  hint={switchTarget.kind === "webui" ? "仅修改 WebUI 下载通道" : "将改写该仓库的 Git origin"}
                >
                  <Select value={switchMirrorId} onValueChange={setSwitchMirrorId} disabled={dialogBusy}>
                    <SelectTrigger id="git-mirror-switch-select" className="h-9 w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {info.available_mirrors.map((opt) => (
                        <SelectItem key={`sw-${opt.id}`} value={opt.id}>
                          <MirrorOption option={opt} />
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </SettingsFormField>
                <div className="git-mirror-dialog__confirm-actions">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    icon={X}
                    iconMotion="close"
                    disabled={dialogBusy}
                    onClick={() => setSwitchTarget(null)}
                  >
                    取消
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    iconMotion="scale"
                    disabled={dialogBusy}
                    onClick={() => void confirmSwitch()}
                  >
                    {applyBusyKey ? "切换中…" : "确认切换"}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </>
  );
}
