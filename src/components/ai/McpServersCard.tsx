import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import { useDraftProtection } from "@/components/DraftProtection";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Globe, Plus, Save, Terminal, Trash2 } from "lucide-react";
import { axiosErrorDetail } from "@/api/http";
import { fetchCommonConfig, putCommonConfig } from "@/api/console";
import type { LlmToolCatalogPolicy } from "@/api/pallasTypes";
import TagsInput from "@/components/config/TagsInput";
import McpProbePanel from "@/components/ai/McpProbePanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { pushConsoleToast } from "@/utils/consoleToast";
import {
  ConfigApplicationFeedback,
  configApplicationMessage,
} from "@/components/configApplicationFeedback";

export type McpServerDraft = {
  id: string;
  enabled: boolean;
  transport: "stdio" | "http";
  command: string[];
  url: string;
  enabled_tools: string[];
};

function blankServer(): McpServerDraft {
  return { id: "", enabled: true, transport: "stdio", command: [], url: "", enabled_tools: [] };
}

function asServers(raw: unknown): McpServerDraft[] {
  if (!Array.isArray(raw)) return [];
  const out: McpServerDraft[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const transportRaw = String(row.transport || "stdio").trim().toLowerCase();
    const transport: "stdio" | "http" = transportRaw === "http" || transportRaw === "sse" ? "http" : "stdio";
    out.push({
      id: String(row.id || "").trim(),
      enabled: row.enabled !== false,
      transport,
      command: Array.isArray(row.command) ? row.command.map((x) => String(x)) : [],
      url: String(row.url || "").trim(),
      enabled_tools: Array.isArray(row.enabled_tools)
        ? row.enabled_tools.map((x) => String(x).trim()).filter(Boolean)
        : [],
    });
  }
  return out;
}

function normalizeForSave(servers: McpServerDraft[]): McpServerDraft[] {
  const seen = new Set<string>();
  const out: McpServerDraft[] = [];
  for (const server of servers) {
    const id = server.id.trim();
    if (!id) continue;
    if (seen.has(id)) throw new Error(`MCP 服务器 id 重复：${id}`);
    seen.add(id);
    const transport = server.transport === "http" ? "http" : "stdio";
    if (server.enabled && transport === "stdio" && server.command.every((x) => !String(x).trim())) {
      throw new Error(`「${id}」stdio 需要填写启动命令`);
    }
    if (server.enabled && transport === "http" && !server.url.trim()) {
      throw new Error(`「${id}」HTTP 需要填写 URL`);
    }
    out.push({
      id,
      enabled: server.enabled,
      transport,
      command: transport === "stdio" ? server.command.map((x) => String(x).trim()).filter(Boolean) : [],
      url: transport === "http" ? server.url.trim() : "",
      enabled_tools: server.enabled_tools.map((x) => String(x).trim()).filter(Boolean),
    });
  }
  return out;
}

function McpStatusNote({ policy }: { policy?: LlmToolCatalogPolicy | null }) {
  const mcp = policy?.mcp;
  if (!mcp) return null;
  const registered = Number(mcp.registered_count || 0);
  const errors = Array.isArray(mcp.errors) ? mcp.errors : [];
  const sessions = Array.isArray(mcp.sessions) ? mcp.sessions : [];
  const live = sessions.filter((s) => s?.alive).length;
  return (
    <div className="space-y-1 text-xs leading-relaxed text-muted-foreground">
      <p>
        当前已注册 MCP 工具{" "}
        <span className="tabular-nums text-pallas-foreground">{registered}</span> 个
        {Array.isArray(mcp.servers) ? (
          <>
            ；配置服务器 <span className="tabular-nums text-pallas-foreground">{mcp.servers.length}</span> 个
          </>
        ) : null}
        {mcp.server_toggle_supported === true && Array.isArray(mcp.servers) ? (
          <>；已启用 <span className="tabular-nums text-pallas-foreground">{mcp.servers.filter(server => server.enabled !== false).length}</span> 个</>
        ) : null}
        {sessions.length ? (
          <>
            ；常驻连接 <span className="tabular-nums text-pallas-foreground">{live}</span>/{sessions.length}
          </>
        ) : null}
      </p>
      {errors.length ? (
        <p role="status" className="text-destructive">
          本次状态记录有 {errors.length} 条注册错误；连接情况以运行端返回为准
        </p>
      ) : null}
    </div>
  );
}

