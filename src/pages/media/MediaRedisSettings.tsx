import { useState } from "react";
import { isAxiosError } from "axios";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/api/http";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Endpoint = {scheme:string; host?:string|null; port?:number|null; db?:number|null; has_auth?:boolean};
type Snapshot = {source:string; conflict_sources?:string[]; editable:boolean; readonly_reason?:string|null; endpoint?:Endpoint|null; revision:string; connection_ok?:boolean|null; consumers_ok?:boolean|null; running?:boolean|null; restart_required?:boolean};
type Probe = {ok:boolean; endpoint?:Endpoint|null};
const path = "/ai-extension/redis";
const key = ["media-redis-settings"];
const sources: Record<string,string> = {file:"AI 配置文件",environment:"环境变量覆盖",managed:"本机托管",unconfigured:"未配置",remote:"远端服务"};
function display(value?: Endpoint|null) {
  if (value?.scheme === "unix") return "Unix 套接字";
  if (!value || !["redis","rediss"].includes(value.scheme) || !value.host || !/^[a-zA-Z0-9_.:\[\]-]+$/.test(value.host)) return "未确认";
  return [value.scheme, value.host + (value.port == null ? "" : ":" + value.port), "库 " + (value.db ?? "未知"), value.has_auth ? "已配置认证" : "未配置认证"].join(" · ");
}
function status(value?: boolean|null) { return value === true ? "通过" : value === false ? "未通过" : "待确认"; }
function code(error: unknown) { return isAxiosError(error) ? error.response?.status : undefined; }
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
      setMessage(httpCode === 409 ? "设置或运行状态已变化，请重读后再确认" : httpCode === 403 ? "没有执行此操作的权限" : "操作未完成；请核对部署配置");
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
      {!writable ? <p className="text-sm">{data.conflict_sources?.length ? "配置来源冲突，请在部署端统一媒体 Redis 设置" : data.source === "remote" ? "请在远程部署端管理连接" : data.source === "managed" ? "此连接由本机托管，不可在此更换" : data.source === "environment" ? "环境变量覆盖配置，请在部署端维护" : "当前不可更换；如服务正在运行或有在途任务，请先排空并停止"}</p> : null}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {data.endpoint && !editing && data.source !== "remote" && !data.conflict_sources?.length ? <Button variant="outline" disabled={busy} onClick={() => void operate("current")}>测试连接</Button> : null}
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
