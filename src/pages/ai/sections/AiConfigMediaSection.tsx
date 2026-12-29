import { queryKeys } from "@/api/queryKeys";
import { formatLocalDateTime } from "@/utils/localDateTime";
import { useCallback, useEffect, useMemo, useRef, useState, useId, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import "@/styles/console/ai-hub.css";
import {
  Link2,
  ArrowRight,
  Download,
  ChevronDown,
  LogOut,
  ListPlus,
  Mail,
  Package,
  Play,
  RotateCw,
  Save,
  Settings,
  ShieldCheck,
  Square,
  Trash2,
  Unplug,
} from "lucide-react";
import { axiosErrorDetail } from "@/api/http";
import { isAxiosError } from "axios";
import { alignMediaToken, fetchMediaReadiness, probeMediaReadiness } from "@/api/mediaReadinessApi";
import MediaRedisSettings from "@/pages/media/MediaRedisSettings";
import MediaDirectory from "@/pages/media/MediaDirectory";
import MediaReadinessPanel from "@/pages/media/MediaReadinessPanel";
import { installConflict, planBlockers, planSummary, redisSummary, planHasRedisBlocker, MEDIA_REDIS_HREF } from "@/pages/media/mediaInstallPlan";
import { isActiveInstall, useMediaInstallJob } from "@/pages/media/useMediaInstallJob";
import {
  fetchAiExtensionConfig, fetchAiInstallStatus, fetchAiNcmStatus, fetchAiRuntimeStatus,
  fetchMediaAssetsDownloadActive, fetchMediaAssetsDownloadJob, fetchMediaAssetsStatus, fetchSingBackends, fetchSingSpeakers,
  fetchTtsVoices, fetchTtsTranslator, postAiExtensionTest, postAiInstall, previewAiInstall, type AiInstallRequest,
  postAiNcmLogout, postAiNcmSendSms, postAiNcmVerifySms, postMediaAssetsDelete,
  postMediaAssetsDownload, postAiRuntimeStart, postAiRuntimeStop, putAiExtensionConfig, recheckAiInstallJob, recoverAiInstallConfig,
  putAiRuntimeCallback, putSingDefaults, putTtsDefaults, putTtsTranslator,
} from "@/api/console";
import { useRegisterAiConfigChrome } from "@/components/ai/AiConfigChromeContext";
import AiConfigField from "@/components/ai/AiConfigField";
import AiJobProgressBlock from "@/components/ai/AiJobProgressBlock";
import AiOptionSelect from "@/components/ai/AiOptionSelect";
import MediaServiceOverview from "@/pages/media/MediaServiceOverview";
import AiSectionHeader from "@/components/ai/AiSectionHeader";
import ConsoleHint from "@/components/ConsoleHint";
import { preserveShellMainScroll, scrollShellMainToElement } from "@/utils/preserveShellScroll";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import PluginConfigFormSection from "@/components/config/PluginConfigFormSection";
import { ConfigToggleRow } from "@/components/config/ConfigSwitchRows";
import { ChipSelectGroup } from "@/components/ui/chip-select-group";
import { ensureStringMapSpeakerGroup } from "@/components/config/StringMapField";
import PluginConfigWorkspace, {
  type PluginConfigWorkspaceHandle,
  type PluginConfigWorkspaceStatus,
} from "@/components/PluginConfigWorkspace";
import type { DraftNavigation } from "@/components/DraftProtection";
import StateBlock from "@/components/StateBlock";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AI_ENTRY_PLUGIN_CONFIG_CHECK } from "@/config/aiEntrySemantics";
import { AI_NCM_DEFAULTS } from "@/config/aiConstants";
import { clearActiveJob, getActiveJob, setActiveJob } from "@/utils/activeJobSession";
import {
  aiInstallSubtitle,
  resolveAiInstallPrimary,
  showAiInstallBootstrapSecondary,
} from "@/utils/aiInstallPrimary";
import { pushConsoleToast } from "@/utils/consoleToast";
import { PALLAS_BOT_DOC } from "@/utils/pallasExternalLinks";
import { buildSvcBackendSelectOptions } from "@/utils/svcBackendOptions";
import {
  MEDIA_PANEL_BY_ID,
  MEDIA_PANEL_ITEMS,
  normalizeMediaPanel,
  type MediaPanelId,
} from "@/config/mediaPanels";

function notifyOk(message: string) {
  pushConsoleToast(message, "ok");
}

function notifyErr(message: string) {
  pushConsoleToast(message || "操作失败", "err");
}

const INSTALL_STEP_LABELS: Record<string, string> = {
  preflight: "环境预检", clone: "获取运行时", update: "更新运行时", token: "补齐鉴权",
  bootstrap: "准备依赖", writeback: "连接配置", verify: "运行检查", capabilities: "准备能力",
  redis: "准备专用 Redis", models: "准备模型", extensions: "准备扩展", self_check: "能力自检",
};

type InstallCapability = "sing" | "tts" | "request" | "play";
const RECHECK_LABELS: Record<string, string> = {
  verified: "已核验安装结果", not_ready: "能力尚未就绪", target_changed: "目标版本已变化，需重新预检",
  legacy_unknown: "旧任务缺少完成证据，需重新预检", config_restore_required: "存在待回退配置", config_recovered: "本次配置已回退",
};
const INSTALL_CAPABILITY_LABELS: Record<InstallCapability, string> = { sing: "唱歌", tts: "牛牛说", request: "点歌", play: "播放" };
type CapabilityPreparation = {
  selected: InstallCapability[];
  required_assets: string[];
  missing_assets: string[];
  unknown_assets: string[];
  extension_state: string;
  restart_required: boolean;
  download_allowed: boolean;
};
function readCapabilityPreparation(result: unknown): CapabilityPreparation | null {
  if (!result || typeof result !== "object") return null;
  const item = (result as Record<string, unknown>).capability_preparation;
  if (!item || typeof item !== "object") return null;
  const record = item as CapabilityPreparation;
  return Array.isArray(record.selected) && Array.isArray(record.required_assets) && Array.isArray(record.missing_assets)
    && Array.isArray(record.unknown_assets) ? record : null;
}

/** 运行中的进度与历史安装结果共用入口，默认仅展示必要操作。 */
function InstallTaskStatus({
  installJob, failTail, recheckPending, recoverPending, readinessPending, onRecheck, onRecover, onReadiness,
}: {
  installJob: ReturnType<typeof useMediaInstallJob>;
  failTail: string;
  recheckPending: boolean;
  recoverPending: boolean;
  readinessPending: boolean;
  onRecheck: (id: string) => void;
  onRecover: () => void;
  onReadiness: () => void;
}) {
  const { job, unknown, connected, refresh } = installJob;
  const active = isActiveInstall(job);
  const interrupted = job?.recovery_state === "requires_recheck";
  const failed = job?.phase === "failed";
  const verified = job?.phase === "done" && job.recheck_code === "verified" && !job.recovery_blocked && !interrupted && !failTail;
  const disconnected = unknown || (active && !connected);
  const attention = Boolean(disconnected || interrupted || failed || failTail || job?.recovery_blocked);
  const [expanded, setExpanded] = useState(attention);
  useEffect(() => {
    setExpanded(attention);
  }, [attention, job?.phase]);
  const status = unknown ? "状态未知" : active ? "安装中"
    : job?.recheck_code === "config_recovered" ? "配置已回退"
    : interrupted ? "待复检" : failed ? "未完成"
    : failTail ? "待确认" : verified ? "已核验" : "待核验";
  const variant = unknown || disconnected || interrupted || failTail || job?.recovery_blocked ? "warn"
    : active ? "pending" : failed ? "danger" : verified ? "success" : "warn";
  const canRecheck = job?.allowed_actions?.includes("recheck") && !active;
  const canRecover = job?.allowed_actions?.includes("recover_config") && !active;
  const blocked = unknown || job?.recovery_blocked === "process_active";
  const showReadiness = !active && !verified && (!canRecheck || attention);
  const detailsId = useId();
  const logText = (job?.error || "").trim() || job?.log_lines?.join("\n");
  return (
    <section aria-label="安装任务" className="min-w-0 space-y-2 border-t border-pallas-border/50 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-sm font-medium">安装任务</span>
          <Badge variant={variant} size="compact" role="status">{status}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canRecheck && !verified ? <Button size="sm" variant="outline" disabled={blocked || recheckPending || recoverPending} onClick={() => onRecheck(job!.job_id)}>复检安装结果</Button> : null}
          {canRecover ? <Button size="sm" variant="outline" disabled={blocked || recoverPending || recheckPending} onClick={onRecover}>回退本次配置</Button> : null}
          {showReadiness ? <Button size="sm" variant="outline" disabled={readinessPending} onClick={onReadiness}>复检能力</Button> : null}
          <Button size="sm" variant="outline" aria-expanded={expanded} aria-controls={detailsId} onClick={() => setExpanded(!expanded)}>
            {expanded ? "收起详情" : "安装详情"}<ChevronDown className={expanded ? "rotate-180" : ""} aria-hidden />
          </Button>
        </div>
      </div>
      {active ? <AiJobProgressBlock label={INSTALL_STEP_LABELS[job?.step || ""] || "安装中"} percent={job?.progress_percent ?? null} lines={[]} /> : null}
      {job?.recovery_blocked === "config_pending" ? <p className="text-xs text-muted-foreground">本次配置待处理；复检或回退完成前不可再次安装或启停</p> : null}
      {job?.recovery_blocked === "process_active" ? <p className="text-xs text-muted-foreground">旧安装进程仍在运行；暂不可重新安装</p> : null}
      {disconnected ? <p className="text-xs text-muted-foreground" role="status">进度连接中断；保留上次状态，正在恢复</p> : null}
      {failTail ? <p className="text-xs text-muted-foreground">{failTail}</p> : null}
      {job?.recheck_code && job.recheck_code !== "verified" && RECHECK_LABELS[job.recheck_code] ? <p className="text-xs text-muted-foreground">{RECHECK_LABELS[job.recheck_code]}</p> : null}
      <div id={detailsId} hidden={!expanded} className="min-w-0 space-y-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">
        {job?.phase === "done" && !verified ? <p>安装步骤完成，待核验能力</p> : null}
        {interrupted ? <p>安装中断，待复检</p> : null}
        {failed && job?.progress_percent != null ? <p>上次进度：{job.progress_percent}%</p> : null}
        {redisSummary(job?.result?.redis) ? <p>{redisSummary(job?.result?.redis)}</p> : null}
        {verified ? <p>{RECHECK_LABELS.verified}</p> : null}
        {job?.requested_options?.prepare_capabilities?.length ? <p>所选能力：{job.requested_options.prepare_capabilities.map(value => INSTALL_CAPABILITY_LABELS[value] || value).join("、")}</p> : null}
        {job?.updated_at != null ? <p>最后更新：{formatLocalDateTime(new Date(job.updated_at * 1000))}</p> : null}
        {job?.steps?.length ? <ul className="space-y-1">{job.steps.map((step, index) => <li key={index}>{INSTALL_STEP_LABELS[step.step] || step.step}：{step.status === "complete" ? "已核验" : step.status === "failed" ? "未完成" : "待核验"}{step.failure_code ? ` · ${step.failure_code}` : ""}</li>)}</ul> : null}
        {logText ? <pre className="ai-install-progress__log whitespace-pre-wrap [overflow-wrap:anywhere]">{logText}</pre> : null}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={refresh}>重新读取进度</Button>
          {canRecheck && verified ? <Button size="sm" variant="outline" disabled={blocked || recheckPending || recoverPending} onClick={() => onRecheck(job!.job_id)}>复检安装结果</Button> : null}
          {!showReadiness ? <Button size="sm" variant="outline" disabled={readinessPending} onClick={onReadiness}>复检能力</Button> : null}
        </div>
      </div>
    </section>
  );
}

