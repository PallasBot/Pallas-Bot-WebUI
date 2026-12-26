import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { searchConfigFields, searchPages } from "@/config/globalSearch";
import { useConfigSearchIndex } from "@/hooks/useConfigSearchIndex";

export default function GlobalConfigSearchResults({ query }: { query: string }) {
  const index = useConfigSearchIndex(Boolean(query.trim()));
  if (!query.trim()) return null;
  const config = searchConfigFields(index.data ?? undefined, query, "pb_core");
  const pages = searchPages(query).filter(item => item.to !== "/settings");
  const partial = index.data?.complete === false;
  return <section className="mb-4 space-y-3 min-w-0" aria-label="其他配置与页面">
    {pages.length > 0 && <div className="space-y-1">
      <h3 className="text-xs font-medium text-muted-foreground">页面 · {pages.length}</h3>
      <div className="divide-y divide-pallas-border rounded-lg border border-pallas-border bg-card">
        {pages.map(item => <Link key={item.to} to={item.to} className="flex min-w-0 items-center gap-2 px-3 py-2 text-sm">
          <item.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="flex-1 min-w-0 break-words">{item.label}</span>
          <ArrowUpRight className="size-4 shrink-0" aria-hidden />
        </Link>)}
      </div>
    </div>}
    {config.length > 0 && <div className="space-y-1">
      <h3 className="text-xs font-medium text-muted-foreground">其他配置 · {config.length}</h3>
      <div className="divide-y divide-pallas-border rounded-lg border border-pallas-border bg-card max-h-72 overflow-y-auto">
        {config.slice(0, 80).map(item => <Link key={`${item.source}:${item.name}`} to={item.to} className="flex min-w-0 items-center gap-2 px-3 py-2">
          <span className="flex-1 min-w-0"><span className="block text-sm break-words">{item.label}</span><span className="block text-xs text-muted-foreground break-words">{item.location}</span></span>
          <ArrowUpRight className="size-4 shrink-0" aria-hidden />
        </Link>)}
      </div>
      {config.length > 80 && <p className="text-xs text-muted-foreground">仅显示前 80 项，输入更具体的关键词</p>}
    </div>}
    {(index.isPending || index.isError || index.data === null || partial) && <p role="status" className="text-xs text-muted-foreground">
      {index.isPending ? "正在读取其他配置…" : index.isError ? "全局配置索引暂不可用，仍可搜索本页和页面" : index.data === null ? "当前 Bot 未提供全局配置索引，仍可搜索本页和页面" : "部分插件配置暂未纳入索引"}
    </p>}
  </section>;
}
