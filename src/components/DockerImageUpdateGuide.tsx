import { Copy, ExternalLink, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PALLAS_BOT_DOC } from "@/utils/pallasExternalLinks";
import { copyTextToClipboard } from "@/utils/clipboard";
import { pushConsoleToast } from "@/utils/consoleToast";

function Command({ label, command }: { label: string; command: string }) {
  return (
    <div className="update-page__docker-command">
      <span className="muted text-xs">{label}</span>
      <div className="update-page__docker-command-row">
        <code>{command}</code>
        <Button type="button" variant="outline" size="icon-sm" aria-label={`复制${label}`}
          onClick={async () => {
            const ok = await copyTextToClipboard(command);
            pushConsoleToast(ok ? "命令已复制" : "复制失败，请手动复制", ok ? "ok" : "err");
          }}>
          <Copy className="size-4" aria-hidden />
        </Button>
      </div>
    </div>
  );
}

const compose = "docker compose --env-file ./pallas-bot/config/compose.env";

export default function DockerImageUpdateGuide() {
  return (
    <section className="update-page__release-section update-page__docker-hint" aria-label="持久镜像更新">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="update-page__release-section-title">持久镜像更新</h3>
        <Button asChild variant="outline" size="sm">
          <a href={PALLAS_BOT_DOC.dockerDeployment} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-3.5" aria-hidden /> 部署文档
          </a>
        </Button>
      </div>
      <p className="muted text-sm">在宿主机部署目录（与 docker-compose.yml 同级）执行；控制台不操作宿主机</p>
      <p className="muted text-sm">推荐使用宿主机更新脚本；随对应快速开始模板提供，旧部署按文档获取；尚未提供时使用手动 Compose 更新</p>
      <Tabs defaultValue="unix">
        <TabsList className="ui-tabs-list--compact update-page__docker-platform-tabs" aria-label="宿主机平台">
          <TabsTrigger value="unix">Linux / macOS</TabsTrigger>
          <TabsTrigger value="windows">Windows</TabsTrigger>
        </TabsList>
        <TabsContent value="unix">
          <Command label="立即更新" command="bash update.sh" />
          <Command label="安装定时更新（默认每天 04:00）" command="bash update.sh --install-auto" />
        </TabsContent>
        <TabsContent value="windows">
          <Command label="PowerShell 立即更新" command=".\update.ps1" />
          <Command label="PowerShell 安装定时更新（默认每天 04:00）" command=".\update.ps1 -InstallAuto" />
        </TabsContent>
      </Tabs>
      <p className="muted text-sm">定时更新需宿主机开机、Docker 运行；Windows 需保持当前用户登录和 Docker Desktop 启动</p>
      <p className="muted text-sm">固定镜像 tag 或 digest 时，先修改 <code>compose.env</code> 中的 <code>PALLAS_BOT_IMAGE</code>；脚本不会跨 tag 升级</p>
      <p className="muted text-sm">更新前确认数据库与业务数据备份可恢复；重建会清除容器内覆盖更新，正确挂载数据与配置卷后才能保留数据</p>
      <details className="update-page__release-fold update-page__docker-manual">
        <summary className="update-page__release-fold-summary">
          <ChevronRight className="update-page__release-fold-chevron" aria-hidden strokeWidth={2} />
          手动 Compose 更新
        </summary>
        <Command label="拉取镜像" command={`${compose} pull pallasbot`} />
        <Command label="重建服务" command={`${compose} up -d`} />
        <Command label="检查状态（确认健康）" command={`${compose} ps`} />
      </details>
    </section>
  );
}
