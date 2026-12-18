import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const logsPage = readFileSync(resolve(process.cwd(), "src/pages/LogsPage.tsx"), "utf8");

describe("日志默认来源", () => {
  it("普通入口默认请求主进程，诊断和带查询词的入口搜索全部来源", () => {
    expect(logsPage).toContain('const [logSource, setLogSource] = useState(diagnostic || initialQuery ? "all" : "hub")');
  });
});
