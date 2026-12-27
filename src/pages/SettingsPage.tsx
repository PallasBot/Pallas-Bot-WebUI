import { isInboundFilterField } from "@/config/inboundFilterFields";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import ConfigHelpTrigger from "@/components/config/ConfigHelpTrigger";
import PageMasthead from "@/components/PageMasthead";
import PluginConfigWorkspace from "@/components/PluginConfigWorkspace";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import "@/styles/management-pages.css";

const related = Object.entries({
  "/inbound-filter": "入站过滤与屏蔽词",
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

export default function SettingsPage() {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  const field = params.get("field");
  if (params.get("section") === "message_scrub" || (field && isInboundFilterField(field))) {
    const target = field ? `?field=${encodeURIComponent(field)}` : "";
    return <Navigate to={`/inbound-filter${target}`} replace />;
  }
  return <div className="management-page page-viewport">
    <PageMasthead title={<span className="inline-flex items-center gap-1.5">基础配置<ConfigHelpTrigger title="配置保存与启动参数">仅保存修改项；启动参数和数据库连接在 <code>config/pallas.toml</code> 中修改，重启 Bot 后生效</ConfigHelpTrigger></span>} actions={<RelatedPages />} />
    <div className="page-viewport__body settings-config">
      <PluginConfigWorkspace pluginName="pb_core" compact
        shouldBlockNavigation={({ nextLocation }) => nextLocation.pathname !== "/settings"} />
    </div>
  </div>;
}