/** URL / 内部 panel；connection、runtime 为旧深链别名，归一到 service；draw-raw → draw。 */
type Panel = MediaPanelId | "connection" | "runtime";

const MEDIA_OVERVIEW_ITEMS = MEDIA_PANEL_ITEMS.map((item) => ({
  value: item.id,
  label: item.label,
  icon: item.icon,
  lead: item.lead,
}));

/** GPT-SoVITS v2 语种；合成语种 / 提示语种共用。 */
const TTS_LANG_OPTIONS = [
  { value: "zh", label: "中文", description: "zh" },
  { value: "ja", label: "日语", description: "ja" },
  { value: "en", label: "英语", description: "en" },
  { value: "yue", label: "粤语", description: "yue" },
  { value: "ko", label: "韩语", description: "ko" },
  { value: "auto", label: "自动识别", description: "auto" },
  { value: "auto_yue", label: "自动识别（含粤语）", description: "auto_yue" },
  { value: "all_zh", label: "强制中文切分", description: "all_zh" },
  { value: "all_ja", label: "强制日语切分", description: "all_ja" },
  { value: "all_yue", label: "强制粤语切分", description: "all_yue" },
  { value: "all_ko", label: "强制韩语切分", description: "all_ko" },
];

function PluginConfigElsewhereHint({
  pluginName,
  label,
  extras,
}: {
  pluginName: string;
  label: string;
  extras: string;
}) {
  return (
    <p className="text-sm text-muted-foreground">
      {extras}
      请到{" "}
      <Link to={`/plugins/${encodeURIComponent(pluginName)}`}>{`插件配置 · ${label}`}</Link>
      {" "}
      设置
    </p>
  );
}
/** 本页即媒体服务；bootstrap 固定媒体栈，开关仅 GPU / 是否自启。 */
const INSTALL_SWITCHES = [
  {
    label: "使用 GPU",
    hint: "为唱歌和语音合成安装支持 NVIDIA GPU 的 PyTorch，不影响 Ollama",
    key: "useGpu" as const,
  },
  {
    label: "安装后不启动",
    hint: "装完后不自动启动，需再点「启动」",
    key: "noStart" as const,
  },
] as const;

function shouldBlockMediaWorkspaceNavigation(
  workspacePanel: "sing" | "draw",
  { currentLocation, nextLocation }: DraftNavigation,
): boolean {
  if (currentLocation.pathname !== nextLocation.pathname) return true;
  const currentPanel = normalizeMediaPanel(
    new URLSearchParams(currentLocation.search).get("panel") || "",
  );
  const nextPanel = normalizeMediaPanel(
    new URLSearchParams(nextLocation.search).get("panel") || "",
  );
  return currentPanel === workspacePanel && nextPanel !== workspacePanel;
}

