import { useState } from "react";
import { Download, Package, Trash2 } from "lucide-react";
import type { MediaAssetsStatus } from "@/api/console";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type AssetProps = {
  data?: MediaAssetsStatus;
  busy: boolean;
  onDownload: (keys?: string[]) => void;
  onDelete: (keys: string[]) => void;
};

export default function MediaAssetList({ data, busy, onDownload, onDelete }: AssetProps) {
  const [query, setQuery] = useState("");
  const [pendingOnly, setPendingOnly] = useState(false);
  const entries = Object.entries(data?.assets ?? {});
  const pending = entries.filter(([, asset]) => asset.ready !== true);
  const needle = query.trim().toLowerCase();
  const visible = (pendingOnly ? pending : entries).filter(([key, asset]) =>
    [key, asset.path].some((value) => value?.toLowerCase().includes(needle)),
  );
  const unreachable = data?.hints?.includes("ai_unreachable");
  return (
    <section className="media-library" aria-label="资产清单">
      <div className="media-library__bar">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {unreachable ? <Badge variant="danger" size="compact">媒体服务无法连接</Badge>
            : data?.all_media_assets_ready === false ? <Badge variant="warn" size="compact">素材未就绪</Badge>
            : <span>{data?.all_media_assets_ready ? "全部就绪" : "素材状态未知"}</span>}
          {data?.deploy_mode && <span className="text-muted-foreground">部署方式 · {data.deploy_mode}</span>}
          {data?.download_allowed === false && <span>当前环境不可下载</span>}
          {data?.delete_allowed === false && <span>当前环境不可删除</span>}
        </div>
        <Button size="sm" icon={Download} disabled={busy || !data?.download_allowed} onClick={() => onDownload(undefined)}>下载全部</Button>
      </div>
      <div className="media-library__bar">
        <div className="flex flex-wrap gap-1" role="group" aria-label="资产状态">
          <Button size="sm" variant={pendingOnly ? "ghost" : "secondary"} aria-pressed={!pendingOnly} onClick={() => setPendingOnly(false)}>全部 {entries.length}</Button>
          <Button size="sm" variant={pendingOnly ? "secondary" : "ghost"} aria-pressed={pendingOnly} onClick={() => setPendingOnly(true)}>未就绪及未知 {pending.length}</Button>
        </div>
        <Input type="search" className="sm:max-w-64" aria-label="搜索资产名称或路径" placeholder="搜索资产名称或路径" value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      <ul>
        {visible.map(([key, asset]) => (
          <li key={key} className="media-library__row">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                <Package className="size-4 text-muted-foreground" aria-hidden />
                <span>{key}</span>
                <Badge size="compact" variant={asset.ready === true ? "success" : asset.ready === false ? "warn" : "secondary"}>
                  {asset.ready === true ? "就绪" : asset.ready === false ? "未就绪" : "状态未知"}
                </Badge>
              </div>
              {asset.path && <p className="font-mono text-xs text-muted-foreground">{asset.path}</p>}
            </div>
            <div className="flex flex-wrap gap-1">
              <Button size="sm" variant="outline" icon={Download} disabled={busy || !data?.download_allowed} onClick={() => onDownload([key])}>下载</Button>
              <Button size="sm" variant="ghost" icon={Trash2} disabled={busy || !asset.ready || data?.delete_allowed === false} onClick={() => onDelete([key])}>删除</Button>
            </div>
          </li>
        ))}
      </ul>
      {!visible.length && <p className="py-6 text-center text-sm text-muted-foreground" role="status">{entries.length ? "没有匹配的资产" : "暂无已配置的媒体资产"}</p>}
    </section>
  );
}
