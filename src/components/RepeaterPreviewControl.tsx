import { useId } from "react";
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchPluginConfig, putPluginConfig } from "@/api/fullConsole";
import { configApplicationMessage } from "@/components/configApplicationFeedback";
import { Switch } from "@/components/ui/switch";
import { pushConsoleToast } from "@/utils/consoleToast";
import { fieldModel } from "@/utils/pluginConfigFieldModel";

export type RepeaterArchiveLimits = { max_records?: number; max_bytes?: number };

const fieldName = "diagnostic_message_preview";
const archiveFieldName = "diagnostic_message_archive";
const configKey = ["plugin-config", "repeater"] as const;
export const REPEATER_TRACE_QUERY_KEY = ["repeater-trace"] as const;
export const REPEATER_METRICS_QUERY_KEY = ["repeater-metrics"] as const;
export const REPEATER_ARCHIVE_QUERY_KEY = ["repeater-archive"] as const;
const archiveMutationKey = ["repeater-archive-setting"] as const;
const previewMutationKey = ["repeater-preview-setting"] as const;

export function useRepeaterPreviewSetting() {
  const config = useQuery({
    queryKey: configKey,
    queryFn: () => fetchPluginConfig("repeater"),
    retry: false, staleTime: 5000, refetchInterval: 30000,
  });
  const field = config.data?.fields.find(item => item.name === fieldName && item.kind === "bool" && !item.readonly);
  const disabling = useIsMutating({ mutationKey: previewMutationKey, predicate: mutation => mutation.state.variables === false }) > 0;
  const archiveField = config.data?.fields.find(item => item.name === archiveFieldName && item.kind === "bool" && !item.readonly);
  const archiveDisabling = useIsMutating({ mutationKey: archiveMutationKey, predicate: mutation => mutation.state.variables === false }) > 0;
  const archiveEnabled = Boolean(archiveField && !config.isError && !archiveDisabling && fieldModel(archiveField) === "true");
  const enabled = archiveEnabled || (disabling || config.isError ? false : field ? fieldModel(field) === "true" : undefined);
  return { config, field, enabled, archiveField, archiveEnabled };
}

export function archiveLimitLabel(limits?: RepeaterArchiveLimits) {
  const records = Number.isFinite(limits?.max_records) ? `${limits!.max_records!.toLocaleString("zh-CN")} 条` : "服务端返回的条数上限";
  const bytes = Number.isFinite(limits?.max_bytes) ? `${(limits!.max_bytes! / 1024 / 1024).toLocaleString("zh-CN", { maximumFractionDigits: 1 })} MiB` : "服务端返回的容量上限";
  return `保留开启后的新记录，最多 24 小时、${records} 或 ${bytes} 内容；关闭清除归档`;
}

export default function RepeaterPreviewControl({ archiveLimits }: { archiveLimits?: RepeaterArchiveLimits }) {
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
  const save = useMutation({
    mutationKey: previewMutationKey,
    mutationFn: (enabled: boolean) => putPluginConfig("repeater", { [fieldName]: enabled },
      ...(config.data?.revision ? [config.data.revision] : [])),
    onMutate: async enabled => { if (!enabled) await clearPreviews(); },
    onSuccess: async (response, enabled) => {
      // Cancel stale in-flight reads before changing the privacy-scoped query keys.
      await Promise.all([
        client.cancelQueries({ queryKey: configKey }),
        client.cancelQueries({ queryKey: REPEATER_METRICS_QUERY_KEY }),
        client.cancelQueries({ queryKey: REPEATER_TRACE_QUERY_KEY }),
      ]);
      client.setQueryData(configKey, response);
      if (!enabled) await clearPreviews();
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
  const archiveSave = useMutation({
    mutationKey: archiveMutationKey,
    mutationFn: (enabled: boolean) => putPluginConfig("repeater", { [archiveFieldName]: enabled },
      ...(config.data?.revision ? [config.data.revision] : [])),
    onMutate: async enabled => {
      if (!enabled) {
        await client.cancelQueries({ queryKey: REPEATER_ARCHIVE_QUERY_KEY });
        client.removeQueries({ queryKey: REPEATER_ARCHIVE_QUERY_KEY });
        await clearPreviews();
      }
    },
    onSuccess: async response => {
      await client.cancelQueries({ queryKey: configKey });
      client.setQueryData(configKey, response);
      await client.invalidateQueries({ queryKey: ["plugin-config-raw", "repeater"] });
      const feedback = configApplicationMessage(response, "归档设置已保存");
      pushConsoleToast(feedback.message, feedback.failed ? "err" : "ok");
    },
    onError: async () => { await client.invalidateQueries({ queryKey: configKey }); },
    onSettled: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: REPEATER_METRICS_QUERY_KEY }),
        client.invalidateQueries({ queryKey: REPEATER_TRACE_QUERY_KEY }),
      ]);
    },
  });
  const status = save.data && configApplicationMessage(save.data, "正文设置已保存");
  if (!field) return null;

  return (
    <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      <label htmlFor={id} className="font-medium">{archiveField ? "实时正文" : "显示消息正文"}</label>
      <Switch
        id={id}
        aria-describedby={`${id}-hint`}
        checked={archiveEnabled || fieldModel(field) === "true"}
        disabled={config.isError || save.isPending || archiveSave.isPending || archiveEnabled}
        onCheckedChange={enabled => save.mutate(enabled)}
      />
      <span id={`${id}-hint`} className="sr-only">开启后新记录展示触发消息和投递正文，保留 2 分钟</span>
      {archiveField && <>
        <label htmlFor={`${id}-archive`} className="font-medium">本地归档</label>
        <Switch id={`${id}-archive`} checked={archiveEnabled}
          aria-describedby={`${id}-archive-hint`} disabled={config.isError || save.isPending || archiveSave.isPending}
          onCheckedChange={enabled => archiveSave.mutate(enabled)} />
        <span id={`${id}-archive-hint`} className="sr-only">{archiveLimitLabel(archiveLimits)}；旧版 Bot 未返回上限时以服务端实际结果为准</span>
      </>}
      {archiveSave.isError && <span role="alert" className="text-destructive">未能确认归档设置，请重试</span>}
      {save.isError || config.isError
        ? <span role="alert" className="text-destructive">{save.isError ? "未能确认保存结果，请重试" : "无法读取正文设置"}</span>
        : status?.persistent && <span role={status.failed ? "alert" : "status"} className="text-muted-foreground">{status.message}</span>}
    </div>
  );
}
