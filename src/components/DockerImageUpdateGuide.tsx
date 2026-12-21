import { ChevronRight, Copy, ExternalLink, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PALLAS_BOT_DOC, PALLAS_BOT_REPO } from "@/utils/pallasExternalLinks";
import { copyTextToClipboard } from "@/utils/clipboard";
import { pushConsoleToast } from "@/utils/consoleToast";

export const DOCKER_IMAGE_GUIDE_ID = "console-update-docker-image";

function Command({ label, command }: { label: string; command: string }) {
  return (
    <div className="update-page__docker-command">
      <span className="update-page__docker-command-label">{label}</span>
      <div className="update-page__docker-command-row">
        <code>{command}</code>
        <Button type="button" variant="outline" size="icon-sm" aria-label={`复制${label}命令`}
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
const scripts = {
  unix: { file: "update.sh", update: "bash update.sh", schedule: "bash update.sh --install-auto" },
  windows: { file: "update.ps1", update: ".\\update.ps1", schedule: ".\\update.ps1 -InstallAuto" },
};

export default function DockerImageUpdateGuide() {
  return (
    <section id={DOCKER_IMAGE_GUIDE_ID} tabIndex={-1} className="update-page__docker-hint" aria-labelledby="update-docker-image-title">
      <header className="update-page__docker-heading">
        <div className="min-w-0">
          <h3 id="update-docker-image-title" className="update-page__release-section-title">
            <Terminal className="size-4 shrink-0" aria-hidden /> 宿主机镜像更新
          </h3>
          <p className="muted">在宿主机的 Compose 部署目录执行，拉取镜像并重建容器</p>
        </div>
        <Button asChild variant="outline" size="sm">
          <a href={PALLAS_BOT_DOC.dockerDeployment} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-3.5" aria-hidden /> 部署文档
          </a>
        </Button>
      </header>
      <Tabs defaultValue="unix">
        <TabsList className="ui-tabs-list--compact update-page__docker-platform-tabs" aria-label="宿主机平台">
          <TabsTrigger value="unix">Linux / macOS</TabsTrigger>
          <TabsTrigger value="windows">Windows</TabsTrigger>
        </TabsList>
        {Object.entries(scripts).map(([platform, script]) => (
          <TabsContent key={platform} value={platform} className="update-page__docker-script-panel">
            <div className="update-page__docker-command-grid">
              <Command label="立即更新" command={script.update} />
              <Command label="启用定时更新（默认每天 04:00）" command={script.schedule} />
            </div>
            <p className="muted">
              快速开始自带脚本；旧部署可<a
                href={`${PALLAS_BOT_REPO}/blob/main/deploy/docker/${script.file}`}
                className="update-page__link" target="_blank" rel="noopener noreferrer"
              >获取官方 {script.file}</a>
            </p>
          </TabsContent>
        ))}
      </Tabs>
      <aside className="update-page__docker-notes muted">
        <p>固定镜像标签或摘要时，不会自动切到下一版本</p>
        <p>重建前确认数据与配置已挂载、备份可恢复；定时更新需要宿主机和 Docker 运行，Windows 还需保持登录</p>
      </aside>
      <details className="update-page__release-fold update-page__docker-manual">
        <summary className="update-page__release-fold-summary">
          <ChevronRight className="update-page__release-fold-chevron" aria-hidden strokeWidth={2} />
          手动 Compose 更新
        </summary>
        <div className="update-page__docker-command-grid">
          <Command label="拉取镜像" command={`${compose} pull pallasbot`} />
          <Command label="重建服务" command={`${compose} up -d`} />
          <Command label="检查容器状态" command={`${compose} ps`} />
        </div>
      </details>
    </section>
  );
}
