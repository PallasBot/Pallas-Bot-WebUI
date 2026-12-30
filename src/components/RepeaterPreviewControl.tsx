import { useId, useState, type ReactNode } from "react";
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchPluginConfig, putPluginConfig } from "@/api/fullConsole";
import { configApplicationMessage } from "@/components/configApplicationFeedback";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { Switch } from "@/components/ui/switch";
import { pushConsoleToast } from "@/utils/consoleToast";
import { TaskRecordControls } from "@/pages/ai/TaskRecordBrowser";
import { fieldModel } from "@/utils/pluginConfigFieldModel";

export type RepeaterArchiveLimits = { max_records?: number; max_bytes?: number };

const fieldName = "diagnostic_message_preview";
const archiveFieldName = "diagnostic_message_archive";
const configKey = ["plugin-config", "repeater"] as const;
export const REPEATER_TRACE_QUERY_KEY = ["repeater-trace"] as const;
export const REPEATER_METRICS_QUERY_KEY = ["repeater-metrics"] as const;
export const REPEATER_ARCHIVE_QUERY_KEY = ["repeater-archive"] as const;
type BodyMode = "off" | "realtime" | "archive";
const bodyModeMutationKey = ["repeater-body-mode"] as const;

export function useRepeaterPreviewSetting() {
  const config = useQuery({
    queryKey: configKey,
    queryFn: () => fetchPluginConfig("repeater"),
    retry: false, staleTime: 5000, refetchInterval: 30000,
  });
  const field = config.data?.fields.find(item => item.name === fieldName && item.kind === "bool" && !item.readonly);
  const disabling = useIsMutating({ mutationKey: bodyModeMutationKey, predicate: mutation => mutation.state.variables !== "archive" }) > 0;
  const archiveField = config.data?.fields.find(item => item.name === archiveFieldName && item.kind === "bool" && !item.readonly);
  const archiveEnabled = Boolean(archiveField && !config.isError && !disabling && fieldModel(archiveField) === "true");
  const enabled = archiveEnabled || (disabling || config.isError ? false : field ? fieldModel(field) === "true" : undefined);
  return { config, field, enabled, archiveField, archiveEnabled };
}

export function archiveLimitLabel(limits?: RepeaterArchiveLimits) {
  const records = Number.isFinite(limits?.max_records) ? `${limits!.max_records!.toLocaleString("zh-CN")} 条` : "服务端返回的条数上限";
  const bytes = Number.isFinite(limits?.max_bytes) ? `${(limits!.max_bytes! / 1024 / 1024).toLocaleString("zh-CN", { maximumFractionDigits: 1 })} MiB` : "服务端返回的容量上限";
  return `保留开启后的新记录，最多 24 小时、${records} 或 ${bytes} 内容；关闭清除归档`;
}