export default function McpServersCard({ policy }: { policy?: LlmToolCatalogPolicy | null }) {
  const qc = useQueryClient();
  const cfgQ = useQuery({
    queryKey: ["common-config", "llm"],
    queryFn: () => fetchCommonConfig("llm"),
  });

  const [servers, setServers] = useState<McpServerDraft[]>([]);
  const rowKeys = useRef<number[]>([]);
  const nextRowKey = useRef(0);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [allowlist, setAllowlist] = useState("");
  const [baseline, setBaseline] = useState("");
  const [saveFeedback, setSaveFeedback] = useState<{
    message: string;
    failed: boolean;
    snapshot: string;
    sourceData: unknown;
  } | null>(null);
  const [saveError, setSaveError] = useState<{ message: string; sourceData: unknown } | null>(null);

  useEffect(() => {
    if (!cfgQ.data?.fields) return;
    const byName = new Map(cfgQ.data.fields.map((f) => [f.name, f]));
    const mcpField = byName.get("mcp_servers");
    const allowField = byName.get("llm_mcp_http_allowlist");
    const nextServers = asServers(mcpField?.current);
    const nextAllow = String(allowField?.current ?? "").trim();
    const nextSnapshot = JSON.stringify({ servers: nextServers, allowlist: nextAllow });
    const currentSnapshot = JSON.stringify({ servers, allowlist });
    if (saveFeedback && cfgQ.data !== saveFeedback.sourceData && nextSnapshot !== saveFeedback.snapshot) {
      setSaveFeedback(null);
    }
    if (saveError && cfgQ.data !== saveError.sourceData && nextSnapshot === currentSnapshot) {
      setSaveError(null);
    }
    if (!baseline || currentSnapshot === baseline) {
      if (nextSnapshot !== currentSnapshot) {
        rowKeys.current = nextServers.map(() => nextRowKey.current++);
        setExpanded(null);
      }
      setServers(nextServers);
      setAllowlist(nextAllow);
      setBaseline(nextSnapshot);
    }
  }, [cfgQ.data]);

  const dirty = useMemo(
    () => JSON.stringify({ servers, allowlist }) !== baseline,
    [servers, allowlist, baseline],
  );

  useDraftProtection(Boolean(baseline) && dirty);

  const runtime = policy?.mcp;
  const supportsServerToggle = runtime?.server_toggle_supported === true;
  const persistedById = useMemo(() => {
    const raw = cfgQ.data?.fields?.find(field => field.name === "mcp_servers")?.current;
    return new Map(asServers(raw).map(server => [server.id, server.enabled]));
  }, [cfgQ.data]);
  const runtimeConfigById = useMemo(
    () => new Map(asServers(runtime?.servers).map((server) => [server.id, JSON.stringify(server)])),
    [runtime?.servers],
  );

  const saveMut = useMutation({
    mutationFn: async (draft: { servers: McpServerDraft[]; allowlist: string }) => {
      const normalized = normalizeForSave(draft.servers);
      if (!supportsServerToggle && normalized.some(server => !server.enabled)) {
        throw new Error("尚未确认当前 Bot 支持停用 MCP；请刷新工具目录后重试");
      }
      return putCommonConfig("llm", {
        mcp_servers: normalized,
        llm_mcp_http_allowlist: draft.allowlist.trim(),
      });
    },
    onMutate: () => {
      setSaveFeedback(null);
      setSaveError(null);
    },
    onSuccess: async (response, draft) => {
      const feedback = configApplicationMessage(response, "MCP 配置已保存");
      const normalized = normalizeForSave(draft.servers);
      const nextAllow = draft.allowlist.trim();
      const nextSnapshot = JSON.stringify({ servers: normalized, allowlist: nextAllow });
      let currentSnapshot = "";
      try {
        currentSnapshot = JSON.stringify({
          servers: normalizeForSave(servers),
          allowlist: allowlist.trim(),
        });
      } catch {
        // A later, incomplete edit is a separate draft, not a failed save.
      }
      setSaveFeedback(
        currentSnapshot === nextSnapshot && feedback.persistent
          ? { ...feedback, snapshot: nextSnapshot, sourceData: cfgQ.data }
          : null,
      );
      pushConsoleToast(
        currentSnapshot === nextSnapshot
          ? feedback.message
          : `${feedback.message}；有较新的未保存修改`,
        feedback.failed ? "err" : "ok",
      );
      if (currentSnapshot === nextSnapshot) {
        if (normalized.length !== draft.servers.length) {
          rowKeys.current = rowKeys.current.filter((_, index) => draft.servers[index]?.id.trim());
          setExpanded(null);
        }
        setServers(normalized);
        setAllowlist(nextAllow);
      }
      setBaseline(nextSnapshot);
      await qc.invalidateQueries({ queryKey: ["common-config", "llm"] });
      await qc.invalidateQueries({ queryKey: ["common-config-raw", "llm"] });
      await qc.invalidateQueries({ queryKey: ["llm-tools-catalog"] });
    },
    onError: (e) => {
      const detail = (e instanceof Error && e.message) || axiosErrorDetail(e) || "保存 MCP 配置失败";
      setSaveError({ message: `${detail}；草稿仍保留`, sourceData: cfgQ.data });
      pushConsoleToast(detail, "err");
    },
  });

  function clearSaveFeedback() {
    setSaveFeedback(null);
    setSaveError(null);
  }

  function updateServer(index: number, patch: Partial<McpServerDraft>) {
    clearSaveFeedback();
    setServers((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  if (cfgQ.isLoading && !cfgQ.data) return <ConsoleBlockSkeleton lines={4} label="读取 MCP 配置" />;
  if (cfgQ.isError && !cfgQ.data) return <p role="alert" className="text-sm text-destructive">无法读取 MCP 配置：{axiosErrorDetail(cfgQ.error)}</p>;
  if (!cfgQ.data?.fields?.some((field) => field.name === "mcp_servers")
    || !cfgQ.data?.fields?.some((field) => field.name === "llm_mcp_http_allowlist")) {
    return <p className="text-sm text-muted-foreground">当前 Bot 未提供完整的 MCP 配置字段</p>;
  }

  return (
    <section className="space-y-3 rounded-[var(--radius-control,8px)] border border-[var(--foundation-panel-edge)] p-3 max-[560px]:p-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <h3 className="text-sm font-medium">MCP 服务器</h3>
          <p className="text-xs leading-relaxed text-muted-foreground">
            管理外部工具源；已注册工具在「工具目录」查看
          </p>
          <McpStatusNote policy={policy} />
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            icon={Plus}
            onClick={() => {
              clearSaveFeedback();
              rowKeys.current.push(nextRowKey.current++);
              setExpanded(servers.length);
              setServers((prev) => [...prev, blankServer()]);
            }}
          >
            添加服务器
          </Button>
          <Button
            type="button"
            size="sm"
            icon={Save}
            iconMotion="scale"
            iconBusy={saveMut.isPending}
            disabled={!dirty || saveMut.isPending}
            onClick={() => saveMut.mutate({ servers, allowlist })}
          >
            {saveMut.isPending ? "保存中…" : "保存 MCP"}
          </Button>
        </div>
      </div>
      {saveFeedback ? (
        <ConfigApplicationFeedback message={saveFeedback.message} failed={saveFeedback.failed} />
      ) : null}
      {saveError ? <ConfigApplicationFeedback message={saveError.message} failed /> : null}

      {!servers.length ? (
        <p className="text-xs text-muted-foreground">尚未配置 MCP 服务器；可点「添加服务器」接入</p>
      ) : (
        <ul aria-label="已配置的 MCP 服务器" className="divide-y divide-[var(--surface-divider)] overflow-hidden rounded-[var(--radius-control,8px)] border border-[var(--foundation-panel-edge)]">
          {servers.map((server, index) => {
            const isOpen = expanded === index;
            const name = server.id.trim() || "新服务器";
            const local = server.transport === "stdio";
            const TransportIcon = local ? Terminal : Globe;
            const savedMatchesDraft = runtimeConfigById.get(server.id) === JSON.stringify(server);
            const session = savedMatchesDraft ? runtime?.sessions?.find((entry) => entry.id === server.id) : undefined;
            const hasError = savedMatchesDraft && runtime?.errors?.some((error) => error.server_id === server.id);
            const persistedEnabled = persistedById.get(server.id);
            const status = !server.enabled
              ? (persistedEnabled === false ? "已停用" : "待停用")
              : persistedEnabled === false ? "待启用"
                : hasError ? "注册异常" : session?.alive ? "连接在线" : session ? "连接离线" : null;
            return (
              <li key={rowKeys.current[index] ?? `mcp-${index}`}>
                <div className="flex min-w-0 items-center gap-1">
                  <button
                    type="button"
                    id={`mcp-toggle-${index}`}
                    aria-expanded={isOpen}
                    aria-controls={`mcp-edit-${index}`}
                    onClick={() => setExpanded(isOpen ? null : index)}
                    className="flex min-h-14 min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left hover:bg-pallas-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:gap-3"
                  >
                    <TransportIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="grid min-w-0 flex-1 gap-0.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-3">
                      <span className="truncate text-sm font-semibold" title={name}>{name}</span>
                      <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                        <span>{local ? "本地进程 · stdio" : "远程 · HTTP / SSE"}</span>
                        <span>{server.enabled_tools.length ? `指定 ${server.enabled_tools.length} 个工具` : "不限制工具名"}</span>
                        {status ? <span className={hasError ? "text-destructive" : undefined}>{status}</span> : null}
                      </span>
                    </span>
                    <ChevronDown className={`size-4 shrink-0 text-muted-foreground ${isOpen ? "rotate-180" : ""}`} aria-hidden />
                  </button>
                  {supportsServerToggle && <Switch aria-label={`启用服务器：${name}`}
                    checked={server.enabled} onCheckedChange={enabled => updateServer(index, { enabled })}
                    className="mr-3 shrink-0" />}
                </div>
                <div
                  id={`mcp-edit-${index}`}
                  aria-labelledby={`mcp-toggle-${index}`}
                  role="region"
                  hidden={!isOpen}
                  className="space-y-3 border-t border-t-[var(--surface-divider)] bg-pallas-muted/10 p-3"
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor={`mcp-id-${index}`}>服务器 ID</Label>
                      <Input
                        id={`mcp-id-${index}`}
                        value={server.id}
                        onChange={(e) => updateServer(index, { id: e.target.value })}
                        placeholder="prts"
                        className="font-mono text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`mcp-transport-${index}`}>连接方式</Label>
                      <Select
                        value={server.transport}
                        onValueChange={(value) =>
                          updateServer(index, { transport: value === "http" ? "http" : "stdio" })
                        }
                      >
                        <SelectTrigger id={`mcp-transport-${index}`} className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="stdio">stdio（本地进程）</SelectItem>
                          <SelectItem value="http">HTTP / SSE</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {server.transport === "stdio" ? (
                    <div className="space-y-1.5">
                      <Label htmlFor={`mcp-command-${index}`}>启动命令</Label>
                      <TagsInput
                        id={`mcp-command-${index}`}
                        value={server.command}
                        onChange={(command) => updateServer(index, { command })}
                        placeholder="逐段输入，按回车添加"
                        variant="stacked"
                      />
                      <p className="text-xs text-muted-foreground">启用并保存后 Bot 会在所在系统运行此命令；请只填写你信任的程序和参数</p>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <Label htmlFor={`mcp-url-${index}`}>服务地址</Label>
                      <Input
                        id={`mcp-url-${index}`}
                        value={server.url}
                        onChange={(e) => updateServer(index, { url: e.target.value })}
                        placeholder="http://127.0.0.1:8765/mcp"
                        className="font-mono text-sm"
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor={`mcp-tools-${index}`}>允许注册的工具名（可选）</Label>
                    <TagsInput
                      id={`mcp-tools-${index}`}
                      value={server.enabled_tools}
                      onChange={(enabled_tools) => updateServer(index, { enabled_tools })}
                      placeholder="输入工具名，按回车添加"
                      variant="stacked"
                    />
                    <p className="text-xs text-muted-foreground">留空表示不限工具名，仍需符合「调用规则」才可调用</p>
                  </div>
                  {isOpen && runtime?.server_probe_supported === true && (
                    <McpProbePanel
                      serverId={server.id}
                      transport={server.transport}
                      canProbe={Boolean(baseline && server.id.trim()) && !dirty && !saveMut.isPending && cfgQ.isSuccess && !cfgQ.isFetching}
                      enabledTools={server.enabled_tools}
                      onApplyTools={enabled_tools => updateServer(index, { enabled_tools })}
                    />
                  )}
                  <div className="flex justify-end border-t border-t-[var(--surface-divider)] pt-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      icon={Trash2}
                      onClick={() => {
                        clearSaveFeedback();
                        rowKeys.current.splice(index, 1);
                        setExpanded(null);
                        setServers((prev) => prev.filter((_, i) => i !== index));
                      }}
                    >
                      移除服务器
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div className="space-y-2 border-t border-t-[var(--surface-divider)] pt-3">
        <h4 className="text-sm font-medium">远程接入限制</h4>
        <Label htmlFor="mcp-http-allowlist">HTTP / SSE 允许地址前缀</Label>
        <Input
          id="mcp-http-allowlist"
          value={allowlist}
          onChange={(e) => {
            clearSaveFeedback();
            setAllowlist(e.target.value);
          }}
          placeholder="http://127.0.0.1:8765,http://10.0.0.2:9000"
          className="font-mono text-sm"
        />
        <p className="text-xs text-muted-foreground">只影响远程 MCP；用逗号分隔可信地址前缀；留空将拒绝所有 HTTP 或 SSE 连接</p>
      </div>

    </section>
  );
}
