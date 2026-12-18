import { useEffect, useRef, useState } from "react";
import { Cable, Check, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { mcpProbeErrorMessage, mcpProbeRequestError, probeMcpServer, type McpProbeResult } from "@/api/mcpProbeApi";

export default function McpProbePanel({ serverId, transport, canProbe, enabledTools, onApplyTools }: {
  serverId: string;
  transport: "stdio" | "http";
  /** Only saved, unchanged configuration may be probed. */
  canProbe: boolean;
  enabledTools: readonly string[];
  onApplyTools: (names: string[]) => void;
}) {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<McpProbeResult | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const request = useRef<AbortController | null>(null);
  const inFlight = useRef<symbol | null>(null);
  const latest = useRef({ serverId, transport, canProbe });
  latest.current = { serverId, transport, canProbe };
  const { confirm, confirmDialog } = useConsoleConfirm();

  useEffect(() => {
    setPending(false);
    setResult(null);
    setError("");
    setSelected(new Set());
    return () => {
      request.current?.abort();
      request.current = null;
      inFlight.current = null;
    };
  }, [serverId, transport, canProbe]);

  const start = async () => {
    if (!canProbe || inFlight.current) return;
    const operation = Symbol();
    inFlight.current = operation;
    try {
      if (transport === "stdio") {
        const accepted = await confirm({
          title: "测试本地 MCP 服务器",
          subtitle: "将在 Bot 所在系统临时启动已保存的服务器命令，仅发现工具",
          warnings: ["启动命令可能执行程序自身的行为；仅测试你信任的程序"],
          confirmLabel: "确认连接测试",
        });
        if (!accepted) return;
      }
      if (inFlight.current !== operation || !latest.current.canProbe || latest.current.serverId !== serverId || latest.current.transport !== transport) return;
      const controller = new AbortController();
      request.current = controller;
      setPending(true);
      setResult(null);
      setError("");
      setSelected(new Set());
      try {
        const next = await probeMcpServer(serverId, transport === "stdio", controller.signal);
        if (request.current !== controller || controller.signal.aborted ||
          latest.current.serverId !== serverId || latest.current.transport !== transport || !latest.current.canProbe) return;
        if (next.ok && (next.transport === "sse" ? "http" : next.transport) !== transport) {
          setError("服务器配置已改变，请刷新后重试");
          return;
        }
        setResult(next);
        // Keep existing allowed names, including those absent from a limited discovery result.
        setSelected(new Set(enabledTools));
      } catch (e) {
        if (!controller.signal.aborted && request.current === controller) setError(mcpProbeRequestError(e));
      } finally {
        if (request.current === controller) {
          request.current = null;
          setPending(false);
        }
      }
    } finally {
      if (inFlight.current === operation) inFlight.current = null;
    }
  };
  const discovered = result?.ok ? result.tools : [];
  const unknownSelected = [...selected].filter(name => !discovered.some(tool => tool.name === name));
  const changed = selected.size !== new Set(enabledTools).size || enabledTools.some(name => !selected.has(name));

  return (
    <section className="space-y-2 rounded-pallas-md border border-[var(--foundation-panel-edge)] p-3" aria-label="MCP 连接测试与发现">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="flex items-center gap-1.5 text-sm font-semibold"><ListChecks className="size-4" aria-hidden />连接测试与工具发现</h4>
          <p className="text-xs text-muted-foreground">独立测试已保存配置，不调用工具，也不会改变启停状态</p>
        </div>
        <Button type="button" variant="outline" size="sm" icon={Cable} iconBusy={pending}
          disabled={!canProbe || pending} onClick={() => void start()}>
          {pending ? "测试中…" : "测试连接"}
        </Button>
      </div>
      {!canProbe && <p className="text-xs text-muted-foreground">保存或放弃当前草稿后可测试</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {result && !result.ok && <p role="alert" className="text-sm text-destructive">{mcpProbeErrorMessage(result.error_code)}</p>}
      {result?.ok && <div className="space-y-2">
        <div role="status" className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="success" size="compact">连接成功</Badge>
          <span>发现 {discovered.length} 个工具 · {Math.max(0, result.elapsed_ms)} 毫秒</span>
          {result.truncated && <Badge variant="warn" size="compact">结果已截断</Badge>}
        </div>
        {discovered.length ? <>
          <p className="text-xs text-muted-foreground">{enabledTools.length ? "保留现有白名单，可调整发现的工具" : "当前不限工具名；选择后可收窄为指定工具"}</p>
          <ul className="max-h-64 divide-y divide-[var(--surface-divider)] overflow-auto rounded-pallas-md border border-[var(--foundation-panel-edge)]">
            {discovered.map(tool => <li key={tool.name}>
              <label className="flex min-w-0 cursor-pointer items-center gap-2 px-3 py-2 text-sm">
                <Checkbox checked={selected.has(tool.name)} aria-label={tool.name} onCheckedChange={checked => {
                  setSelected(prev => {
                    const next = new Set(prev);
                    if (checked === true) next.add(tool.name); else next.delete(tool.name);
                    return next;
                  });
                }} />
                <span className="min-w-0 flex-1 break-all font-mono text-xs">{tool.name}</span>
                {tool.read_only_hint && <Badge variant="outline" size="compact" title="服务端声明，未经验证">只读提示</Badge>}
              </label>
            </li>)}
          </ul>
          {unknownSelected.length > 0 && <p className="text-xs text-muted-foreground">保留 {unknownSelected.length} 个本次未发现的已允许工具</p>}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <p className="text-xs text-muted-foreground">至少选择 1 项；不选择并不代表禁用全部</p>
            <Button type="button" size="sm" variant="outline" icon={Check} disabled={!canProbe || !selected.size || !changed}
              onClick={() => onApplyTools([...selected])}>采用所选工具</Button>
          </div>
        </> : <p className="text-sm text-muted-foreground">服务器没有返回可发现的工具</p>}
      </div>}
      {confirmDialog}
    </section>
  );
}