export default function RepeaterPreviewControl({ archiveLimits, refresh }: { archiveLimits?: RepeaterArchiveLimits; refresh?: ReactNode }) {
  const id = useId();
  const client = useQueryClient();
  const { config, field, archiveField, archiveEnabled } = useRepeaterPreviewSetting();
  async function clearPreviews() {
    await client.cancelQueries({ queryKey: REPEATER_TRACE_QUERY_KEY });
    await client.cancelQueries({ queryKey: REPEATER_METRICS_QUERY_KEY });
    client.setQueriesData<{ message_preview?: unknown }>({ queryKey: REPEATER_TRACE_QUERY_KEY },
      data => data?.message_preview ? { ...data, message_preview: null } : data);
    client.setQueriesData<{ recent?: { trigger_preview?: unknown }[] }>({ queryKey: REPEATER_METRICS_QUERY_KEY },
      data => data?.recent ? { ...data, recent: data.recent.map(row => ({ ...row, trigger_preview: null })) } : data);
  }
  const { confirm, confirmDialog } = useConsoleConfirm();
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  const save = useMutation({
    mutationKey: bodyModeMutationKey,
    mutationFn: (mode: BodyMode) => putPluginConfig("repeater", {
      [fieldName]: mode === "realtime",
      ...(archiveField ? { [archiveFieldName]: mode === "archive" } : {}),
    }, ...(config.data?.revision ? [config.data.revision] : [])),
    onMutate: async mode => {
      if (mode !== "archive") {
        await client.cancelQueries({ queryKey: REPEATER_ARCHIVE_QUERY_KEY });
        client.removeQueries({ queryKey: REPEATER_ARCHIVE_QUERY_KEY });
      }
      if (mode !== "archive") await clearPreviews();
    },
    onSuccess: async (response, mode) => {
      // Cancel stale in-flight reads before changing the privacy-scoped query keys.
      await Promise.all([
        client.cancelQueries({ queryKey: configKey }),
        client.cancelQueries({ queryKey: REPEATER_METRICS_QUERY_KEY }),
        client.cancelQueries({ queryKey: REPEATER_TRACE_QUERY_KEY }),
      ]);
      client.setQueryData(configKey, response);
      if (mode === "off") await clearPreviews();
      await client.invalidateQueries({ queryKey: ["plugin-config-raw", "repeater"] });
      const feedback = configApplicationMessage(response, "正文设置已保存");
      pushConsoleToast(feedback.message, feedback.failed ? "err" : "ok");
    },
    onError: async () => {
      // A partial save can fail after persisting the field. Read the actual setting.
      await client.invalidateQueries({ queryKey: configKey });
    },
    onSettled: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: REPEATER_METRICS_QUERY_KEY }),
        client.invalidateQueries({ queryKey: REPEATER_TRACE_QUERY_KEY }),
      ]);
    },
  });
  const status = save.data && configApplicationMessage(save.data, "正文设置已保存");
  const mode: BodyMode = archiveEnabled ? "archive" : field && fieldModel(field) === "true" ? "realtime" : "off";
  const disabled = config.isError || save.isPending || awaitingConfirmation;
  async function changeMode(next: BodyMode) {
    if (disabled || !field || next === mode) return;
    setAwaitingConfirmation(true);
    try {
      // Opening persistent storage and deleting archived bodies are separate, explicit choices.
      if (next === "archive" || mode === "archive" || next === "off") {
        const approved = await confirm({
          title: next === "archive" ? "开启本地归档？" : mode === "archive" ? "关闭并清除本地归档？" : "关闭复读正文记录？",
          subtitle: next === "archive" ? `全局记录开启后的复读正文；${archiveLimitLabel(archiveLimits)}`
            : mode === "archive" ? `清除已归档正文，${next === "realtime" ? "之后仅实时保留 2 分钟" : "停止正文记录"}；复读指标不受影响`
              : "停止记录并清除实时正文，复读指标不受影响",
          confirmLabel: next === "archive" ? "开启归档" : "关闭并清除",
          confirmVariant: next === "archive" ? "default" : "destructive",
        });
        if (!approved) return;
      }
      await save.mutateAsync(next);
    } catch {
      // The inline status below reports the error and keeps actual service state.
    } finally {
      setAwaitingConfirmation(false);
    }
  }

  return <>
    <TaskRecordControls label="记录复读正文"
      description={config.isLoading ? "检查设置中…" : config.isError ? "设置暂不可用" : !field ? "更新 Bot 后可用" : "全局生效"}
      refresh={refresh}
      toggle={field && (archiveField ? <Select value={mode} onValueChange={value => void changeMode(value as BodyMode)} disabled={disabled}>
        <SelectTrigger aria-label="记录复读正文" aria-describedby={`${id}-hint`} className="h-9 w-auto gap-1.5"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="off">关闭</SelectItem>
          <SelectItem value="realtime">实时 2 分钟</SelectItem>
          <SelectItem value="archive">归档 24 小时</SelectItem>
        </SelectContent>
      </Select> : <Switch
        aria-label="记录复读正文"
        aria-describedby={`${id}-hint`}
        checked={mode === "realtime"}
        disabled={disabled}
        onCheckedChange={enabled => save.mutate(enabled ? "realtime" : "off")}
      />)}>
      {save.isError || config.isError
        ? <span role="alert" className="text-xs text-destructive">{save.isError ? "未能确认保存结果，请重试" : "无法读取正文设置"}</span>
        : status?.persistent && <span role={status.failed ? "alert" : "status"} className="text-xs text-muted-foreground">{status.message}</span>}
    </TaskRecordControls>
    {field && <span id={`${id}-hint`} className="sr-only">实时正文保留 2 分钟；{archiveField && archiveLimitLabel(archiveLimits)}</span>}
    {confirmDialog}
  </>;
}
