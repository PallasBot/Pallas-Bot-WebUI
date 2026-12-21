import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { fetchPluginConfig } from "@/api/console";
import PageMasthead from "@/components/PageMasthead";
import PluginConfigWorkspace from "@/components/PluginConfigWorkspace";
import StateBlock from "@/components/StateBlock";
import { ArrowUpRight, ChevronDown, Layers } from "lucide-react";
import "@/styles/management-pages.css";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import "@/styles/config-directory.css";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const sectionLabels = Object.entries({
  command_start: "命令前缀", ingress_fanout: "全员同响", ingress_dispatch: "消息处理与发送",
  corpus_federation: "共享接话库", message_scrub: "消息审查", mail: "邮件通知", control_plane: "多机协同",
});

const navItem = "flex min-h-9 items-center justify-between gap-1 rounded-md border border-transparent px-2 text-sm hover:bg-muted aria-[current=page]:border-[color-mix(in_srgb,var(--accent)_25%,transparent)] aria-[current=page]:bg-[var(--accent-soft)] aria-[current=page]:font-semibold";
const related = Object.entries({
  "/plugins/help": "帮助菜单", "/repeater?tab=config": "复读配置", "/friends-groups": "好友与群聊",
  "/plugins/request_handler": "申请处理", "/plugins": "插件与命令权限", "/logs": "日志级别",
  "/plugins/pb_webui": "控制台与更新", "/instances": "数据库实例",
});

function RelatedPages() {
  return <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button size="sm" variant="outline">相关页面<ChevronDown className="size-4" aria-hidden /></Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      {related.map(([path, label]) => <DropdownMenuItem key={path} asChild>
        <Link to={path}>{label}<ArrowUpRight aria-hidden className="ml-auto size-4" /></Link>
      </DropdownMenuItem>)}
    </DropdownMenuContent>
  </DropdownMenu>;
}

function SettingsNavigation({ section, grouped, count }: { section: string; grouped: Map<string, string[]>; count: number }) {
  const navigate = useNavigate();
  const sections = sectionLabels.filter(([key]) => grouped.has(key));
  return <>
    <div className="config-directory__compact settings-select">
      <Select value={section || "all"} onValueChange={key => navigate(key === "all" ? "/settings" : `/settings?section=${key}`)}>
        <SelectTrigger aria-label="切换配置分区" className="w-full min-w-0 max-w-full"><SelectValue /></SelectTrigger>
        <SelectContent align="start">
          <SelectItem value="all">全部核心配置</SelectItem>
          {sections.map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
    <Card className="settings-directory config-directory__desktop min-w-0">
    <nav aria-label="基础配置分区" className="grid gap-3">
      <h2 className="flex items-center gap-2 px-2 text-sm font-semibold"><Layers className="size-4" aria-hidden />配置分区</h2>
      <Link to="/settings" aria-current={!section ? "page" : undefined} className={navItem}>全部核心配置<span className="text-xs tabular-nums text-muted-foreground">{count}</span></Link>
      <div className="space-y-1 border-t border-[var(--surface-divider)] pt-2">
        {sections.map(([key, label]) =>
          <Link key={key} to={`/settings?section=${key}`} aria-current={section === key ? "page" : undefined} className={navItem}>
            {label}<span className="text-xs font-normal tabular-nums text-muted-foreground">{grouped.get(key)?.length}</span>
          </Link>)}
      </div>
    </nav>
    </Card>
  </>;
}

export default function SettingsPage() {
  const [params] = useSearchParams();
  const config = useQuery({ queryKey: ["plugin-config", "pb_core"], queryFn: () => fetchPluginConfig("pb_core") });
  const groups = config.data?.field_groups ?? [];
  const fields = config.data?.fields ?? [];
  const grouped = new Map<string, string[]>();
  for (const group of groups) {
    const section = group.id.split("__")[0];
    const names = group.field_names.filter(name => fields.some(f => f.name === name));
    if (names.length) grouped.set(section, [...(grouped.get(section) ?? []), ...names]);
  }
  const section = params.get("section") ?? "";
  const selected = grouped.get(section);
  return <div className="management-page page-viewport">
    <PageMasthead title="基础配置" actions={<RelatedPages />} />
    <div className="page-viewport__body">
      <StateBlock loading={config.isLoading} error={config.error}>
        <div className="config-directory-layout grid min-w-0 items-start gap-3">
          <SettingsNavigation key={section} section={selected ? section : ""} grouped={grouped} count={fields.length} />
          <div className="settings-config min-w-0 space-y-3">
            {section && !selected && <p role="status">该分区当前不可用，已显示全部核心配置</p>}
            <PluginConfigWorkspace key={section} pluginName="pb_core" compact includeFields={selected}
              shouldBlockNavigation={({ nextLocation }) => nextLocation.pathname !== "/settings"
                || (new URLSearchParams(nextLocation.search).get("section") ?? "") !== section} />
            <p className="text-xs leading-relaxed text-muted-foreground">仅保存修改项 · 启动参数和数据库连接在 <code>config/pallas.toml</code> 中修改，重启 Bot 后生效</p>
          </div>
        </div>
      </StateBlock>
    </div>
  </div>;
}
