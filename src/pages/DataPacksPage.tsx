import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, Clock, Download, HardDrive, Link2, RefreshCw, Tag } from "lucide-react";
import { fetchDataPacks, matchesPackConfig, submitPackAction, type DataPack, type PackAction } from "@/api/dataPacksApi";
import { axiosErrorDetail } from "@/api/http";
import { ConsoleMetaItem, ConsoleMetaRow } from "@/components/ConsoleMeta";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import PageFill from "@/components/layout/PageFill";
import PageMasthead from "@/components/PageMasthead";
import PluginConfigSaveButton from "@/components/PluginConfigSaveButton";
import RefreshIconButton from "@/components/RefreshIconButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { pushConsoleToast } from "@/utils/consoleToast";
import { formatBackupBytes } from "@/utils/dbBackupFormat";
import { formatLocalDateTime } from "@/utils/localDateTime";

const RUNNING_REFRESH_MS = 2000;
const IDLE_REFRESH_MS = 30_000;
const UPDATE_RECOVERY_MS = 20_000;

function packTime(seconds: number) {
  return seconds ? formatLocalDateTime(new Date(seconds * 1000), "minutes") : "—";
}

function PackInfo({ pack }: { pack: DataPack }) {
  const localPresent = pack.installed;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <CardTitle className="min-w-0 [overflow-wrap:anywhere]">{pack.label}</CardTitle>
        {pack.running ? <Badge variant="pending">更新中</Badge>
          : pack.error ? <Badge variant="danger">更新失败</Badge>
            : <Badge variant="neutral">{localPresent ? "本地已有" : "未安装"}</Badge>}
        {!pack.enabled && <Badge variant="muted">已禁用</Badge>}
      </div>
      <ConsoleMetaRow>
        <ConsoleMetaItem icon={Link2} label="来源">{pack.source}</ConsoleMetaItem>
      </ConsoleMetaRow>
      <ConsoleMetaRow>
        <ConsoleMetaItem icon={Tag} label="版本" showLabel>{pack.version || "—"}</ConsoleMetaItem>
        <ConsoleMetaItem icon={HardDrive} label="占用" showLabel>{formatBackupBytes(pack.size_bytes)}</ConsoleMetaItem>
      </ConsoleMetaRow>
      <ConsoleMetaRow>
        <ConsoleMetaItem icon={Clock} label="上次检查" showLabel>{packTime(pack.last_check)}</ConsoleMetaItem>
        <ConsoleMetaItem icon={CheckCircle2} label="上次成功" showLabel>{packTime(pack.last_success)}</ConsoleMetaItem>
      </ConsoleMetaRow>
      {pack.id === "prts" && <p className="text-xs text-muted-foreground">同步范围由知识库设置决定</p>}
      {pack.error && <p className="text-sm text-destructive">{pack.installed && "本地已有资料 · "}{pack.error}</p>}
    </div>
  );
}

type Draft = { enabled?: boolean; auto_update?: boolean; hours?: string };

