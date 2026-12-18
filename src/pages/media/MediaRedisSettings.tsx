import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/api/http";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { components } from "@/api/generated/pallasConsoleOpenapi";

type Endpoint = components["schemas"]["RedisEndpoint"];
type Snapshot = components["schemas"]["RedisSettingsSnapshot"];
type Probe = components["schemas"]["RedisProbeResult"];
const path = "/ai-extension/redis";
const key = ["media-redis-settings"];
const sources: Record<string,string> = {file:"AI 配置文件",environment:"环境变量覆盖",managed:"本机托管",unconfigured:"未配置",remote:"远端服务"};
const sourceNames: Record<string, string> = { ai_file: "AI .env", environment: "PALLAS_REDIS_URL", managed: "专用实例记录" };
const reasons: Record<string, string> = {
  redis_external_required: "尚未指定媒体 Redis；请配置独立连接",
  redis_package_unavailable: "当前平台需配置外部 Redis",
  redis_config_invalid: "媒体 Redis 配置无效，请检查 AI .env 的 REDIS_URL 或媒体环境变量",
  redis_connection_failed: "无法连接媒体 Redis，请检查地址、网络、认证及 TLS",
  redis_managed_recheck: "无法确认专用 Redis 的归属；请在部署端复检，不要接管或删除实例",
  redis_managed_restart: "专用 Redis 已停止；请按正常启动流程恢复媒体服务",
  redis_managed_create: "当前可安装专用 Redis；不会在此自动创建",
  redis_runtime_running: "请先停止接单，排空任务，再停止媒体 API 和所有 Worker",
  redis_runtime_unknown: "无法确认媒体服务已停止；请在部署端核对进程后重试",
  redis_recovery_pending: "存在未完成的安装配置恢复，请先复检或回退",
  redis_operation_busy: "已有安装或运行时操作正在执行，请稍后重读设置",
  redis_target_untrusted: "无法确认本机媒体目录，请在部署端维护",
  redis_special_connection: "该连接格式仅由部署端维护",
  redis_target_forbidden: "只允许本机回环地址或部署端明确授权的 IP",
  redis_tasks_pending: "仍有在途任务，请先排空旧队列",
  redis_clients_active: "旧库还有连接，请先停止媒体服务和队列生产者",
  redis_gpu_lock_active: "媒体推理仍占用 GPU，请先排空任务",
  redis_drain_unknown: "无法确认旧库已排空，请在部署端核对后重试",
  redis_write_recheck: "写入未能确认，请重新读取设置并核对文件",
};
function display(value?: Endpoint|null) {
  if (value?.scheme === "unix") return "Unix 套接字";
  if (!value || !["redis","rediss"].includes(value.scheme) || !value.host || !/^[a-zA-Z0-9_.:\[\]-]+$/.test(value.host)) return "未确认";
  return [value.scheme, value.host + (value.port == null ? "" : ":" + value.port), "库 " + (value.db ?? "未知"), value.has_auth ? "已配置认证" : "未配置认证"].join(" · ");
}
function status(value?: boolean|null) { return value === true ? "通过" : value === false ? "未通过" : "待确认"; }
function code(error: unknown) { return isAxiosError(error) ? error.response?.status : undefined; }
function safeErrorCode(error: unknown): string {
  const value = isAxiosError(error) ? error.response?.data?.detail?.code : null;
  return typeof value === "string" && Object.hasOwn(reasons, value) ? value : "";
}
function unwrap<T>(body:{ok?:boolean;data?:T}):T {
  if (!body?.ok || !body.data) throw new Error("Redis 设置不可用");
  return body.data;
}

