import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const databasePage = readFileSync(resolve(process.cwd(), "src/pages/DatabasePage.tsx"), "utf8");
const blacklistPage = readFileSync(resolve(process.cwd(), "src/pages/BlacklistPage.tsx"), "utf8");
const pallasTypes = readFileSync(resolve(process.cwd(), "src/api/pallasTypes.ts"), "utf8");

describe("blacklist audit and database browse display", () => {
  it("renders the existing operator and time fields", () => {
    expect(pallasTypes).toContain("banned_by?: string;");
    expect(pallasTypes).toContain("banned_at?: number;");
    expect(blacklistPage).toContain("operatorLabel(info?.operator ?? row.operator)");
    expect(blacklistPage).toContain("<BlacklistTime value={info?.created_at ?? row.time}");
    expect(databasePage).toContain('if (table === "blacklist_audit") return "黑名单审计"');
    expect(databasePage).toContain('to="/blacklist"');
    expect(databasePage).not.toContain("<th>最近操作</th>");
    expect(databasePage).toContain('table.name !== "blacklist_audit" && table.browseable === true');
    expect(databasePage).not.toContain("BLACKLIST_AUDIT_COLUMN_LABELS");
    expect(databasePage).toContain("formatBrowseCell(r[col])");
  });
});
