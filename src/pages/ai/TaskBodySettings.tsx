import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useState, type ReactNode } from "react";
import type { TurnPage } from "@/api/chatTurnsApi";
import { taskBodySettingKey, updateTaskBodySetting, useTaskBodySetting } from "@/api/taskBodyApi";
import { Switch } from "@/components/ui/switch";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { pushConsoleToast } from "@/utils/consoleToast";

import { TaskRecordControls } from "./TaskRecordBrowser";

const details = [["media-tasks", "detail"], ["chat-turn"]] as const;

export default function TaskBodySettings({ refresh }: { refresh?: ReactNode }) {
  const client = useQueryClient();
  const setting = useTaskBodySetting();
  const { confirm, confirmDialog } = useConsoleConfirm();
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  const mutation = useMutation({ mutationFn: updateTaskBodySetting });
  const enabled = setting.data?.enabled === true && !setting.isError;
  const unsupported = isAxiosError(setting.error) && setting.error.response?.status === 404;

  const hours = setting.data?.retention_hours ?? 24;
  const failureHours = setting.data?.failed_draw_hours ?? hours;
  const limit = (setting.data?.max_records ?? 10000).toLocaleString("zh-CN");
  const failureNote = failureHours > hours ? `，画画失败正文最长 ${failureHours} 小时` : "";

  async function change(value: boolean) {
    if (awaitingConfirmation || mutation.isPending || setting.isError || !setting.data) return;
    setAwaitingConfirmation(true);
    try {
      const approved = await confirm({
        title: value ? "开启任务正文记录？" : "关闭任务正文记录？",
        subtitle: value
          ? `全局记录画画需求、自动匹配的角色立绘缩略图、聊天触发消息及实际投递正文。最多保留 ${hours} 小时${failureNote}，共 ${limit} 条。对同一部署的所有 Bot 与会话生效。`
          : "停止记录并清除已保存的任务正文，历史任务及阶段指标不受影响",
        confirmLabel: value ? "开启记录" : "关闭并清除",
        confirmVariant: value ? "default" : "destructive",
      });
      if (!approved) return;
      await client.cancelQueries({ queryKey: taskBodySettingKey });
      if (!value) {
        client.setQueryData(taskBodySettingKey, { ...setting.data, enabled: false });
        await client.cancelQueries({ queryKey: ["chat-turns"] });
        client.setQueriesData<TurnPage>({ queryKey: ["chat-turns"] }, old => old
          ? { ...old, items: old.items.map(item => ({ ...item, trigger_preview: null })) } : old);
        for (const key of details) {
          await client.cancelQueries({ queryKey: key });
          client.setQueriesData<{ body?: unknown }>({ queryKey: key }, old => old ? { ...old, body: null } : old);
        }
      }
      try {
        const saved = await mutation.mutateAsync(value);
        client.setQueryData(taskBodySettingKey, saved);
        pushConsoleToast(value ? "已开启任务正文记录" : "已关闭并清除任务正文", "ok");
      } catch {
        pushConsoleToast("任务正文设置保存失败，请重新检查", "err");
        await client.invalidateQueries({ queryKey: taskBodySettingKey });
      } finally {
        for (const key of details) void client.invalidateQueries({ queryKey: key });
        void client.invalidateQueries({ queryKey: ["chat-turns"] });
      }
    } finally {
      setAwaitingConfirmation(false);
    }
  }

  return <>
    <TaskRecordControls label="记录任务正文"
      description={setting.isLoading ? "检查设置中…" : unsupported ? "更新 Bot 后可用" : setting.isError ? "设置暂不可用" : enabled ? `全局开启 · ${hours} 小时${failureNote}` : "默认关闭 · 开启后记录"}
      refresh={refresh}
      toggle={<Switch aria-label="记录任务正文" checked={enabled} disabled={!setting.data || setting.isError || awaitingConfirmation || mutation.isPending}
        onCheckedChange={value => void change(value)} />} />
    {confirmDialog}
  </>;
}
