import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

describe("plugin catalog version style", () => {
  it("uses plain version metadata rather than a generic Badge", () => {
    const source = readFileSync(resolve(process.cwd(), "src/components/PluginCatalogCard.tsx"), "utf8");

    expect(source).toContain('className="plugin-manage-row__tag" title={versionLabel}');
    expect(source).not.toContain('<Badge variant="outline" size="compact" title={versionLabel}>');
  });
});
