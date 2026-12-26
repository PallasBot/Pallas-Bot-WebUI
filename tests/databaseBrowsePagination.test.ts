import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const databasePage = readFileSync(resolve(process.cwd(), "src/pages/DatabasePage.tsx"), "utf8");

describe("database table browser pagination", () => {
  it("uses the newly selected page size for its first reload", () => {
    expect(databasePage).toContain('queryKey: ["db-table-rows", browseTable, browseQuery, browsePage, prefs.tablePageSize]');
    expect(databasePage).toContain("offset: (browsePage - 1) * prefs.tablePageSize");
    expect(databasePage).toContain("limit: prefs.tablePageSize");
    expect(databasePage).toMatch(/onPageSizeChange=\{\(size\) => \{\s*prefs\.setTablePageSize\(size\);\s*setBrowsePage\(1\);/);
  });
});
