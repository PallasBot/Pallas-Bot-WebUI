import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, Clock, Download, HardDrive, Link2, Tag } from "lucide-react";
import { fetchDataPacks, matchesPackConfig, submitPackAction, type DataPack, type PackAction } from "@/api/dataPacksApi";
import { axiosErrorDetail } from "@/api/http";
import { ConsoleMetaItem, ConsoleMetaRow } from "@/components/ConsoleMeta";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import PageFill from "@/components/layout/PageFill";
import PageMasthead from "@/components/PageMasthead";
import RefreshIconButton from "@/components/RefreshIconButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { pushConsoleToast } from "@/utils/consoleToast";
import { formatBackupBytes } from "@/utils/dbBackupFormat";
import { formatLocalDateTime } from "@/utils/localDateTime";

function packTime(seconds: number) {
  return seconds ? formatLocalDateTime(new Date(seconds * 1000), "minutes") : "未知";
}

function PackInfo({ pack }: { pack: DataPack }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <CardTitle className="min-w-0 [overflow-wrap:anywhere]">{pack.label}</CardTitle>
        <Badge variant={pack.installed ? "success" : "neutral"}>{pack.installed ? "已安装" : "未安装"}</Badge>
        {pack.running && <Badge variant="pending">更新中</Badge>}
        {!pack.enabled && <Badge variant="muted">已禁用</Badge>}
      </div>
      <ConsoleMetaRow>
        <ConsoleMetaItem icon={Link2} label="来源" showLabel>{pack.source}</ConsoleMetaItem>
        <ConsoleMetaItem icon={Tag} label="版本" showLabel>{pack.version || "—"}</ConsoleMetaItem>
        <ConsoleMetaItem icon={HardDrive} label="占用" showLabel>{formatBackupBytes(pack.size_bytes)}</ConsoleMetaItem>
        <ConsoleMetaItem icon={Clock} label="上次检查" showLabel>{packTime(pack.last_check)}</ConsoleMetaItem>
        <ConsoleMetaItem icon={CheckCircle2} label="上次成功" showLabel>{packTime(pack.last_success)}</ConsoleMetaItem>
      </ConsoleMetaRow>
      {pack.id === "prts" && <p className="text-xs text-muted-foreground">PRTS 共用同一份快照，更新范围由知识库设置决定</p>}
      {pack.error && <p className="text-sm text-destructive">上次更新失败{pack.installed && "，已保留旧版"} · {pack.error}</p>}
    </>
  );
}

type Draft = { enabled?: boolean; auto_update?: boolean; hours?: string };

function PackCard({ pack, busy, submit, error }: {
  error?: string;
  pack: DataPack;
  busy: boolean;
  submit: (action: PackAction) => void;
}) {
  const [draft, setDraft] = useState<Draft>({});
  const enabled = draft.enabled ?? pack.enabled;
  const automatic = draft.auto_update ?? pack.auto_update;
  const hours = draft.hours ?? String(pack.interval_hours);
  const interval = Number(hours);
  const valid = Number.isInteger(interval) && interval >= 1 && interval <= 720;
  const dirty = enabled !== pack.enabled || automatic !== pack.auto_update || interval !== pack.interval_hours;

  if (!dirty && Object.keys(draft).length) setDraft({});

  return (
    <Card className="flex min-w-0 flex-col gap-3 p-4 [overflow-wrap:anywhere]">
      <PackInfo pack={pack} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <span className="flex items-center gap-2">
          启用<Switch aria-label={pack.label + "启用"} checked={enabled} disabled={busy}
            onCheckedChange={value => setDraft({ ...draft, enabled: value })} />
        </span>
        <span className="flex items-center gap-2">
          自动更新<Switch aria-label={pack.label + "自动更新"} checked={automatic} disabled={busy}
            onCheckedChange={value => setDraft({ ...draft, auto_update: value })} />
        </span>
        <label className="flex items-center gap-2">
          间隔<Input className="w-24" type="number" min={1} max={720} step={1} value={hours}
            aria-label={pack.label + "更新间隔（小时）"} aria-invalid={!valid} disabled={busy}
            onChange={event => setDraft({ ...draft, hours: event.target.value })} />小时
        </label>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {dirty && <Badge variant="warn">未保存</Badge>}
          <Button disabled={busy || !valid || !dirty}
            onClick={() => submit({ config: { id: pack.id, enabled, auto_update: automatic, interval_hours: interval } })}>保存</Button>
          <Button variant="outline" disabled={busy || pack.running || !pack.enabled || !enabled}
            onClick={() => submit({ update: { id: pack.id } })}>立即更新</Button>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!valid && <p role="alert" className="text-sm text-destructive">更新间隔须为 1–720 的整数（小时）</p>}
    </Card>
  );
}

export default function DataPacksPage() {
  const query = useQuery({
    queryKey: ["data-packs"],
    queryFn: fetchDataPacks,
    refetchInterval: state => state.state.data?.packs.some(pack => pack.running) ? 2000 : false,
  });
  const action = useMutation({
    mutationFn: submitPackAction,
    onSuccess: async (_, request) => {
      const latest = await query.refetch();
      if ("update" in request) {
        pushConsoleToast("更新任务已提交", "ok");
        return;
      }
      if (!latest.isSuccess) return;
      if (!matchesPackConfig(latest.data, request.config)) {
        throw new Error("设置未生效，刷新后重试");
      }
      pushConsoleToast("设置已保存", "ok");
    },
  });
  const { data } = query;
  const target = action.variables && ("config" in action.variables ? action.variables.config : action.variables.update);
  const errorId = target && "id" in target ? target.id : undefined;
  const error = action.isError ? "操作失败 · " + axiosErrorDetail(action.error) : undefined;
  const busy = action.isPending;
  const canUpdate = data?.packs.some(pack => pack.enabled && !pack.running);
  return (
    <PageFill className="page-viewport">
      <PageMasthead title="数据包管理" responsiveActions actions={
        <>
          <RefreshIconButton busy={query.isFetching} onClick={() => query.refetch()} />
          <Button icon={Download} disabled={busy || !canUpdate} onClick={() => action.mutate({ update: {} })}>全部更新</Button>
        </>
      } />
      <div className="page-viewport__body [overflow-wrap:anywhere]">
        {query.isPending && <ConsoleBlockSkeleton lines={5} />}
        {query.isError && <p role="alert" className="text-sm text-destructive">数据包加载失败，点击刷新重试 · {axiosErrorDetail(query.error)}</p>}
        {error && !errorId && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {data && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <span className="flex items-center gap-2">
              全局自动更新<Switch aria-label="全局自动更新" checked={data.auto_update} disabled={busy}
                onCheckedChange={auto_update => action.mutate({ config: { auto_update } })} />
            </span>
            <p className="text-xs text-muted-foreground">自动更新需同时开启全局和单包开关，全部更新仅处理已启用的数据包，禁用后仍可读取本地数据</p>
          </div>
        )}
        {data?.packs.length === 0 && <p className="text-sm text-muted-foreground">暂无数据包</p>}
        {data?.packs.map(pack => (
          <PackCard key={pack.id} pack={pack} busy={busy} submit={action.mutate} error={errorId === pack.id ? error : undefined} />
        ))}
      </div>
    </PageFill>
  );
}
