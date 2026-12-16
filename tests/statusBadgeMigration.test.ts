import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

function source(path: string) {
  return readFileSync(resolve(process.cwd(), path), "utf8");
}

describe("状态标签第二批迁移", () => {
  it("将更新状态映射到共享的成功与警告语义", () => {
    const page = source("src/pages/UpdatePage.tsx");
    const styles = source("src/styles/update-page.css");

    expect(page).toContain('tone: "warn"');
    expect(page).toContain('tone: "success"');
    expect(styles).not.toContain(".update-page__status-pill--available {");
    expect(styles).not.toContain(".update-page__status-pill--current,");
  });

  it("治理保留状态徽标，备份只高亮任务状态，实例复用连接组件", () => {
    const governance = source("src/components/PluginGovernancePanel.tsx");
    const backups = source("src/pages/DatabaseBackupsPage.tsx");
    const instances = source("src/pages/InstancesPage.tsx");

    expect(governance).toContain('import { Badge } from "@/components/ui/badge";');
    expect(governance).toContain('<Badge variant="info" size="compact"');
    expect(backups).toContain('import { Badge } from "@/components/ui/badge";');
    expect(backups).toContain('status === "failed" ? "danger" : "pending"');
    expect(backups).toContain('text-muted-foreground">已收录</span>');
    expect(instances).toContain('import StatusTone from "@/components/StatusTone";');
    expect(instances).toContain('ok={isBotConnected(c.account)}');
  });
});
