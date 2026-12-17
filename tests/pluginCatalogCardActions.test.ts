import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

function source(path: string) {
  return readFileSync(resolve(process.cwd(), path), "utf8");
}

describe("plugin catalog card actions", () => {
  const card = source("src/components/PluginCatalogCard.tsx");

  it("keeps the uninstall action inside the corner menu", () => {
    expect(card).toContain('aria-label={`更多操作「${title}」`}');
    expect(card).toContain("plugin.uninstallable && onUninstall");
    expect(card).toMatch(/<DropdownMenuContent[\s\S]+<DropdownMenuItem[^>]+onSelect=\{onUninstall\}/);
  });

  it("groups enable/disable and edit in the same row actions", () => {
    const actions = card.split('className="plugin-manage-row__actions"')[1]?.split('className="plugin-manage-row__menu-slot"')[0];
    expect(actions).toContain('onCheckedChange={(enabled) => void setPluginEnabled(enabled)}');
    expect(actions).toContain('onClick={onSelect}');
  });

  it("pairs the display name and module label in one title line", () => {
    const title = card.split('className="plugin-manage-row__name-line"')[1]?.split("</div>")[0];
    expect(title).toContain("{title}");
    expect(title).toContain('className="plugin-manage-row__module"');
  });

  it("disables the toggle for protected plugins", () => {
    expect(card).toContain("global_disable_protected");
    expect(card).toContain("不可禁用");
  });

  it("shows a missing dependency badge for community plugins", () => {
    expect(card).toContain("deps_missing");
    expect(card).toContain("修复依赖");
  });
});

describe("plugin store card update button", () => {
  const card = source("src/components/PluginStoreCard.tsx");

  it("shows an update action only when available, queued or in progress", () => {
    expect(card).toContain("updateDisabled");
    expect(card).toContain("showUpdate && (!updateDisabled || updateBusy || updateQueued)");
    expect(card).toContain("plugin-store-card__update-status");
  });
});
