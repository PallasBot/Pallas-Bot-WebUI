import ConfigHelpTrigger from "@/components/config/ConfigHelpTrigger";
import type { CommunityVersionCountData } from "@/api/pallasTypes";
import UsageShareBar from "@/components/ai/UsageShareBar";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import { mergeCommunityVersionRows } from "@/utils/versionDisplay";
import "./CommunityDeploymentVersions.css";

function versionDistribution(rows: readonly CommunityVersionCountData[]) {
  return mergeCommunityVersionRows(rows).map(({ version, count }) => ({ key: version, value: count }));
}

const formatInstallCount = (count: number) => `${count.toLocaleString()} 套`;

export default function CommunityDeploymentVersions({ rows = [], pending = false, unavailable = false }: {
  rows?: readonly CommunityVersionCountData[];
  pending?: boolean;
  unavailable?: boolean;
}) {
  return (
    <section className="min-w-0 space-y-3" aria-labelledby="community-deployment-versions">
      <div className="flex items-center gap-1.5">
        <h3 className="text-sm font-semibold" id="community-deployment-versions">在线版本分布</h3>
        <ConfigHelpTrigger title="版本统计口径">仅统计已上报的版本记录</ConfigHelpTrigger>
      </div>
      {pending ? (
        <ConsoleBlockSkeleton label="正在加载版本分布" />
      ) : unavailable ? (
        <p className="text-sm text-muted-foreground">社区统计暂不可用</p>
      ) : (
        <UsageShareBar
          rows={versionDistribution(rows)}
          labelFor={(version) => version || "未标注版本"}
          groupLabel="版本"
          totalLabel="计入版本分布"
          formatValue={formatInstallCount}
          emptyText="当前没有版本上报记录"
        />
      )}
    </section>
  );
}
