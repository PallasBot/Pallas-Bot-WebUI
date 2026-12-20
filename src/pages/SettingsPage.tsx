import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { fetchPluginConfig } from "@/api/console";
import PageMasthead from "@/components/PageMasthead";
import PluginConfigWorkspace from "@/components/PluginConfigWorkspace";
import StateBlock from "@/components/StateBlock";

const areas = [
  { title: "通用行为", sections: { command_start: "命令前缀", ingress_fanout: "全员同响" },
    links: { "/plugins/help": "帮助菜单", "/repeater?tab=config": "复读配置" } },
  { title: "账号与群", sections: {}, links: { "/friends-groups": "好友与群聊", "/plugins/request_handler": "申请处理" } },
  { title: "消息处理", sections: { ingress_dispatch: "消息处理与发送", corpus_federation: "共享接话库" }, links: {} },
  { title: "安全与权限", sections: { message_scrub: "消息审查" }, links: { "/plugins": "插件与命令权限" } },
  { title: "运行与维护", sections: { mail: "邮件通知", control_plane: "多机协同" },
    links: { "/logs": "日志级别", "/plugins/pb_webui": "控制台与更新", "/instances": "数据库实例" } },
];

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
  return <div className="console-hub-page min-w-0 space-y-4">
    <PageMasthead title="基础配置" />
    <StateBlock loading={config.isLoading} error={config.error}>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label="基础配置分区" className="panel grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-1">
          <Link to="/settings" aria-current={!selected ? "page" : undefined}
            className="rounded px-2 py-1 text-sm aria-[current=page]:bg-muted">全部核心配置</Link>
          {areas.map(area => <div key={area.title}>
            <h2 className="mb-1 px-2 text-xs text-muted-foreground">{area.title}</h2>
            <div className="flex flex-wrap gap-1 lg:flex-col">
              {Object.entries(area.sections).map(([key, label]) => grouped.has(key) &&
                <Link key={key} to={`/settings?section=${key}`} aria-current={section === key ? "page" : undefined}
                  className="rounded px-2 py-1.5 text-sm hover:bg-muted aria-[current=page]:bg-muted">{label}</Link>)}
              {Object.entries(area.links).map(([path, label]) =>
                <Link key={path} className="rounded px-2 py-1.5 text-sm hover:bg-muted" to={path}>{label} ↗</Link>)}
            </div>
          </div>)}
        </nav>
        <div className="min-w-0 space-y-3">
          <p className="text-sm text-muted-foreground">仅保存改动项；启动参数和数据库连接在 config/pallas.toml 中修改，重启后生效</p>
          {section && !selected && <p role="status">该分区当前不可用，已显示全部核心配置</p>}
          <PluginConfigWorkspace key={section} pluginName="pb_core" compact includeFields={selected}
            shouldBlockNavigation={({ nextLocation }) => nextLocation.pathname !== "/settings"
              || (new URLSearchParams(nextLocation.search).get("section") ?? "") !== section} />
        </div>
      </div>
    </StateBlock>
  </div>;
}
