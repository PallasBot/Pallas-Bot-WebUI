import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

function source(path: string) {
  return readFileSync(resolve(process.cwd(), path), "utf8");
}

describe("状态标签第三批迁移", () => {
  it("插件只用开关表达启停，保留加载异常徽标", () => {
    const catalogCard = source("src/components/PluginCatalogCard.tsx");

    expect(catalogCard).toContain('import { Badge } from "@/components/ui/badge";');
    expect(catalogCard).toContain("checked={!globallyDisabled}");
    expect(catalogCard).not.toContain(">已禁用</Badge>");
    expect(catalogCard).toContain('<Badge variant="warn" size="compact" title={loadWhere}>');
  });

  it("将数据库健康交给共享 Badge", () => {
    const database = source("src/pages/DatabasePage.tsx");

    expect(database).toContain('import { Badge, type BadgeProps } from "@/components/ui/badge";');
    expect(database).toContain('<Badge variant={healthBadgeVariant(health.status)}');
  });
});