export default function AiConfigMediaSection() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const rawPanel = params.get("panel") || "";
  const panel = normalizeMediaPanel(rawPanel);
  const setPanel = (next: Panel | MediaPanelId) => {
    preserveShellMainScroll(() => {
      setParams((prev) => {
        const nextParams = new URLSearchParams(prev);
        nextParams.set("panel", next === "connection" || next === "runtime" ? "service" : next);
        return nextParams;
      }, { replace: true });
    });
  };
  const qc = useQueryClient();
  const { confirm, confirmDialog } = useConsoleConfirm();
  /** ctl 已成功但冷启动 / 健康探活未就绪时，徽章显示「启动中」并加快轮询 */
  const [awaitingRuntimeUp, setAwaitingRuntimeUp] = useState(false);

  const aiCfgQ = useQuery({ queryKey: ["ai-extension-config"], queryFn: fetchAiExtensionConfig });
  const runtimeQ = useQuery({
    queryKey: ["ai-runtime"],
    queryFn: fetchAiRuntimeStatus,
    // 未运行 / 启动中 / 运行中但不健康：短轮询，避免僵死进程长时间显示「健康异常」
    refetchInterval: (q) => {
      const running = Boolean(q.state.data?.running);
      const healthy = q.state.data?.health?.ok === true;
      if (awaitingRuntimeUp || (running && !healthy)) return 3_000;
      return running ? 15_000 : 6_000;
    },
  });
  const installQ = useQuery({ queryKey: queryKeys.aiInstall, queryFn: fetchAiInstallStatus });
  const readinessQ = useQuery({
    queryKey: ["media-readiness"],
    queryFn: fetchMediaReadiness,
    enabled: ["service", "sing", "tts", "ncm"].includes(panel),
    retry: false,
    refetchInterval: query => query.state.error ? 30_000 : 60_000,
  });

  useEffect(() => {
    if (panel !== "service" || !location.hash.startsWith("#media-") || runtimeQ.isLoading || aiCfgQ.isLoading || installQ.isLoading || readinessQ.isLoading) return;
    // The destination may have just expanded a collapsed form. Measure after its
    // layout effect commits, otherwise the old shorter scroll range clamps the jump.
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(location.hash.slice(1));
      if (target) {
        if (location.hash === "#media-redis") target.focus({ preventScroll: true });
        scrollShellMainToElement(target, { smooth: false });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [panel, location.hash, location.key, runtimeQ.isLoading, aiCfgQ.isLoading, installQ.isLoading, readinessQ.isLoading]);

  const canPrepareManaged = readinessQ.data?.mode === "local" && (installQ.data?.can_clone === true || installQ.data?.is_managed === true);

  useEffect(() => {
    if (!awaitingRuntimeUp) return;
    if (runtimeQ.data?.health?.ok === true) {
      setAwaitingRuntimeUp(false);
      return;
    }
    const t = window.setTimeout(() => setAwaitingRuntimeUp(false), 90_000);
    return () => window.clearTimeout(t);
  }, [awaitingRuntimeUp, runtimeQ.data?.health?.ok]);
  /** 权重 / 唱歌 / TTS / 网易云都代理到 AI Runtime；未健康时不要打 :9099，避免与「安装与启动」脱节。 */
  const runtimeProbeDone = !runtimeQ.isLoading;
  const runtimeReady = runtimeQ.data?.health?.ok === true;
  const runtimeUnhealthy =
    Boolean(runtimeQ.data?.running) && runtimeQ.data?.health?.ok !== true && !awaitingRuntimeUp;
  const mediaQ = useQuery({
    queryKey: ["media-assets"],
    queryFn: fetchMediaAssetsStatus,
    enabled: panel === "assets" && runtimeProbeDone && runtimeReady,
    retry: false,
  });
  const singQ = useQuery({
    queryKey: ["sing-models"],
    queryFn: async () => ({ speakers: await fetchSingSpeakers(), backends: await fetchSingBackends() }),
    enabled: panel === "sing" && runtimeProbeDone && runtimeReady,
    retry: false,
  });
  const ttsQ = useQuery({
    queryKey: ["tts-voices"],
    queryFn: fetchTtsVoices,
    enabled: panel === "tts" && runtimeProbeDone && runtimeReady,
    retry: false,
  });
  const ttsTranslatorQ = useQuery({
    queryKey: ["tts-translator"],
    queryFn: fetchTtsTranslator,
    enabled: panel === "tts" && runtimeProbeDone && runtimeReady,
    retry: false,
  });
  const statusQ = useQuery({
    queryKey: ["ai-ncm"],
    queryFn: fetchAiNcmStatus,
    enabled: panel === "ncm" && runtimeProbeDone && runtimeReady,
    retry: false,
  });

  const [baseUrl, setBaseUrl] = useState("");
  const [timeoutSec, setTimeoutSec] = useState("30");
  const [bearerToken, setBearerToken] = useState("");
  const installJob = useMediaInstallJob();
  const [planIssues, setPlanIssues] = useState<string[]>([]);
  const [previewPending, setPreviewPending] = useState(false);
  const previewPendingRef = useRef(false);
  const [installFailTail, setInstallFailTail] = useState("");
  const [installCapabilities, setInstallCapabilities] = useState<InstallCapability[]>([]);
  const preparedCapabilities = readCapabilityPreparation(installJob.job?.result);
  const [useGpu, setUseGpu] = useState(false);
  const [noStart, setNoStart] = useState(false);
  const [jobLines, setJobLines] = useState<string[]>([]);
  const [assetDlPercent, setAssetDlPercent] = useState(0);
  const [assetDlLabel, setAssetDlLabel] = useState("");
  const [assetDlActive, setAssetDlActive] = useState(false);
  const [assetDlFailed, setAssetDlFailed] = useState(false);
  const pollRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const [defaultSpeaker, setDefaultSpeaker] = useState("");
  const [preferredBackend, setPreferredBackend] = useState("");
  const [speakerBackends, setSpeakerBackends] = useState<Record<string, string>>({});
  const [songCacheDays, setSongCacheDays] = useState("");
  const [songCacheSize, setSongCacheSize] = useState("");
  const [ttsRef, setTtsRef] = useState("");
  const [ttsPrompt, setTtsPrompt] = useState("");
  const [ttsPromptLang, setTtsPromptLang] = useState("");
  const [ttsTextLang, setTtsTextLang] = useState("");
  const [ttsTranslateEnable, setTtsTranslateEnable] = useState(false);
  const [ttsTranslateProvider, setTtsTranslateProvider] = useState("baidu");
  const [ttsBaiduAppId, setTtsBaiduAppId] = useState("");
  const [ttsBaiduSecret, setTtsBaiduSecret] = useState("");
  const [ttsYoudaoAppKey, setTtsYoudaoAppKey] = useState("");
  const [ttsYoudaoSecret, setTtsYoudaoSecret] = useState("");
  const [ttsBaiduSecretConfigured, setTtsBaiduSecretConfigured] = useState(false);
  const [ttsYoudaoSecretConfigured, setTtsYoudaoSecretConfigured] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const [phone, setPhone] = useState("");
  const [ctcode, setCtcode] = useState(String(AI_NCM_DEFAULTS.countryCode));
  const [captcha, setCaptcha] = useState("");
  const [callbackHost, setCallbackHost] = useState("");
  const [callbackPort, setCallbackPort] = useState("");
  const [callbackAdvancedOpen, setCallbackAdvancedOpen] = useState(false);

  const installSwitchState = {
    useGpu: { checked: useGpu, set: setUseGpu },
    noStart: { checked: noStart, set: setNoStart },
  };

  useEffect(() => {
    if (aiCfgQ.data) {
      setBaseUrl(aiCfgQ.data.base_url || "");
      setTimeoutSec(String(aiCfgQ.data.timeout_sec ?? 30));
      setBearerToken(aiCfgQ.data.token || "");
    }
  }, [aiCfgQ.data]);
  useEffect(() => {
    const cb = runtimeQ.data?.callback;
    if (!cb) return;
    setCallbackHost(cb.host || cb.expected_host || "");
    setCallbackPort(
      cb.port != null
        ? String(cb.port)
        : cb.expected_port != null
          ? String(cb.expected_port)
          : "",
    );
  }, [runtimeQ.data?.callback]);
  useEffect(() => {
    const sp = singQ.data?.speakers;
    if (sp?.default_speaker) setDefaultSpeaker(sp.default_speaker);
    if (sp?.preferred_backend != null) setPreferredBackend(sp.preferred_backend || "");
    if (sp) {
      setSongCacheDays(sp.song_cache_days != null ? String(sp.song_cache_days) : "");
      setSongCacheSize(sp.song_cache_size != null ? String(sp.song_cache_size) : "");
    }
    const map: Record<string, string> = { ...(sp?.speaker_backends || {}) };
    for (const row of sp?.speakers || []) {
      if (row.preferred_backend) map[row.id] = row.preferred_backend;
    }
    setSpeakerBackends(map);
    const d = ttsQ.data?.defaults;
    if (d?.ref_audio_path) setTtsRef(d.ref_audio_path); if (d?.prompt_text) setTtsPrompt(d.prompt_text);
    if (d?.prompt_lang) setTtsPromptLang(d.prompt_lang); if (d?.text_lang) setTtsTextLang(d.text_lang);
  }, [singQ.data, ttsQ.data]);
  useEffect(() => {
    const t = ttsTranslatorQ.data;
    if (!t) return;
    setTtsTranslateEnable(Boolean(t.enable));
    setTtsTranslateProvider(String(t.provider || "baidu").trim() || "baidu");
    setTtsBaiduAppId(String(t.baidu_app_id || ""));
    setTtsYoudaoAppKey(String(t.youdao_app_key || ""));
    setTtsBaiduSecretConfigured(Boolean(t.baidu_secret_configured));
    setTtsYoudaoSecretConfigured(Boolean(t.youdao_secret_configured));
    setTtsBaiduSecret("");
    setTtsYoudaoSecret("");
  }, [ttsTranslatorQ.data]);
  useEffect(() => () => { if (pollRef.current != null) window.clearInterval(pollRef.current); }, []);

  // 旧深链 ?panel=connection|runtime → service；draw-raw → draw
  useEffect(() => {
    if (rawPanel === "connection" || rawPanel === "runtime" || rawPanel === "draw-raw") {
      setParams((prev) => {
        const nextParams = new URLSearchParams(prev);
        nextParams.set(
          "panel",
          rawPanel === "draw-raw" ? "draw" : "service",
        );
        return nextParams;
      }, { replace: true });
    }
  }, [rawPanel, setParams]);

  const invalidate = async () => Promise.all([
    qc.invalidateQueries({ queryKey: ["ai-extension-config"] }),
    qc.invalidateQueries({ queryKey: ["ai-runtime"] }),
    qc.invalidateQueries({ queryKey: queryKeys.aiInstall }),
    qc.invalidateQueries({ queryKey: ["media-redis-settings"] }),
    qc.invalidateQueries({ queryKey: ["media-assets"] }),
    qc.invalidateQueries({ queryKey: ["media-readiness"] }),
    qc.invalidateQueries({ queryKey: ["sing-models"] }),
    qc.invalidateQueries({ queryKey: ["tts-voices"] }),
    qc.invalidateQueries({ queryKey: ["ai-ncm"] }),
  ]);
  const saveMut = useMutation({
    mutationFn: () => putAiExtensionConfig({
      base_url: baseUrl.trim(),
      api_prefix: (aiCfgQ.data?.api_prefix || "/api").trim() || "/api",
      token: bearerToken.trim(),
      health_paths: aiCfgQ.data?.health_paths?.length ? aiCfgQ.data.health_paths : ["/health"],
      uvicorn_log_file: aiCfgQ.data?.uvicorn_log_file || "",
      celery_log_file: aiCfgQ.data?.celery_log_file || "",
      celery_media_log_file: aiCfgQ.data?.celery_media_log_file || "",
      celery_fast_log_file: aiCfgQ.data?.celery_fast_log_file || "",
      timeout_sec: Number(timeoutSec) || 30,
    }),
    onSuccess: async () => { notifyOk("AI 扩展连接已保存"); await invalidate(); }, onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const testMut = useMutation({
    mutationFn: postAiExtensionTest,
    onSuccess: (r) => {
      if (r.ok) {
        notifyOk(r.status_code != null ? `连接成功 (HTTP ${r.status_code})` : "连接成功");
      } else {
        notifyErr(r.error || "连接失败");
      }
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const applyRuntimeFromControl = (data: Record<string, unknown> | undefined) => {
    const runtime = data?.runtime;
    if (runtime && typeof runtime === "object") {
      qc.setQueryData(["ai-runtime"], runtime);
    }
  };
  const startMut = useMutation({
    mutationFn: () => postAiRuntimeStart(),
    onSuccess: async (data) => {
      applyRuntimeFromControl(data);
      const runtime =
        data?.runtime && typeof data.runtime === "object"
          ? (data.runtime as { running?: boolean; health?: { ok?: boolean } })
          : undefined;
      const healthy = runtime?.health?.ok === true;
      const healed = data?.healed === true;
      if (healthy) {
        setAwaitingRuntimeUp(false);
        notifyOk(healed ? "媒体服务已重启，可以使用" : "媒体服务已启动");
      } else {
        setAwaitingRuntimeUp(true);
        notifyOk(healed ? "已重启异常实例，正在等待服务就绪…" : "已请求启动，正在等待服务就绪…");
      }
      await invalidate();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const stopMut = useMutation({
    mutationFn: postAiRuntimeStop,
    onSuccess: async (data) => {
      setAwaitingRuntimeUp(false);
      applyRuntimeFromControl(data);
      notifyOk("媒体服务已停止");
      await invalidate();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const stopRuntime = async () => {
    if (!(await confirm({
      title: "停止媒体服务",
      subtitle: "停止后唱歌、语音和画画等媒体能力将暂时不可用，确定继续？",
      confirmLabel: "停止",
    }))) return;
    await stopMut.mutateAsync();
  };
  const restartMut = useMutation({
    mutationFn: async () => {
      await postAiRuntimeStop();
      return postAiRuntimeStart();
    },
    onSuccess: async (data) => {
      applyRuntimeFromControl(data);
      const healthy =
        data?.runtime &&
        typeof data.runtime === "object" &&
        (data.runtime as { health?: { ok?: boolean } }).health?.ok === true;
      if (healthy) {
        setAwaitingRuntimeUp(false);
        notifyOk("媒体服务已重启");
      } else {
        setAwaitingRuntimeUp(true);
        notifyOk("已请求重启，正在等待服务就绪…");
      }
      await invalidate();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const callbackMut = useMutation({
    mutationFn: (body: { host?: string; port?: number; align?: boolean }) =>
      putAiRuntimeCallback({ ...body, restart_media: true }),
    onSuccess: async (r) => {
      if (r.ok === false) {
        notifyErr(r.error || "回调配置失败");
        return;
      }
      if (r.runtime) qc.setQueryData(["ai-runtime"], r.runtime);
      setAwaitingRuntimeUp(true);
      notifyOk(r.callback?.aligned ? "已同步回调地址并重启媒体服务" : "已保存回调配置并重启媒体服务");
      await invalidate();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const tokenAlignMut = useMutation({
    mutationFn: alignMediaToken,
    onSuccess: async result => {
      notifyOk(result.restart_required ? "已补齐共享密钥；重启媒体服务后生效" : result.changed ? "已补齐共享密钥" : "共享密钥已一致");
      await invalidate();
    },
    onError: e => notifyErr(axiosErrorDetail(e)),
  });
  const [probeUnsupported, setProbeUnsupported] = useState(false);
  const readinessProbeMut = useMutation({
    mutationFn: () => probeMediaReadiness(panel === "sing" ? ["sing"] : panel === "tts" ? ["tts"] : panel === "ncm" ? ["request", "play"] : ["sing", "tts", "request", "play"]),
    onSuccess: (data) => { qc.setQueryData(["media-readiness"], data); void readinessQ.refetch(); },
    onError: (error) => {
      const unsupported = isAxiosError(error) && error.response?.status === 404;
      if (unsupported) setProbeUnsupported(true);
      notifyErr(unsupported ? "旧版 Bot 不支持主动能力探测；仅重新读取已有状态" : "能力探测未完成；请检查连接后重试");
      void readinessQ.refetch();
    },
  });
  const recheckReadiness = () => { if (probeUnsupported) void readinessQ.refetch(); else readinessProbeMut.mutate(); };
  const jobRecheckMut = useMutation({
    mutationFn: (id: string) => recheckAiInstallJob(id),
    onSuccess: () => { installJob.refresh(); void invalidate(); },
    onError: () => { notifyErr("安装状态复检未完成；请重新读取任务状态"); installJob.refresh(); },
  });
  const recoverConfigMut = useMutation({
    mutationFn: (id: string) => recoverAiInstallConfig(id),
    onSuccess: () => { installJob.refresh(); void invalidate(); },
    onError: () => { notifyErr("配置回退未完成；请重新读取任务状态"); installJob.refresh(); },
  });
  async function recoverInstallConfig() {
    const job = installJob.job;
    if (!job?.allowed_actions?.includes("recover_config") || isActiveInstall(job) || installJob.unknown || job.recovery_blocked === "process_active") return;
    if (await confirm({ title: "回退本次配置？", subtitle: "仅恢复本次安装修改的配置；不会重启媒体服务或 Bot", warnings: ["如果配置已被人工更改，回退会停止"], confirmLabel: "确认回退" })) {
      recoverConfigMut.mutate(job.job_id);
    }
  }
  const installMut = useMutation({
    mutationFn: (request: AiInstallRequest) => postAiInstall(request),
    onMutate: () => setInstallFailTail(""),
    onSuccess: (job) => {
      if (mountedRef.current && job.job_id) installJob.watch(job.job_id);
    },
    onError: (e) => {
      if (!mountedRef.current) return;
      const conflict = installConflict(e);
      if (conflict?.code === "plan_stale" || conflict?.code === "preflight_blocked") {
        setPlanIssues([conflict.code === "plan_stale" ? "安装环境或配置已变化；重新预检并确认" : "执行前预检未通过；重新检查阻断项", ...(Array.isArray(conflict.blocked_reasons) ? conflict.blocked_reasons : [])]);
        return;
      }
      if (conflict?.code === "install_conflict" && conflict.job_id) {
        installJob.watch(conflict.job_id);
        return;
      }
      setInstallFailTail("未能确认安装请求结果；恢复连接后核对任务，避免重复提交");
      installJob.refresh();
    },
  });
  useEffect(() => {
    if (installJob.job?.phase === "done" || installJob.job?.phase === "failed") void invalidate();
    // Refresh readiness once when the persisted result changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [installJob.job?.job_id, installJob.job?.phase]);
  const pollJob = (jobId: string) => {
    if (pollRef.current != null) window.clearInterval(pollRef.current);
    setActiveJob("media-assets-download", jobId);
    setAssetDlActive(true);
    setAssetDlFailed(false);
    const tick = () => {
      void fetchMediaAssetsDownloadJob(jobId)
        .then((job) => {
          if (job.lines?.length) setJobLines(job.lines);
          if (job.message) setAssetDlLabel(job.message);
          if (job.progress_percent != null) {
            setAssetDlPercent(Math.max(0, Math.min(100, Number(job.progress_percent) || 0)));
          }
          const state = String(job.state || "");
          if (state === "done" || state === "failed" || state === "error") {
            if (pollRef.current != null) window.clearInterval(pollRef.current);
            pollRef.current = null;
            setAssetDlActive(false);
            clearActiveJob("media-assets-download", jobId);
            if (state === "done") {
              setAssetDlPercent(100);
              setAssetDlLabel(job.message || "媒体权重下载完成");
              notifyOk(job.message || "媒体权重下载完成");
            } else {
              setAssetDlFailed(true);
              notifyErr(job.error || job.message || "媒体权重下载失败");
            }
            void qc.invalidateQueries({ queryKey: ["media-assets"] });
          }
        })
        .catch((e) => {
          if (pollRef.current != null) window.clearInterval(pollRef.current);
          pollRef.current = null;
          setAssetDlActive(false);
          setAssetDlFailed(true);
          clearActiveJob("media-assets-download", jobId);
          notifyErr(axiosErrorDetail(e));
        });
    };
    tick();
    pollRef.current = window.setInterval(tick, 1000);
  };
  const downloadMut = useMutation({
    mutationFn: (assets?: string[]) => {
      setAssetDlPercent(0);
      setAssetDlLabel("已排队…");
      setJobLines([]);
      setAssetDlFailed(false);
      setAssetDlActive(true);
      return postMediaAssetsDownload(assets);
    },
    onSuccess: (job) => {
      if (job.progress_percent != null) {
        setAssetDlPercent(Math.max(0, Math.min(100, Number(job.progress_percent) || 0)));
      }
      if (job.message) setAssetDlLabel(job.message);
      if (job.lines?.length) setJobLines(job.lines);
      const state = String(job.state || "");
      if (state === "done") {
        setAssetDlActive(false);
        setAssetDlPercent(100);
        notifyOk(job.message || "媒体权重已就绪");
        void qc.invalidateQueries({ queryKey: ["media-assets"] });
        return;
      }
      if (job.job_id) pollJob(job.job_id);
      else {
        setAssetDlActive(false);
        notifyErr("未能获取下载任务编号，无法查看进度");
      }
    },
    onError: (e) => {
      setAssetDlActive(false);
      setAssetDlFailed(true);
      notifyErr(axiosErrorDetail(e));
    },
  });

  useEffect(() => {
    let cancelled = false;
    const resumeDownload = async () => {
      try {
        const active = await fetchMediaAssetsDownloadActive();
        if (cancelled) return;
        if (active?.job_id && String(active.state || "") === "running") {
          if (active.message) setAssetDlLabel(active.message);
          if (active.progress_percent != null) {
            setAssetDlPercent(Math.max(0, Math.min(100, Number(active.progress_percent) || 0)));
          }
          if (active.lines?.length) setJobLines(active.lines);
          pollJob(active.job_id);
          return;
        }
      } catch {
        /* ignore */
      }
      if (cancelled) return;
      const saved = getActiveJob("media-assets-download");
      if (saved?.jobId) pollJob(saved.jobId);
    };
    void resumeDownload();

    return () => {
      cancelled = true;
      if (pollRef.current != null) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
    // 仅挂载时恢复；pollJob / invalidate 随渲染更新
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const deleteMut = useMutation({
    mutationFn: (assets: string[]) => postMediaAssetsDelete(assets),
    onSuccess: async () => { notifyOk("已删除选中资产"); await qc.invalidateQueries({ queryKey: ["media-assets"] }); },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const deleteAssets = async (assets: string[]) => {
    const label = assets.length === 1 ? `资产「${assets[0]}」` : `${assets.length} 个媒体资产`;
    if (!(await confirm({
      title: "删除媒体资产",
      subtitle: `将永久删除${label}，确定继续？`,
      confirmLabel: "删除",
    }))) return;
    await deleteMut.mutateAsync(assets);
  };
  const singMut = useMutation({
    mutationFn: (body: {
      default_speaker: string;
      preferred_backend: string;
      speaker_backends: Record<string, string>;
      song_cache_days: number;
      song_cache_size: number;
    }) => putSingDefaults(body),
    onSuccess: async () => {
      notifyOk("默认唱歌设置已保存");
      await qc.invalidateQueries({ queryKey: ["sing-models"] });
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const saveSingDefaults = async () => {
    const songCacheDaysNum = Number(songCacheDays);
    if (
      !songCacheDays.trim()
      || !Number.isInteger(songCacheDaysNum)
      || songCacheDaysNum < 1
      || songCacheDaysNum > 3650
    ) {
      notifyErr("请填写 1 到 3650 的歌曲缓存保留天数");
      return false;
    }
    const songCacheSizeNum = Number(songCacheSize);
    if (
      !songCacheSize.trim()
      || !Number.isInteger(songCacheSizeNum)
      || songCacheSizeNum < 0
      || songCacheSizeNum > 10000
    ) {
      notifyErr("请填写 0 到 10000 的缓存保护数量");
      return false;
    }
    await singMut.mutateAsync({
      default_speaker: defaultSpeaker,
      preferred_backend: preferredBackend,
      speaker_backends: speakerBackends,
      song_cache_days: songCacheDaysNum,
      song_cache_size: songCacheSizeNum,
    });
    return true;
  };
  const ttsMut = useMutation({
    mutationFn: () => putTtsDefaults({ ref_audio_path: ttsRef, prompt_text: ttsPrompt, prompt_lang: ttsPromptLang, text_lang: ttsTextLang }),
    onSuccess: () => notifyOk("默认语音设置已保存"), onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const ttsTranslatorMut = useMutation({
    mutationFn: () => putTtsTranslator({
      enable: ttsTranslateEnable,
      provider: ttsTranslateProvider,
      baidu_app_id: ttsBaiduAppId,
      baidu_secret_key: ttsBaiduSecret.trim() || undefined,
      youdao_app_key: ttsYoudaoAppKey,
      youdao_app_secret: ttsYoudaoSecret.trim() || undefined,
    }),
    onSuccess: async () => {
      notifyOk("语音翻译设置已保存");
      await qc.invalidateQueries({ queryKey: ["tts-translator"] });
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const singSaveRef = useRef(saveSingDefaults);
  const ttsSaveRef = useRef(ttsMut.mutateAsync);
  singSaveRef.current = saveSingDefaults;
  ttsSaveRef.current = ttsMut.mutateAsync;
  const payload = (statusQ.data?.data || {}) as Record<string, unknown>;
  const loggedIn = Boolean(payload.success) && Boolean(payload.session);
  const ncmSessionHint = useMemo(() => {
    const session = payload.session;
    if (!loggedIn || session == null || typeof session === "string") return "";
    if (typeof session === "object") {
      const row = session as Record<string, unknown>;
      const id = row.userId ?? row.user_id ?? row.uid ?? row.id;
      if ((typeof id === "number" || typeof id === "string") && String(id).trim()) return `用户 ID ${String(id)}`;
    }
    return "";
  }, [loggedIn, payload.session]);
  const sendMut = useMutation({
    mutationFn: () => postAiNcmSendSms({ phone: phone.trim(), ctcode: Number(ctcode) || AI_NCM_DEFAULTS.countryCode }),
    onSuccess: async (r) => { if (r.ok) notifyOk("验证码已发送"); else notifyErr(r.error || "发送失败"); await statusQ.refetch(); },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const verifyMut = useMutation({
    mutationFn: () => postAiNcmVerifySms({ phone: phone.trim(), captcha: captcha.trim(), ctcode: Number(ctcode) || AI_NCM_DEFAULTS.countryCode }),
    onSuccess: async (r) => { if (r.ok) notifyOk("登录成功"); else notifyErr(r.error || "验证失败"); await statusQ.refetch(); },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const logoutMut = useMutation({
    mutationFn: postAiNcmLogout,
    onSuccess: async (r) => { if (r.ok) notifyOk("已登出"); else notifyErr(r.error || "登出失败"); await statusQ.refetch(); },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const installBusy = installMut.isPending || isActiveInstall(installJob.job);
  const installStatusUnknown = installJob.lookingUp || installJob.unknown || recoverConfigMut.isPending || Boolean(installJob.job?.recovery_blocked) || installJob.job?.allowed_actions?.includes("recover_config");
  const [directoryPending, setDirectoryPending] = useState(false);
  const busy = directoryPending || previewPending || recoverConfigMut.isPending || jobRecheckMut.isPending || tokenAlignMut.isPending || installBusy || saveMut.isPending || testMut.isPending || startMut.isPending || stopMut.isPending || restartMut.isPending || installMut.isPending ||
    callbackMut.isPending ||
    downloadMut.isPending || assetDlActive || deleteMut.isPending || singMut.isPending || ttsMut.isPending ||
    ttsTranslatorMut.isPending ||
    sendMut.isPending || verifyMut.isPending || logoutMut.isPending;
  const assetKeys = Object.keys(mediaQ.data?.assets || {});
  const speakerOptions = useMemo(
    () =>
      (singQ.data?.speakers.speakers || [])
        .map((s) => {
          const id = String(s.id || "").trim();
          if (!id) return null;
          return {
            value: id,
            label: id,
            description: s.ready === false ? "未就绪" : s.path || undefined,
          };
        })
        .filter((row): row is { value: string; label: string; description: string | undefined } => Boolean(row)),
    [singQ.data],
  );
  const backendOptions = useMemo(
    () => buildSvcBackendSelectOptions(singQ.data?.backends.backends || []),
    [singQ.data],
  );
  const voicePathOptions = useMemo(
    () =>
      (ttsQ.data?.voices || [])
        .map((v) => {
          const path = String(v.path || "").trim();
          if (!path) return null;
          const name = String(v.name || v.id || "").trim();
          return {
            value: path,
            label: name && name !== path ? name : path.split(/[/\\]/).pop() || path,
            description: path,
          };
        })
        .filter((row): row is { value: string; label: string; description: string } => Boolean(row)),
    [ttsQ.data],
  );
  const contentPanel: MediaPanelId = panel;
  const drawWorkspaceRef = useRef<PluginConfigWorkspaceHandle>(null);
  const singWorkspaceRef = useRef<PluginConfigWorkspaceHandle>(null);
  const singMappingSectionRef = useRef<HTMLDivElement>(null);
  const emptyPluginStatus: PluginConfigWorkspaceStatus = {
    dirty: false,
    saveDirty: false,
    saving: false,
    checking: false,
    loading: true,
    hasData: false,
    supportsConfigCheck: false,
  };
  const [drawStatus, setDrawStatus] = useState(emptyPluginStatus);
  const [singPluginStatus, setSingPluginStatus] = useState(emptyPluginStatus);

  const onPluginStatusChange = useCallback(
    (
      setter: typeof setDrawStatus,
    ) => (next: PluginConfigWorkspaceStatus) => {
      setter((prev) => {
        if (
          prev.dirty === next.dirty &&
          prev.saveDirty === next.saveDirty &&
          prev.saving === next.saving &&
          prev.checking === next.checking &&
          prev.loading === next.loading &&
          prev.hasData === next.hasData &&
          prev.supportsConfigCheck === next.supportsConfigCheck
        ) {
          return prev;
        }
        return next;
      });
    },
    [],
  );

  const addSingAudioMapping = useCallback((speakerId: string) => {
    const id = speakerId.trim();
    if (!id) return;
    const workspace = singWorkspaceRef.current;
    if (!workspace?.hasData) {
      notifyErr("音频映射尚未加载，请稍后再试");
      return;
    }
    const result = ensureStringMapSpeakerGroup(workspace.getFieldValue("sing_speakers"), id);
    if (!result) {
      notifyErr("当前音频映射无法解析，请先在下方手工整理后再试");
      return;
    }
    if (result.created) {
      workspace.setFieldValue("sing_speakers", result.next);
      notifyOk(`已添加「${id}」的音频映射（默认前缀为音色 id），可改别名后保存`);
    } else {
      notifyOk(`「${id}」已在音频映射中`);
    }
    scrollShellMainToElement(singMappingSectionRef.current, { smooth: true });
  }, []);
  const onDrawStatusChange = useMemo(() => onPluginStatusChange(setDrawStatus), [onPluginStatusChange]);
  const onSingPluginStatusChange = useMemo(
    () => onPluginStatusChange(setSingPluginStatus),
    [onPluginStatusChange],
  );

  const chromeTrailing = useMemo(() => {
    if (contentPanel === "sing") {
      return (
        <Button
          type="button"
          size="sm"
          className="shrink-0"
          icon={Save}
          disabled={
            busy
            || singQ.isLoading
            || singMut.isPending
            || singPluginStatus.saving
            || singPluginStatus.loading
          }
          onClick={() => {
            void (async () => {
              const defaultsSaved = await singSaveRef.current();
              if (defaultsSaved && singPluginStatus.hasData) await singWorkspaceRef.current?.save();
            })();
          }}
        >
          {singMut.isPending || singPluginStatus.saving ? "保存中…" : "保存唱歌设置"}
        </Button>
      );
    }
    if (contentPanel === "tts") {
      return (
        <Button
          type="button"
          size="sm"
          className="shrink-0"
          icon={Save}
          disabled={busy || ttsQ.isLoading || ttsMut.isPending}
          onClick={() => { void ttsSaveRef.current(); }}
        >
          {ttsMut.isPending ? "保存中…" : "保存语音设置"}
        </Button>
      );
    }
    if (contentPanel !== "draw") return null;
    return (
      <>
        {drawStatus.supportsConfigCheck ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="shrink-0"
            icon={ShieldCheck}
            disabled={
              !drawStatus.hasData
              || drawStatus.loading
              || drawStatus.saving
              || drawStatus.checking
            }
            onClick={() => void drawWorkspaceRef.current?.runConfigCheck()}
          >
            {drawStatus.checking ? "检测中…" : AI_ENTRY_PLUGIN_CONFIG_CHECK.label}
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          className="shrink-0"
          icon={Save}
          disabled={
            !drawStatus.hasData
            || drawStatus.loading
            || drawStatus.saving
            || drawStatus.checking
            || !drawStatus.saveDirty
          }
          onClick={() => void drawWorkspaceRef.current?.save()}
        >
          {drawStatus.saving ? "保存中…" : "保存画画配置"}
        </Button>
      </>
    );
  }, [
    contentPanel,
    drawStatus,
    singPluginStatus,
    busy,
    singQ.isLoading,
    ttsQ.isLoading,
    singMut.isPending,
    ttsMut.isPending,
  ]);

  useRegisterAiConfigChrome({ trailing: chromeTrailing, onRefresh: invalidate });

  const panelMeta = MEDIA_PANEL_BY_ID.get(contentPanel) ?? MEDIA_PANEL_ITEMS[0];

  const serviceLoading = aiCfgQ.isLoading || runtimeQ.isLoading || installQ.isLoading;
  const serviceError = aiCfgQ.error || runtimeQ.error || installQ.error;
  const canManageRuntime = runtimeQ.data?.can_manage === true;
  const canClone = installQ.data?.can_clone === true;
  const canBootstrap = installQ.data?.can_bootstrap === true;
  const canUpdate = installQ.data?.can_update === true;
  const hasUpdate = installQ.data?.has_update;
  const installPrimary = resolveAiInstallPrimary({ canClone, canBootstrap, canUpdate, hasUpdate });
  const showBootstrapSecondary = showAiInstallBootstrapSecondary({ canBootstrap, canUpdate });
  const inDocker = installQ.data?.in_docker === true;
  const runtimeLayout = runtimeQ.data?.layout || installQ.data?.layout || "";
  const localInstallUi = canManageRuntime || canClone || canBootstrap;
  const installSubtitle = aiInstallSubtitle({ localInstallUi, canClone, canUpdate, hasUpdate });
  const dockerOrRemoteHint =
    (installQ.data?.docker_hint || "").trim()
    || (inDocker || runtimeLayout === "docker" || runtimeLayout === "remote"
      ? "当前部署不支持在这里安装或启停；请在宿主机通过 Docker Compose 或源码管理服务，本页仍可配置和测试连接"
      : "");
  const aiRootPath = String(runtimeQ.data?.ai_root || installQ.data?.ai_root || "").trim();
  const singModelsRel = "resource/sing/models/<音色名>/";
  const singModelsAbs = aiRootPath
    ? `${aiRootPath.replace(/[/\\]+$/, "")}/resource/sing/models/<音色名>/`
    : "";

  const panelHelp = useMemo((): ReactNode => {
    if (contentPanel === "assets") {
      return (
        <>
          <span>下方清单是官方打包权重（可一键下载）</span>
          <span>
            自备唱歌音色请放到媒体服务安装目录下的
            {" "}
            <code className="font-mono">{singModelsRel}</code>
            （目录名即音色 id，勿用
            {" "}
            <code className="font-mono">pretrain</code>
            ），放入
            {" "}
            <code className="font-mono">.pt</code>
            /
            <code className="font-mono">.pth</code>
            后到「唱歌」页刷新
          </span>
          {singModelsAbs ? (
            <span className="break-all font-mono text-[11px]">{singModelsAbs}</span>
          ) : null}
        </>
      );
    }
    if (contentPanel === "sing") {
      return (
        <>
          <span>
            需安装官方扩展「牛牛唱歌」（
            <Link to="/plugin-store">插件商店</Link>
            中的 pallas-plugin-ai-media）
          </span>
          <span>
            自备音色：在媒体服务安装目录下新建
            {" "}
            <code className="font-mono">{singModelsRel}</code>
            ，目录名即音色 id（勿占用
            {" "}
            <code className="font-mono">pretrain</code>
            ）；放入
            {" "}
            <code className="font-mono">.pt</code>
            /
            <code className="font-mono">.pth</code>
            后刷新本页，再在「音频映射」指到该 id
          </span>
          {singModelsAbs ? (
            <span>
              当前完整路径：
              <br />
              <code className="break-all font-mono text-[11px]">{singModelsAbs}</code>
            </span>
          ) : (
            <span>尚未探测到媒体服务目录时请按相对路径放置；就绪后会显示绝对路径</span>
          )}
        </>
      );
    }
    if (contentPanel === "tts") {
      return (
        <span>
          需安装官方扩展「牛牛说」（
          <Link to="/plugin-store">插件商店</Link>
          ）；访问密钥在「媒体服务」的连接里配置
        </span>
      );
    }
    if (contentPanel === "draw") {
      return (
        <span>
          与插件页共享画画配置；未安装时请先到
          {" "}
          <Link to="/plugin-store">插件商店</Link>
          {" "}
          安装
        </span>
      );
    }
    return null;
  }, [contentPanel, singModelsAbs, singModelsRel]);

  async function confirmMediaInstall(action: "clone" | "bootstrap" | "clone_and_bootstrap" | "update" | "prepare") {
    if (previewPendingRef.current || installStatusUnknown) return;
    previewPendingRef.current = true;
    setPreviewPending(true);
    setPlanIssues([]);
    try {
      const preparesToken = canPrepareManaged && ["prepare", "bootstrap", "clone_and_bootstrap"].includes(action);
      const featureCapability: InstallCapability | undefined = panel === "sing" ? "sing" : panel === "tts" ? "tts" : panel === "ncm" ? "request" : undefined;
      const capabilities = preparesToken && readinessQ.data?.capability_preparation_supported && (action === "prepare" || !noStart)
        ? action === "prepare" && featureCapability ? [featureCapability] : installCapabilities : [];
      const request: AiInstallRequest = {
        action: action === "prepare" ? (installQ.data?.can_clone ? "clone_and_bootstrap" : "bootstrap") : action,
        no_start: action === "prepare" ? false : noStart,
        use_gpu: useGpu,
        prepare_media_token: preparesToken,
        ...(capabilities.length ? { prepare_capabilities: capabilities } : {}),
      };
      let plan: Awaited<ReturnType<typeof previewAiInstall>>;
      try {
        plan = await previewAiInstall(request);
      } catch (e) {
        if (mountedRef.current) setPlanIssues(["无法预览安装计划；检查连接后重新预检", axiosErrorDetail(e)]);
        return;
      }
      if (!mountedRef.current) return;
      const blockers = plan ? planBlockers(plan) : [];
      if (plan && planHasRedisBlocker(plan)) blockers.push("任务队列设置");
      if (blockers.length) {
        setPlanIssues(blockers);
        return;
      }
      if (!(await confirm({
        title: action === "update" ? "更新媒体服务" : "安装媒体服务",
        subtitle: `在本机准备${useGpu ? " GPU " : " CPU "}版媒体服务及依赖${action === "prepare" || !noStart ? "，必要时启动媒体进程" : ""}`,
        details: plan ? [
          ...planSummary(plan, request),
          `步骤：${plan.steps.map(step => INSTALL_STEP_LABELS[step] || (step === "start" ? "启动媒体服务" : step)).join(" → ")}`,
        ] : undefined,
        warnings: [
          ...(plan ? [...(plan.warnings ?? []), ...(plan.preflight ?? []).filter(check => check.status === "unknown" && check.required).map(check => `${check.label}：${check.reason}`)] : ["旧版 Bot 不支持安装预检；下载量、磁盘占用及扩展操作无法确认"]),
          ...(preparesToken ? ["自动补齐本机共享密钥；冲突时停止，不覆盖旧密钥"] : []),
          ...(!plan && capabilities.length ? [`准备 ${capabilities.map(value => INSTALL_CAPABILITY_LABELS[value]).join("、")}；不会自动重启 Bot`] : []),
        ],
        confirmVariant: "default",
        confirmLabel: action === "update" ? "确认更新" : "确认安装",
      }))) return;
      if (plan && plan.expires_at * 1000 <= Date.now()) {
        setPlanIssues(["安装计划已过期；请重新预检并确认"]);
        return;
      }
      if (action === "prepare") setNoStart(false);
      installMut.mutate({ ...request, ...(plan ? { plan_id: plan.plan_id } : {}) });
    } finally {
      previewPendingRef.current = false;
      if (mountedRef.current) setPreviewPending(false);
    }
  }
  async function installForFeature() { await confirmMediaInstall("prepare"); }

  const canInstallHere = !inDocker && runtimeLayout !== "remote" && (canClone || canBootstrap);
  const runtimePrompt = (
    <div className="space-y-3">
      <ConsoleHint>
        {awaitingRuntimeUp ? "正在等待媒体服务就绪，完成后自动显示当前功能"
          : dockerOrRemoteHint || "此功能需要媒体服务；服务就绪后会自动显示设置"}
      </ConsoleHint>
      <div className="flex flex-wrap gap-2">
        {canManageRuntime && !canClone && <Button size="sm" icon={Play} disabled={busy || installStatusUnknown || awaitingRuntimeUp}
          onClick={() => startMut.mutate()}>启动媒体服务</Button>}
        {canInstallHere && <Button size="sm" icon={Package} disabled={busy || installStatusUnknown || awaitingRuntimeUp}
          onClick={() => void installForFeature()}>{canClone ? "安装并启动媒体服务" : "补装依赖并启动"}</Button>}
        <Button size="sm" variant="outline" icon={ArrowRight} onClick={() => setPanel("service")}>前往媒体服务</Button>
      </div>
    </div>
  );

  const installTaskStatus = installJob.job || installJob.unknown || installFailTail ? (
    <InstallTaskStatus key={installJob.job?.job_id || "unknown"} installJob={installJob} failTail={installFailTail}
      recheckPending={jobRecheckMut.isPending} recoverPending={recoverConfigMut.isPending}
      readinessPending={readinessProbeMut.isPending} onRecheck={id => jobRecheckMut.mutate(id)}
      onRecover={() => void recoverInstallConfig()} onReadiness={recheckReadiness} />
  ) : null;

  return <><div className="space-y-5">
    {panel !== "service" ? <AiSectionHeader
      icon={panelMeta.icon}
      title={panelMeta.label}
      lead={panelMeta.lead}
      help={panelHelp}
      helpTitle={panelMeta.label}
    /> : null}
    {panel === "service" ? (
      <>
        <MediaServiceOverview
          runtime={runtimeQ.data}
          loading={runtimeQ.isPending}
          error={runtimeQ.isError}
          starting={awaitingRuntimeUp}
          asset={MEDIA_OVERVIEW_ITEMS.find((item) => item.value === "assets")!}
          features={MEDIA_OVERVIEW_ITEMS.filter(({ value }) => value !== "service" && value !== "assets")}
          onChoose={setPanel}
        />
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <MediaReadinessPanel
            data={readinessQ.data}
            loading={readinessQ.isLoading}
            refreshing={readinessQ.isFetching || readinessProbeMut.isPending}
            error={readinessQ.isError ? isAxiosError(readinessQ.error) && readinessQ.error.response?.status === 404
              ? "同步更新 Bot 后可检查能力就绪"
              : readinessQ.data ? "刷新失败，仍显示上次检查结果" : axiosErrorDetail(readinessQ.error) || "能力检查暂不可用" : undefined}
            onChoose={setPanel}
            onRecheck={isAxiosError(readinessQ.error) && [401, 403].includes(readinessQ.error.response?.status ?? 0) ? undefined : recheckReadiness}
            capabilityFilter={undefined}
          />
          <MediaRedisSettings onRecheck={recheckReadiness} rechecking={readinessProbeMut.isPending} />
        </div>
      </>
    ) : ["sing", "tts", "ncm"].includes(panel) ? (
      <MediaReadinessPanel
        data={readinessQ.data}
        loading={readinessQ.isLoading}
        refreshing={readinessQ.isFetching || readinessProbeMut.isPending}
        error={readinessQ.isError ? isAxiosError(readinessQ.error) && readinessQ.error.response?.status === 404
          ? "同步更新 Bot 后可检查能力就绪"
          : readinessQ.data ? "刷新失败，仍显示上次检查结果" : axiosErrorDetail(readinessQ.error) || "能力检查暂不可用" : undefined}
        onChoose={setPanel}
        onRecheck={isAxiosError(readinessQ.error) && [401, 403].includes(readinessQ.error.response?.status ?? 0) ? undefined : recheckReadiness}
        capabilityFilter={panel === "sing" ? ["sing"] : panel === "tts" ? ["tts"] : ["request", "play"]}
      />
    ) : null}
    {planIssues.length ? <div className="space-y-2 rounded-lg border p-3" role="alert">
      <h4 className="text-sm font-semibold">安装预检未通过</h4>
      <ul className="space-y-1 text-sm text-muted-foreground">{planIssues.map((issue, index) => <li className="[overflow-wrap:anywhere]" key={index}>{issue === "任务队列设置" ? <Link to={MEDIA_REDIS_HREF}>任务队列设置</Link> : issue}</li>)}</ul>
      <Button size="sm" variant="outline" disabled={readinessProbeMut.isPending} onClick={recheckReadiness}>复检能力</Button>
    </div> : null}
    {panel === "service" && (serviceLoading || serviceError) ? installTaskStatus : null}
    {panel === "service" && preparedCapabilities ? (
      <div className="space-y-2 rounded-lg border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold">能力准备结果</h4>
          <Badge variant="warn" size="compact">待核验</Badge>
        </div>
        <p className="text-xs text-muted-foreground">{preparedCapabilities.selected.map(value => INSTALL_CAPABILITY_LABELS[value] || value).join("、")}</p>
        <p className="text-sm">{preparedCapabilities.restart_required ? "扩展已处理，需重启 Bot 后加载" : preparedCapabilities.extension_state === "enabled" ? "扩展已启用" : "请核对扩展的安装和启用状态"}</p>
        {preparedCapabilities.missing_assets.length ? <p className="text-xs text-muted-foreground">待下载：{preparedCapabilities.missing_assets.join("、")}</p> : null}
        {preparedCapabilities.unknown_assets.length ? <p className="text-xs text-muted-foreground">状态未知：{preparedCapabilities.unknown_assets.join("、")}</p> : null}
        <div className="flex flex-wrap gap-2">
          {preparedCapabilities.required_assets.length ? <Button size="sm" variant="outline" onClick={() => setPanel("assets")}>媒体资产</Button> : null}
          {preparedCapabilities.extension_state !== "enabled" ? <Button size="sm" variant="outline" asChild><Link to="/plugins">插件列表</Link></Button> : null}
        </div>
      </div>
    ) : null}
    {panel === "service" ? (
      <StateBlock loading={serviceLoading} error={serviceError}>
        <div className="space-y-4">
          <PluginConfigFormSection
            id="media-install-runtime"
            revealKey={location.hash === "#media-install-runtime" ? location.key : undefined}
            title="安装与运行"
            footer={installTaskStatus}
            subtitle={
              <>
                {installSubtitle}{" "}
                <a
                  className="text-primary underline-offset-2 hover:underline"
                  href={PALLAS_BOT_DOC.aiRuntime}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  查看详细安装文档
                </a>
              </>
            }
            bodyClassName="!grid-cols-1 gap-3"
          >
            {installQ.data && <MediaDirectory status={installQ.data} busy={busy || Boolean(installStatusUnknown) || installQ.isFetching} running={Boolean(runtimeQ.data?.running || runtimeQ.data?.health?.ok)} refresh={invalidate} onPendingChange={setDirectoryPending} />}
            {localInstallUi ? (
              <>
                <div className="min-w-0 divide-y divide-[var(--surface-divider)]">
                  {INSTALL_SWITCHES.map((item) => {
                    const state = installSwitchState[item.key];
                    return (
                      <ConfigToggleRow
                        key={item.key}
                        title={item.label}
                        description={item.hint}
                        checked={state.checked}
                        disabled={!canClone && !canBootstrap}
                        onCheckedChange={state.set}
                      />
                    );
                  })}
                </div>
                {canPrepareManaged && readinessQ.data?.capability_preparation_supported && (canClone || canBootstrap) && !noStart ? (
                  <div className="space-y-1.5">
                    <span className="text-sm font-medium">准备能力（可选）</span>
                    <ChipSelectGroup mode="multiple" allowEmpty ariaLabel="准备能力" className="[&_button]:h-[36px] [&_button]:min-h-[36px]" value={installCapabilities}
                      onValueChange={values => setInstallCapabilities(values as InstallCapability[])}
                      options={Object.entries(INSTALL_CAPABILITY_LABELS).map(([value, label]) => ({ value, label, disabled: busy }))} />
                    <p className="text-xs text-muted-foreground">准备官方扩展与模型清单，不自动下载权重</p>
                  </div>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant={canClone ? "outline" : "default"}
                    icon={Play}
                    disabled={busy || installStatusUnknown || !canManageRuntime}
                    onClick={() => { void startMut.mutateAsync(); }}
                  >
                    {runtimeUnhealthy ? "启动（修复）" : "启动"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    icon={RotateCw}
                    iconMotion="spin"
                    disabled={busy || installStatusUnknown || !canManageRuntime}
                    onClick={() => { void restartMut.mutateAsync(); }}
                  >
                    重启
                  </Button>
                  <Button size="sm" variant="outline" icon={Square} disabled={busy || installStatusUnknown || !canManageRuntime} onClick={() => { void stopRuntime(); }}>停止</Button>
                  {installPrimary.visible !== false ? (
                    <Button
                      size="sm"
                      icon={Package}
                      variant={
                        installPrimary.enabled && (canClone || hasUpdate === true || hasUpdate == null)
                          ? "default"
                          : "outline"
                      }
                      disabled={busy || installStatusUnknown || !installPrimary.enabled}
                      title={installPrimary.title}
                      onClick={() => void confirmMediaInstall(installPrimary.action)}
                    >
                      {installPrimary.label}
                    </Button>
                  ) : null}
                  {showBootstrapSecondary ? (
                    <Button
                      size="sm"
                      variant={installPrimary.visible === false ? "outline" : "ghost"}
                      icon={Package}
                      disabled={busy || installStatusUnknown || !canBootstrap}
                      title="重新安装依赖，不更新源码；适合修复依赖或切换 GPU 后使用"
                      onClick={() => void confirmMediaInstall("bootstrap")}
                    >
                      仅重装依赖
                    </Button>
                  ) : null}
                </div>
              </>
            ) : (
              <pre className="whitespace-pre-wrap rounded-[var(--radius-control,8px)] border bg-pallas-muted/30 p-3 text-[11px] leading-relaxed text-muted-foreground">
                {dockerOrRemoteHint || "当前无法在此安装或启停，请改用连接配置"}
              </pre>
            )}
          </PluginConfigFormSection>

          <PluginConfigFormSection
            id="media-connect-runtime"
            revealKey={location.hash === "#media-callback-runtime" || location.hash === "#media-connect-runtime" ? location.key : undefined}
            title="连接"
            subtitle={
              localInstallUi
                ? "配置与检查 Bot 和媒体服务双向连接"
                : "配置双向连接（Docker 服务地址通常为 http://pallasbot-ai:9099）"
            }
            bodyClassName="!grid-cols-1 gap-3"
          >
            <h5 className="text-sm font-semibold">服务（Bot → AI）</h5>
            <div className="grid gap-3 sm:grid-cols-2">
              <AiConfigField label="服务地址" htmlFor="media-service-url" description="例如 http://127.0.0.1:9099">
                <Input id="media-service-url" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
              </AiConfigField>
              <AiConfigField label="超时（秒）" htmlFor="media-service-timeout" description="请求超时上限">
                <Input id="media-service-timeout" type="number" value={timeoutSec} onChange={(e) => setTimeoutSec(e.target.value)} />
              </AiConfigField>
              <AiConfigField
                label="Bearer Token"
                htmlFor="media-service-token"
                description="须与 AI 侧 PALLAS_AI_API_TOKEN 一致"
                className="md:col-span-2"
              >
                <Input
                  id="media-service-token"
                  name="media-service-bearer-token"
                  type="password"
                  autoComplete="new-password"
                  value={bearerToken}
                  onChange={(e) => setBearerToken(e.target.value)}
                  placeholder="可留空（AI 未强制鉴权时）"
                />
              </AiConfigField>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" icon={Save} disabled={busy} onClick={() => { void saveMut.mutateAsync(); }}>保存连接配置</Button>
              <Button size="sm" variant="outline" icon={Unplug} disabled={busy} onClick={() => { void testMut.mutateAsync(); }}>测试连通</Button>
              {readinessQ.data?.mode === "local" && installQ.data?.is_managed === true ? (
                <Button size="sm" variant="outline" icon={ShieldCheck}
                  disabled={busy || bearerToken.trim() !== (aiCfgQ.data?.token || "").trim()}
                  onClick={() => void (async () => {
                    if (await confirm({
                      title: "补齐共享密钥",
                      subtitle: "只填补本机缺失的密钥，已有冲突时停止；重启媒体服务后生效",
                      confirmLabel: "确认补齐",
                    })) tokenAlignMut.mutate();
                  })()}>补齐密钥</Button>
              ) : null}
            </div>
            <section id="media-callback-runtime" aria-labelledby="media-callback-heading" className="min-w-0 space-y-3 border-t border-t-[var(--surface-divider)] pt-3">
              <h5 id="media-callback-heading" className="text-sm font-semibold">回调（AI → Bot）</h5>
              {(() => {
                const cb = runtimeQ.data?.callback;
                const probeStatus = cb?.probe?.ok;
                const aligned = cb?.aligned === true;
                const hasCallback = cb != null;
                const target =
                  cb?.host && cb.port != null
                    ? `${cb.host}:${cb.port}`
                    : "未配置";
                const expected =
                  cb?.expected_host && cb.expected_port != null
                    ? `${cb.expected_host}:${cb.expected_port}`
                    : "—";
                return (
                  <>
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        {cb?.aligned === false ? <Badge variant="warn" size="compact">地址未对齐</Badge>
                          : <span className="text-xs text-muted-foreground">{aligned ? "地址已对齐" : "对齐状态未知"}</span>}
                        {probeStatus === false ? <Badge variant="danger" size="compact">回调探活失败</Badge>
                          : <span className="text-xs text-muted-foreground">{probeStatus === true ? "回调探活可达" : "探活状态未知"}</span>}
                      </div>
                      {hasCallback ? (
                        <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">
                          {aligned && target === expected ? <span>地址 {target}</span> : <><span>当前 {target}</span><span>期望 {expected}</span></>}
                        </div>
                      ) : null}
                    </div>
                    {cb?.error || cb?.probe?.error ? (
                      <p className="text-xs text-muted-foreground">
                        {cb.error || cb.probe?.error}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        icon={Link2}
                        disabled={busy || !cb?.can_edit || aligned}
                        title={aligned ? "已与 Bot 监听端口一致" : "写入 Bot 监听地址并重启 media"}
                        onClick={() => { void callbackMut.mutateAsync({ align: true }); }}
                      >
                        一键对齐
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        icon={Settings}
                        iconMotion="settings"
                        disabled={busy || !cb?.can_edit}
                        aria-expanded={callbackAdvancedOpen}
                        aria-controls="media-callback-advanced"
                        onClick={() => setCallbackAdvancedOpen((v) => !v)}
                      >
                        {callbackAdvancedOpen ? "收起高级" : "高级"}
                      </Button>
                    </div>
                    {callbackAdvancedOpen ? (
                      <div id="media-callback-advanced" className="space-y-3 rounded-[var(--radius-control,8px)] border p-3">
                        <p className="text-[11px] leading-snug text-muted-foreground">
                          Docker / 跨机时把 Host 改成 Bot 容器名或可达地址；保存后会重启 media worker
                        </p>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <AiConfigField label="CALLBACK_HOST" htmlFor="media-callback-host" description="AI 回调 Bot 的主机名">
                            <Input
                              id="media-callback-host"
                              value={callbackHost}
                              disabled={!cb?.can_edit}
                              onChange={(e) => setCallbackHost(e.target.value)}
                              placeholder="127.0.0.1"
                            />
                          </AiConfigField>
                          <AiConfigField label="CALLBACK_PORT" htmlFor="media-callback-port" description="须等于 Bot 监听端口">
                            <Input
                              id="media-callback-port"
                              type="number"
                              value={callbackPort}
                              disabled={!cb?.can_edit}
                              onChange={(e) => setCallbackPort(e.target.value)}
                              placeholder="8088"
                            />
                          </AiConfigField>
                        </div>
                        <Button
                          size="sm"
                          icon={Save}
                          disabled={busy || !cb?.can_edit}
                          onClick={() => {
                            const portNum = Number(callbackPort);
                            if (!callbackHost.trim() || !Number.isFinite(portNum) || portNum < 1 || portNum > 65535) {
                              notifyErr("请填写合法的 Host 与端口");
                              return;
                            }
                            void callbackMut.mutateAsync({
                              host: callbackHost.trim(),
                              port: portNum,
                            });
                          }}
                        >
                          保存并重启 media
                        </Button>
                      </div>
                    ) : null}
                    {!hasCallback ? null : !cb?.can_edit ? (
                      <p className="text-xs text-muted-foreground">
                        当前无法在此改回调（无本地 Runtime 时请改 compose / 远端 .env）
                      </p>
                    ) : null}
                  </>
                );
              })()}
            </section>
          </PluginConfigFormSection>
        </div>
      </StateBlock>
    ) : null}
    {panel === "assets" ? (
      !runtimeProbeDone ? (
        <StateBlock loading error={null}><span /></StateBlock>
      ) : !runtimeReady ? (
        runtimePrompt
      ) : (
      <StateBlock loading={mediaQ.isLoading} error={mediaQ.error}>
        <div className="space-y-4">
          <PluginConfigFormSection
            title="就绪状态"
            subtitle="模型与素材就绪状态"
            bodyClassName="!grid-cols-1 gap-3"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              {mediaQ.data?.hints?.includes("ai_unreachable") ? (
                <Badge variant="danger" size="compact">媒体服务无法连接</Badge>
              ) : mediaQ.data?.all_media_assets_ready === false ? (
                <Badge variant="warn" size="compact">素材未就绪</Badge>
              ) : <span className="text-sm font-medium">{mediaQ.data?.all_media_assets_ready === true ? "全部就绪" : "素材状态未知"}</span>}
              {mediaQ.data?.deploy_mode ? <span className="text-xs text-muted-foreground">部署方式：{mediaQ.data.deploy_mode}</span> : null}
              {mediaQ.data?.download_allowed === false ? <span className="text-xs text-muted-foreground">当前环境不可下载</span> : null}
              {mediaQ.data?.delete_allowed === false ? <span className="text-xs text-muted-foreground">当前环境不可删除</span> : null}
            </div>
          </PluginConfigFormSection>

          <PluginConfigFormSection
            title="资产清单"
            subtitle="按项下载或删除，也可一键补齐"
            bodyClassName="!grid-cols-1 gap-2"
          >
            {assetKeys.length ? assetKeys.map((key) => {
              const asset = mediaQ.data?.assets?.[key];
              return (
                <div
                  key={key}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control,8px)] border px-3 py-2.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <span className="font-mono text-xs">{key}</span>
                    {asset?.path ? (
                      <p className="break-all font-mono text-[11px] text-muted-foreground">{String(asset.path)}</p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {asset?.ready === false ? <Badge variant="warn" size="compact">未就绪</Badge>
                      : <span className="text-xs text-muted-foreground">{asset?.ready === true ? "就绪" : "状态未知"}</span>}
                    <Button
                      size="sm"
                      variant="outline"
                      icon={Download}
                      iconMotion="down"
                      disabled={busy || !mediaQ.data?.download_allowed}
                      onClick={() => { void downloadMut.mutateAsync([key]); }}
                    >
                      下载
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      icon={Trash2}
                      disabled={busy || !asset?.ready || mediaQ.data?.delete_allowed === false}
                      onClick={() => { void deleteAssets([key]); }}
                    >
                      删除
                    </Button>
                  </div>
                </div>
              );
            }) : (
              <p className="text-sm text-muted-foreground">暂无已配置的媒体资产</p>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                size="sm"
                icon={Download}
                iconMotion="down"
                disabled={busy || !mediaQ.data?.download_allowed}
                onClick={() => { void downloadMut.mutateAsync(undefined); }}
              >
                下载全部
              </Button>
            </div>
          </PluginConfigFormSection>

          {assetDlActive || assetDlFailed || jobLines.length ? (
            <PluginConfigFormSection
              title="下载进度"
              subtitle="按资产项和下载量估算"
              bodyClassName="!grid-cols-1"
              defaultOpen
            >
              <AiJobProgressBlock
                label={
                  assetDlActive
                    ? assetDlLabel || "下载中…"
                    : assetDlFailed
                      ? assetDlLabel || "下载失败"
                      : assetDlLabel || "最近一次下载"
                }
                percent={assetDlPercent}
                lines={jobLines}
                failed={assetDlFailed}
              />
            </PluginConfigFormSection>
          ) : null}
        </div>
      </StateBlock>
      )
    ) : null}
    {panel === "sing" ? (
      !runtimeProbeDone ? (
        <StateBlock loading error={null}><span /></StateBlock>
      ) : !runtimeReady ? (
        runtimePrompt
      ) : (
      <div className="space-y-4">
        <StateBlock loading={singQ.isLoading} error={singQ.error}>
          <div className="space-y-4">
            <PluginConfigFormSection
              title="运行概况"
              subtitle="可用音色与推理后端；可按音色覆盖全局优先级"
              bodyClassName="!grid-cols-1 gap-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm tabular-nums text-muted-foreground">
                  音色 {singQ.data?.speakers.speakers?.length ?? 0} 个 · 推理方式 {backendOptions.length} 个
                </p>
              </div>
              <p className="break-all text-[11px] text-muted-foreground">
                {(singQ.data?.backends.backends || []).length
                  ? (singQ.data?.backends.backends || [])
                      .map((b) => b.id)
                      .filter(Boolean)
                      .join(", ")
                  : backendOptions.map((b) => b.value).join(", ")}
              </p>
              {(singQ.data?.speakers.speakers || []).length ? (
                <ul className="grid grid-cols-2 gap-2 text-[11px] xl:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]">
                  {(singQ.data?.speakers.speakers || []).map((row) => (
                    <li
                      key={row.id}
                      className="flex min-w-0 flex-col gap-2 rounded-[var(--radius-control,8px)] border bg-pallas-muted/20 px-3 py-2.5"
                    >
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-mono font-medium">{row.id}</span>
                        {row.ready === false ? <Badge variant="warn" size="compact">未就绪</Badge>
                          : <span className="text-xs text-muted-foreground">{row.ready === true ? "就绪" : "状态未知"}</span>}
                      </div>
                      {(row.backends || []).length ? (
                        <p className="text-muted-foreground">
                          适配 {(row.backends || []).join(", ")}
                        </p>
                      ) : null}
                      {row.path ? (
                        <p className="break-all font-mono text-muted-foreground">{row.path}</p>
                      ) : null}
                      <div className="mt-auto flex min-w-0 flex-col gap-2">
                        <AiOptionSelect
                          value={speakerBackends[row.id] || ""}
                          options={buildSvcBackendSelectOptions(
                            singQ.data?.backends.backends || [],
                            row.backends,
                          )}
                          placeholder="优先推理"
                          emptyLabel="（用全局）"
                          onValueChange={(v) =>
                            setSpeakerBackends((prev) => {
                              const next = { ...prev };
                              if (!v) delete next[row.id];
                              else next[row.id] = v;
                              return next;
                            })
                          }
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="w-full"
                          icon={ListPlus}
                          disabled={!singPluginStatus.hasData || singPluginStatus.loading}
                          onClick={() => addSingAudioMapping(row.id)}
                        >
                          添加映射
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  尚未探测到音色；请确认已下载官方
                  {" "}
                  <code className="font-mono text-[11px]">sing_pallas</code>
                  {" "}
                  资产，或按标题旁说明放入自备模型
                </p>
              )}
            </PluginConfigFormSection>

            <PluginConfigFormSection
              title="默认设置"
              subtitle="未指定时使用默认音色和后端"
              bodyClassName="!grid-cols-1 gap-3"
            >
              <div className="grid grid-cols-1 min-[561px]:grid-cols-2 gap-3">
                <AiConfigField label="默认音色">
                  <AiOptionSelect
                    value={defaultSpeaker}
                    options={speakerOptions}
                    placeholder="选择音色"
                    emptyLabel="（未指定）"
                    onValueChange={setDefaultSpeaker}
                  />
                </AiConfigField>
                <AiConfigField
                  label="全局优先推理"
                  description="失败会尝试其他后端"
                >
                  <AiOptionSelect
                    value={preferredBackend}
                    options={backendOptions}
                    placeholder="选择推理方式"
                    emptyLabel="（未指定）"
                    onValueChange={setPreferredBackend}
                  />
                </AiConfigField>
                <AiConfigField
                  label="歌曲缓存保留天数"
                  description="超过天数且未受保护的音频会在每日清理时删除，保存后下次生效"
                >
                  <Input
                    type="number"
                    min={1}
                    max={3650}
                    value={songCacheDays}
                    onChange={(e) => setSongCacheDays(e.target.value)}
                  />
                </AiConfigField>
                <AiConfigField
                  label="缓存保护数量"
                  description="按最近访问保留，并非磁盘容量上限；保存后下次清理生效"
                >
                  <Input
                    type="number"
                    min={0}
                    max={10000}
                    value={songCacheSize}
                    onChange={(e) => setSongCacheSize(e.target.value)}
                  />
                </AiConfigField>
              </div>
            </PluginConfigFormSection>
          </div>
        </StateBlock>
        <div ref={singMappingSectionRef} className="sing-audio-mapping">
          <PluginConfigFormSection
            title="音频映射"
            subtitle="命令前缀对应媒体服务音色，可在上方音色列表添加"
            bodyClassName="!grid-cols-1 gap-3"
            defaultOpen
          >
            <PluginConfigWorkspace
              ref={singWorkspaceRef}
              pluginName="sing"
              presentation="dialog"
              compact
              includeFields={["sing_speakers"]}
              hideGroupHeaders
              shouldBlockNavigation={(transition) =>
                shouldBlockMediaWorkspaceNavigation("sing", transition)
              }
              onStatusChange={onSingPluginStatusChange}
            />
            <PluginConfigElsewhereHint
              pluginName="sing"
              label="唱歌"
              extras="启停、默认合成时长、任务模式等其它项"
            />
          </PluginConfigFormSection>
        </div>
      </div>
      )
    ) : null}

    {panel === "tts" ? (
      !runtimeProbeDone ? (
        <StateBlock loading error={null}><span /></StateBlock>
      ) : !runtimeReady ? (
        runtimePrompt
      ) : (
      <div className="space-y-4">
        <StateBlock loading={ttsQ.isLoading} error={ttsQ.error}>
          <div className="space-y-4">
            <PluginConfigFormSection
              title="音色概况"
              subtitle="可用的参考音频"
              bodyClassName="!grid-cols-1 gap-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm tabular-nums text-muted-foreground">音色 {ttsQ.data?.voices?.length ?? 0} 个</p>
              </div>
            </PluginConfigFormSection>

            <PluginConfigFormSection
              title="默认音色"
              subtitle="「牛牛说」的默认参考音频与语种"
              bodyClassName="!grid-cols-1 gap-3"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <AiConfigField label="参考音频" description="用于模仿说话风格的样例" className="md:col-span-2">
                  <AiOptionSelect
                    value={ttsRef}
                    options={voicePathOptions}
                    placeholder="选择参考音频"
                    emptyLabel="（未指定）"
                    onValueChange={setTtsRef}
                  />
                </AiConfigField>
                <AiConfigField
                  label="提示文本"
                  description="参考音频对应文本"
                  className="md:col-span-2"
                >
                  <Input
                    value={ttsPrompt}
                    onChange={(e) => setTtsPrompt(e.target.value)}
                    placeholder="与参考音频一致的原文"
                  />
                </AiConfigField>
                <AiConfigField label="提示语种" description="参考音频的语种，与提示文本一致">
                  <AiOptionSelect
                    value={ttsPromptLang}
                    options={TTS_LANG_OPTIONS}
                    placeholder="选择语种"
                    allowEmpty={false}
                    onValueChange={setTtsPromptLang}
                  />
                </AiConfigField>
                <AiConfigField
                  label="合成语种"
                  description={
                    "要念的文字语种，作默认与兜底"
                    + "开启下方「中译日」且翻译成功时，会自动按日语合成，不必改成日语；"
                    + "翻译失败或关闭中译日时，按这里的设置念原文——中文输入请保持「中文」，以免中文被当成日语切分"
                  }
                >
                  <AiOptionSelect
                    value={ttsTextLang}
                    options={TTS_LANG_OPTIONS}
                    placeholder="选择语种"
                    allowEmpty={false}
                    onValueChange={setTtsTextLang}
                  />
                </AiConfigField>
              </div>
            </PluginConfigFormSection>

            <PluginConfigFormSection
              title="中文转日语"
              subtitle="可选中文转日文后合成；失败时使用上方「合成语种」，密钥留空不改"
              bodyClassName="!grid-cols-1 gap-3"
            >
              <StateBlock loading={ttsTranslatorQ.isLoading} error={ttsTranslatorQ.error}>
                <div className="space-y-3">
                  <div className="space-y-1">
                    <ConfigToggleRow
                      title="启用中译日"
                      description={
                        "开：先把中文译成日文再合成（成功时自动按日语，与上方「合成语种」无关）"
                        + "关：直接按「合成语种」念原文"
                        + "翻译失败时仍用原文 +「合成语种」，故中文场景建议合成语种保持中文"
                      }
                      checked={ttsTranslateEnable}
                      onCheckedChange={setTtsTranslateEnable}
                    />
                    {ttsTranslatorQ.data?.source ? (
                      <p className="text-xs text-muted-foreground">
                        当前生效：
                        {ttsTranslatorQ.data.source === "disk" ? "本页已保存" : "安装目录默认配置"}
                      </p>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <AiConfigField label="翻译服务" description="百度或有道">
                      <ChipSelectGroup
                        ariaLabel="翻译服务"
                        options={[
                          { value: "baidu", label: "百度" },
                          { value: "youdao", label: "有道" },
                        ]}
                        value={[ttsTranslateProvider]}
                        mode="single"
                        onValueChange={(next) => setTtsTranslateProvider(next[0] || "baidu")}
                      />
                    </AiConfigField>
                    {ttsTranslateProvider === "youdao" ? (
                      <>
                        <AiConfigField label="有道 App Key" description="有道翻译应用 Key">
                          <Input value={ttsYoudaoAppKey} onChange={(e) => setTtsYoudaoAppKey(e.target.value)} />
                        </AiConfigField>
                        <AiConfigField
                          label="有道密钥"
                          description={ttsYoudaoSecretConfigured ? "已配置，留空不改" : "有道应用密钥"}
                          className="md:col-span-2"
                        >
                          <Input
                            type="password"
                            autoComplete="new-password"
                            name="youdao-translation-secret"
                            value={ttsYoudaoSecret}
                            onChange={(e) => setTtsYoudaoSecret(e.target.value)}
                            placeholder={ttsYoudaoSecretConfigured ? "已配置，留空不改" : ""}
                          />
                        </AiConfigField>
                      </>
                    ) : (
                      <>
                        <AiConfigField label="百度 App ID" description="百度翻译应用 ID">
                          <Input value={ttsBaiduAppId} onChange={(e) => setTtsBaiduAppId(e.target.value)} />
                        </AiConfigField>
                        <AiConfigField
                          label="百度密钥"
                          description={ttsBaiduSecretConfigured ? "已配置，留空不改" : "百度翻译密钥"}
                          className="md:col-span-2"
                        >
                          <Input
                            type="password"
                            autoComplete="new-password"
                            name="baidu-translation-secret"
                            value={ttsBaiduSecret}
                            onChange={(e) => setTtsBaiduSecret(e.target.value)}
                            placeholder={ttsBaiduSecretConfigured ? "已配置，留空不改" : ""}
                          />
                        </AiConfigField>
                      </>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    icon={Save}
                    disabled={busy || ttsTranslatorQ.isLoading || ttsTranslatorMut.isPending || ttsTranslatorQ.data?.writable === false}
                    onClick={() => void ttsTranslatorMut.mutateAsync()}
                  >
                    {ttsTranslatorMut.isPending ? "保存中…" : "保存翻译配置"}
                  </Button>
                </div>
              </StateBlock>
            </PluginConfigFormSection>
          </div>
        </StateBlock>
        <PluginConfigFormSection
          title="其它设置"
          subtitle="启停、超时与字数上限等"
          bodyClassName="!grid-cols-1 gap-3"
          defaultOpen
        >
          <PluginConfigElsewhereHint
            pluginName="tts"
            label="牛牛说"
            extras="启停、超时、字数上限等"
          />
        </PluginConfigFormSection>
      </div>
      )
    ) : null}

    {panel === "draw" ? (
      <div className="space-y-3">
        <PluginConfigWorkspace
          ref={drawWorkspaceRef}
          pluginName="draw"
          presentation="dialog"
          compact
          includeFields={[]}
          includeGateways
          shouldBlockNavigation={(transition) =>
            shouldBlockMediaWorkspaceNavigation("draw", transition)
          }
          onStatusChange={onDrawStatusChange}
        />
        <PluginConfigElsewhereHint
          pluginName="draw"
          label="画画"
          extras="模型、默认尺寸、冷却等其它项"
        />
      </div>
    ) : null}

    {panel === "ncm" ? (
      !runtimeProbeDone ? (
        <StateBlock loading error={null}><span /></StateBlock>
      ) : !runtimeReady ? (
        runtimePrompt
      ) : (
      <div className="space-y-4">
        <PluginConfigFormSection
          title="登录状态"
          subtitle="点歌需要已登录"
          bodyClassName="!grid-cols-1 gap-3"
        >
          <StateBlock loading={statusQ.isLoading} error={statusQ.error}>
            <div className="flex flex-wrap items-center gap-2">
              {loggedIn ? <span className="text-sm font-medium">已登录</span>
                : payload.success === false ? <Badge variant="warn" size="compact">登录未确认</Badge>
                : <span className="text-sm text-muted-foreground">登录状态未知</span>}
              {ncmSessionHint ? (
                <span className="max-w-full truncate font-mono text-xs text-muted-foreground">
                  {ncmSessionHint}
                </span>
              ) : null}
            </div>
            {statusQ.data ? (
              <details className="rounded-[var(--radius-control,8px)] border bg-pallas-muted/20">
                <summary className="cursor-pointer select-none px-3 py-2 text-xs text-muted-foreground">
                  查看原始状态
                </summary>
                <pre className="max-h-48 overflow-auto border-t border-t-[var(--surface-divider)] bg-pallas-muted/30 p-2 text-xs">
                  {JSON.stringify(statusQ.data, null, 2)}
                </pre>
              </details>
            ) : null}
          </StateBlock>
        </PluginConfigFormSection>

        <PluginConfigFormSection
          title="短信登录"
          subtitle="使用手机号验证码登录"
          bodyClassName="!grid-cols-1 gap-3"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <AiConfigField label="手机号" description="登录手机号">
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                inputMode="tel"
                autoComplete="tel"
                placeholder="11 位手机号"
              />
            </AiConfigField>
            <AiConfigField label="国家码" description={`默认 ${AI_NCM_DEFAULTS.countryCode}`}>
              <Input value={ctcode} onChange={(e) => setCtcode(e.target.value)} type="number" />
            </AiConfigField>
            <AiConfigField label="验证码" description="短信验证码" className="md:col-span-2">
              <Input
                value={captcha}
                onChange={(e) => setCaptcha(e.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="验证码"
              />
            </AiConfigField>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              icon={Mail}
              disabled={busy || phone.trim().length < AI_NCM_DEFAULTS.phoneMinLength}
              onClick={() => { void sendMut.mutateAsync(); }}
            >
              发送验证码
            </Button>
            <Button
              size="sm"
              variant="outline"
              icon={ShieldCheck}
              disabled={
                busy
                || phone.trim().length < AI_NCM_DEFAULTS.phoneMinLength
                || captcha.trim().length < AI_NCM_DEFAULTS.captchaMinLength
              }
              onClick={() => { void verifyMut.mutateAsync(); }}
            >
              验证登录
            </Button>
            <Button
              size="sm"
              variant="outline"
              icon={LogOut}
              disabled={busy || !loggedIn}
              onClick={() => { void logoutMut.mutateAsync(); }}
            >
              登出
            </Button>
          </div>
        </PluginConfigFormSection>
      </div>
      )
    ) : null}
  </div>{confirmDialog}</>;
}