function PackCard({ pack, busy, saving, saved, submittingUpdate, submit, error }: {
  error?: string;
  pack: DataPack;
  busy: boolean;
  saving: boolean;
  saved: boolean;
  submittingUpdate: boolean;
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

  const updating = pack.running || submittingUpdate;

  return (
    <Card className="flex min-w-0 flex-col gap-3 p-4 [overflow-wrap:anywhere]">
      <PackInfo pack={pack} />
      <div className="mt-auto flex min-w-0 flex-col gap-2 border-t border-border/60 pt-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-sm">
          <span className="flex items-center gap-2">
            启用<Switch aria-label={pack.label + "启用"} checked={enabled} disabled={busy}
              onCheckedChange={value => setDraft({ ...draft, enabled: value })} />
          </span>
          <span className="flex items-center gap-2">
            自动更新<Switch aria-label={pack.label + "自动更新"} checked={automatic} disabled={busy}
              onCheckedChange={value => setDraft({ ...draft, auto_update: value })} />
          </span>
          {dirty && <Badge className="ml-auto" variant="warn">未保存</Badge>}
        </div>
        <div className="console-control-row console-control-row--compact flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-sm">
            间隔<Input className="w-18 h-[var(--console-compact-row-height,36px)] min-h-[var(--console-compact-row-height,36px)]" type="number" min={1} max={720} step={1} value={hours}
              aria-label={pack.label + "更新间隔（小时）"} aria-invalid={!valid} disabled={busy}
              onChange={event => setDraft({ ...draft, hours: event.target.value })} />小时
          </label>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            <Button size="sm" variant="outline" icon={RefreshCw} iconBusy={updating} aria-busy={updating} disabled={busy || updating || !pack.enabled || !enabled}
              onClick={() => submit({ update: { id: pack.id } })}>立即更新</Button>
            <PluginConfigSaveButton variant={dirty ? "default" : "outline"} label="保存" saving={saving} saved={saved && !dirty} disabled={busy || !valid || !dirty}
              onClick={() => submit({ config: { id: pack.id, enabled, auto_update: automatic, interval_hours: interval } })} />
          </div>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {!valid && <p role="alert" className="text-sm text-destructive">更新间隔须为 1–720 的整数（小时）</p>}
      </div>
    </Card>
  );
}

export default function DataPacksPage() {
  const [savedId, setSavedId] = useState<string | null>(null);
  const [trackingUpdate, setTrackingUpdate] = useState(false);
  useEffect(() => {
    if (savedId === null) return;
    const timer = setTimeout(() => setSavedId(null), 900);
    return () => clearTimeout(timer);
  }, [savedId]);
  const query = useQuery({
    queryKey: ["data-packs"],
    queryFn: fetchDataPacks,
    // 状态接口会统计本地文件；空闲及连续错误时避免高频读取。
    refetchInterval: state => trackingUpdate || (state.state.status !== "error" && state.state.data?.packs.some(pack => pack.running)) ? RUNNING_REFRESH_MS : IDLE_REFRESH_MS,
    refetchOnWindowFocus: true,
  });
  useEffect(() => {
    if (trackingUpdate && query.isSuccess && !query.isFetching) setTrackingUpdate(false);
  }, [trackingUpdate, query.isSuccess, query.isFetching]);
  useEffect(() => {
    if (!trackingUpdate) return;
    const timer = setTimeout(() => setTrackingUpdate(false), UPDATE_RECOVERY_MS);
    return () => clearTimeout(timer);
  }, [trackingUpdate]);
  const action = useMutation({
    mutationFn: submitPackAction,
    onMutate: () => setSavedId(null),
    onSuccess: async (_, request) => {
      const latest = await query.refetch();
      if ("update" in request) {
        if (!latest.isSuccess) setTrackingUpdate(true);
        pushConsoleToast("更新任务已提交", "ok");
        return;
      }
      if (!latest.isSuccess) {
        throw new Error("保存请求已提交，暂无法确认设置是否生效，刷新后核对");
      }
      if (!matchesPackConfig(latest.data, request.config)) {
        throw new Error("设置未生效，刷新后重试");
      }
      if ("id" in request.config) setSavedId(request.config.id);
      pushConsoleToast("设置已保存", "ok");
    },
  });
  const { data } = query;
  const target = action.variables && ("config" in action.variables ? action.variables.config : action.variables.update);
  const errorId = target && "id" in target ? target.id : undefined;
  const configConfirmed = query.isSuccess && data !== undefined && action.variables && "config" in action.variables
    && matchesPackConfig(data, action.variables.config);
  // 重新读取确认生效后，撤销旧的未确认错误，不再要求用户重复保存。
  const error = action.isError && !configConfirmed ? "操作失败 · " + axiosErrorDetail(action.error) : undefined;
  const busy = action.isPending;
  const saving = busy && Boolean(action.variables && "config" in action.variables);
  const submittingUpdate = busy && Boolean(action.variables && "update" in action.variables);
  const canUpdate = data?.packs.some(pack => pack.enabled && !pack.running);
  const runningCount = data?.packs.filter(pack => pack.running).length ?? 0;
  const enabledCount = data?.packs.filter(pack => pack.enabled).length ?? 0;
  return (
    <PageFill className="page-viewport">
      <PageMasthead title="数据包管理" responsiveActions actions={
        <>
          <RefreshIconButton busy={query.isFetching} onClick={() => query.refetch()} />
          <Button icon={Download} iconBusy={submittingUpdate && !errorId} disabled={busy || !canUpdate} onClick={() => action.mutate({ update: {} })}>全部更新</Button>
        </>
      } />
      <div className="page-viewport__body [overflow-wrap:anywhere]">
        {query.isPending && <ConsoleBlockSkeleton lines={5} />}
        {query.isError && !(error && action.variables && "config" in action.variables) && <p role="alert" className="text-sm text-destructive">{data ? "数据包状态刷新失败，保留上次读取的状态" : "数据包加载失败"} · {axiosErrorDetail(query.error)}</p>}
        {error && !errorId && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {data && (
          <Card className="flex flex-col gap-2 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>全局自动更新</CardTitle>
                <Switch aria-label="全局自动更新" checked={data.auto_update} disabled={busy}
                  onCheckedChange={auto_update => action.mutate({ config: { auto_update } })} />
                {saving && !errorId ? <Badge variant="pending">保存中</Badge> : null}
              </div>
              <ConsoleMetaRow>
                <span>已启用 {enabledCount}/{data.packs.length}</span>
                {runningCount > 0 && <Badge variant="pending">{runningCount} 项更新中</Badge>}
              </ConsoleMetaRow>
            </div>
            <p className="text-xs text-muted-foreground">自动更新需同时开启全局和单包开关，禁用后仍保留本地资料</p>
          </Card>
        )}
        {data?.packs.length === 0 && <p className="text-sm text-muted-foreground">暂无数据包</p>}
        {data && data.packs.length > 0 && (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,26rem),1fr))] items-stretch gap-[var(--hub-page-gap,18px)]">
            {data.packs.map(pack => (
              <PackCard key={pack.id} pack={pack} busy={busy} saving={saving && errorId === pack.id}
                saved={savedId === pack.id} submittingUpdate={submittingUpdate && (!errorId || errorId === pack.id)}
                submit={action.mutate} error={errorId === pack.id ? error : undefined} />
            ))}
          </div>
        )}
      </div>
    </PageFill>
  );
}
