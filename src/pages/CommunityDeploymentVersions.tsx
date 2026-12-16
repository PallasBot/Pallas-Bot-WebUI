import type { CommunityVersionCountData } from "@/api/pallasTypes";
import UsageShareBar from "@/components/ai/UsageShareBar";
import PendingValue from "@/components/PendingValue";
import "./CommunityDeploymentVersions.css";

function versionDistribution(rows: readonly CommunityVersionCountData[]) {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (!Number.isFinite(row.count) || row.count <= 0) continue;
    const key = typeof row.version === "string" ? row.version.trim() : "";
    counts.set(key, (counts.get(key) ?? 0) + row.count);
  }
  return Array.from(counts, ([key, value]) => ({ key, value }));
}

const formatInstallCount = (count: number) => `${count.toLocaleString()} 套`;

export default function CommunityDeploymentVersions({ rows = [], pending = false, unavailable = false }: {
  rows?: readonly CommunityVersionCountData[];
  pending?: boolean;
  unavailable?: boolean;
}) {
  return (
    <section className="min-w-0 space-y-3 rounded-pallas-md border p-3 sm:px-4" aria-labelledby="community-deployment-versions">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold" id="community-deployment-versions">在线版本分布</h3>
        <p className="text-xs leading-relaxed text-muted-foreground">占比以已上报的版本记录为准，不代表所有在线安装的版本构成。</p>
      </div>
      {pending ? (
        <div className="text-sm text-muted-foreground"><PendingValue pending /></div>
      ) : unavailable ? (
        <p className="text-sm text-muted-foreground">社区统计暂不可用。</p>
      ) : (
        <UsageShareBar
          rows={versionDistribution(rows)}
          labelFor={(version) => version || "未标注版本"}
          groupLabel="版本"
          totalLabel="计入版本分布"
          formatValue={formatInstallCount}
          emptyText="当前没有版本上报记录。"
        />
      )}
    </section>
  );
}
