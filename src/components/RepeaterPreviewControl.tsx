import { useId } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchPluginConfig, putPluginConfig } from "@/api/fullConsole";
import { configApplicationMessage } from "@/components/configApplicationFeedback";
import { Switch } from "@/components/ui/switch";
import { pushConsoleToast } from "@/utils/consoleToast";
import { fieldModel } from "@/utils/pluginConfigFieldModel";

const fieldName = "diagnostic_message_preview";
const configKey = ["plugin-config", "repeater"] as const;
export const REPEATER_TRACE_QUERY_KEY = ["repeater-trace"] as const;

export default function RepeaterPreviewControl() {
  const id = useId();
  const client = useQueryClient();
  const config = useQuery({
    queryKey: configKey,
    queryFn: () => fetchPluginConfig("repeater"),
    retry: false,
  });
  const save = useMutation({
    mutationFn: (enabled: boolean) => putPluginConfig("repeater", { [fieldName]: enabled }),
    onSuccess: async (response, enabled) => {
      await client.cancelQueries({ queryKey: configKey });
      client.setQueryData(configKey, response);
      if (!enabled) {
        await client.cancelQueries({ queryKey: REPEATER_TRACE_QUERY_KEY });
        client.setQueriesData<{ message_preview?: unknown }>({ queryKey: REPEATER_TRACE_QUERY_KEY },
          data => data?.message_preview ? { ...data, message_preview: null } : data);
      }
      await client.invalidateQueries({ queryKey: ["plugin-config-raw", "repeater"] });
      const feedback = configApplicationMessage(response, "正文设置已保存");
      pushConsoleToast(feedback.message, feedback.failed ? "err" : "ok");
    },
    onError: async () => {
      // A partial save can fail after persisting the field. Read the actual setting.
      await client.invalidateQueries({ queryKey: configKey });
    },
  });
  const field = config.data?.fields.find(item => item.name === fieldName && item.kind === "bool" && !item.readonly);
  const status = save.data && configApplicationMessage(save.data, "正文设置已保存");
  if (!field) return null;

  return (
    <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      <label htmlFor={id} className="font-medium">显示消息正文</label>
      <Switch
        id={id}
        aria-describedby={`${id}-hint`}
        checked={fieldModel(field) === "true"}
        disabled={config.isError || save.isPending}
        onCheckedChange={enabled => save.mutate(enabled)}
      />
      <span id={`${id}-hint`} className="sr-only">开启后仅在新记录的详情中显示正文，保留 2 分钟</span>
      {save.isError || config.isError
        ? <span role="alert" className="text-destructive">{save.isError ? "未能确认保存结果，请重试" : "无法读取正文设置"}</span>
        : status?.persistent && <span role={status.failed ? "alert" : "status"} className="text-muted-foreground">{status.message}</span>}
    </div>
  );
}