export default function MediaRedisSettings({onRecheck,rechecking}: {onRecheck:()=>void;rechecking:boolean}) {
  const qc = useQueryClient();
  const query = useQuery({queryKey:key,queryFn:async () => unwrap<Snapshot>((await http.get(path)).data),retry:false});
  const data = query.data;
  const [editing, edit] = useState(false);
  const [url, setUrl] = useState("");
  const [tested, setTested] = useState<(Probe & {revision:string})|null>(null);
  const [confirmed, confirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const writable = data?.editable === true && !!data.revision && !query.isError;
  const testedCurrent = !!tested?.ok && tested.revision === data?.revision;
  function reset() { edit(false); setUrl(""); setTested(null); confirm(false); }
  useEffect(() => {
    if (!writable) reset();
  }, [writable]);
  useEffect(() => {
    if (!rechecking) void qc.invalidateQueries({ queryKey: key });
  }, [qc, rechecking]);

  async function operate(action: "current"|"candidate"|"save") {
    if (!data || busy || (action !== "current" && !writable)) return;
    if (action === "save" && (!testedCurrent || !confirmed)) return;
    const revision = data.revision;
    setBusy(true); setMessage("");
    if (action !== "save") { setTested(null); confirm(false); }
    try {
      if (action === "save") {
        const snapshot = unwrap<Snapshot>((await http.put(path,{url,revision,confirmed:true})).data);
        reset();
        qc.setQueryData(key,snapshot);
        setMessage(snapshot.restart_required ? "连接已保存；媒体服务未自动启动，请启动后复检任务队列" : "连接已保存；请复检任务队列");
        await Promise.all([qc.invalidateQueries({queryKey:key}),qc.invalidateQueries({queryKey:["media-readiness"]})]);
      } else {
        const result = unwrap<Probe>((await http.post(path+"/test", action === "candidate" ? {url,revision} : {})).data);
        if (action === "candidate") setTested({...result,revision});
        setMessage(result.ok ? "连接测试通过：" + display(result.endpoint) : "连接测试未通过；请检查地址、部署授权和认证设置");
      }
    } catch (error) {
      const httpCode = code(error);
      setMessage(reasons[safeErrorCode(error)] || (httpCode === 409 ? "设置或运行状态已变化，请重读后再确认" : httpCode === 403 ? "没有执行此操作的权限" : httpCode === 429 ? "测试过于频繁，请稍后再试" : "操作未完成；请核对部署配置"));
      if (httpCode === 409) {reset(); await query.refetch();}
    } finally {setBusy(false);}
  }
  return <section id="media-redis" tabIndex={-1} aria-labelledby="media-redis-title" className="scroll-mt-24 space-y-3 rounded-lg border p-3">
    <h3 id="media-redis-title" className="font-semibold">任务队列 · Redis</h3>
    <p className="text-sm text-muted-foreground">媒体服务使用独立连接，Bot 通用 Redis 不受影响</p>
    {query.isLoading ? <p role="status">正在读取设置…</p> : null}
    {query.isError ? <p role="status">{[404,405].includes(code(query.error) ?? 0) ? "当前 Bot 不支持此设置；请同步升级，或在部署端手工核对 AI 的 Redis 配置" : "暂时无法读取 Redis 设置"}</p> : null}
    {data && !query.isError ? <>
      <div className="space-y-1 break-words text-sm"><div>来源：{sources[data.source] || "待确认"}</div><div>地址：{display(data.endpoint)}</div><div>连接：{status(data.connection_ok)}；消费者：{status(data.consumers_ok)}</div></div>
      {data.conflict_sources?.length ? <p className="text-sm">连接配置不一致：{data.conflict_sources.map(source => sourceNames[source] ?? "部署配置").join(" 与 ")}。请在部署端统一后复检。</p>
        : !writable ? <p className="text-sm">{reasons[data.readonly_reason ?? ""] || (data.source === "remote" ? "请在远程部署端管理连接" : data.source === "managed" ? "此连接由本机托管，不可在此更换" : data.source === "environment" ? "环境变量覆盖配置，请在部署端维护" : "当前不可更换；请在部署端检查运行状态")}</p>
        : reasons[data.reason_code] ? <p className="text-sm">{reasons[data.reason_code]}</p> : null}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {data.endpoint && !editing && data.source !== "remote" && data.endpoint.scheme !== "unix" && data.readonly_reason !== "redis_special_connection" && !data.conflict_sources?.length ? <Button variant="outline" disabled={busy} onClick={() => void operate("current")}>测试连接</Button> : null}
        <Button variant="outline" disabled={busy || rechecking} onClick={onRecheck}>复检任务队列</Button>
        {writable && !editing ? <Button variant="outline" disabled={busy} onClick={() => {reset(); setMessage(""); edit(true);}}>更换连接</Button> : null}
      </div>
      {editing && writable ? <div className="space-y-2">
        <label htmlFor="media-redis-url" className="text-sm">完整 Redis URL</label>
        <Input id="media-redis-url" type="password" autoComplete="off" spellCheck={false} value={url} disabled={busy} onChange={e => {setUrl(e.target.value); setTested(null); confirm(false); setMessage("");}} />
        <p role="status" className="text-sm">{message}</p>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button variant="outline" disabled={!url.trim() || busy} onClick={() => void operate("candidate")}>测试候选连接</Button>
          <Button variant="outline" disabled={busy} onClick={() => {reset(); setMessage("");}}>取消</Button>
          {testedCurrent && !confirmed ? <Button disabled={busy} onClick={() => confirm(true)}>检查保存影响</Button> : null}
        </div>
        {testedCurrent && confirmed ? <div className="space-y-2 rounded border p-2" role="group" aria-label="确认更换 Redis">
          <p>目标：{display(tested?.endpoint)}。仅更换 AI 媒体连接，不迁移旧队列；旧库积压需另行处理，不会自动启停服务</p>
          <Button disabled={busy} onClick={() => void operate("save")}>确认保存</Button>
        </div> : null}
      </div> : null}
    </> : null}
    {!editing || !writable ? <p role="status" className="text-sm">{message}</p> : null}
  </section>;
}
