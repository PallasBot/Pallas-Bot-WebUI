import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";

type Props = {
  reminderOpen: boolean;
  setReminderOpen: (open: boolean) => void;
  pending: boolean;
  submitReminder: (event: FormEvent<HTMLFormElement>) => void;
  scopeBot: number | null;
  scopeGroup: number | null;
  reminderUserId: string;
  setReminderUserId: (value: string) => void;
  reminderText: string;
  setReminderText: (value: string) => void;
  reminderRunAt: string;
  setReminderRunAt: (value: string) => void;
  reminderMin: string;
  reminderMax: string;
  reminderError: string;
  submitDisabled: boolean;
  submitDisabledReason?: string;
  retryRefresh?: () => void;
  refreshing: boolean;
};

export default function AiReminderEditor({
  reminderOpen, setReminderOpen, pending, submitReminder, scopeBot, scopeGroup,
  reminderUserId, setReminderUserId, reminderText, setReminderText,
  reminderRunAt, setReminderRunAt, reminderMin, reminderMax, reminderError, submitDisabled, submitDisabledReason,
  retryRefresh, refreshing,
}: Props) {
  return (
      <AlertDialog
        open={reminderOpen}
        onOpenChange={(open) => {
          if (!pending) setReminderOpen(open);
        }}
      >
        <AlertDialogContent>
          <form className="space-y-4" noValidate onSubmit={submitReminder}>
            <AlertDialogHeader>
              <AlertDialogTitle>新建到期提醒</AlertDialogTitle>
              <AlertDialogDescription>
                到期后会主动发送到所选群聊或私聊，并在此记录状态和结果
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="rounded-pallas-md border bg-pallas-muted/20 px-3 py-2 text-sm" aria-live="polite">
              Bot {scopeBot} · {scopeGroup === 0 ? "私聊（群 0）" : `群 ${scopeGroup}`}
            </div>
            <div className="space-y-2">
              <Label htmlFor="agent-reminder-user">用户 QQ</Label>
              <Input
                id="agent-reminder-user"
                inputMode="numeric"
                autoComplete="off"
                value={reminderUserId}
                onChange={(event) => setReminderUserId(event.target.value)}
                placeholder="提醒对象的 QQ 号"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="agent-reminder-text">提醒内容</Label>
              <Textarea
                id="agent-reminder-text"
                value={reminderText}
                onChange={(event) => setReminderText(event.target.value)}
                rows={3}
                placeholder="输入到期后要提醒对方的内容"
                required
              />
              <p className="text-right text-xs text-muted-foreground">{[...reminderText.trim()].length}/200</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="agent-reminder-time">提醒时间（本地时间）</Label>
              <Input
                id="agent-reminder-time"
                type="datetime-local"
                min={reminderMin}
                max={reminderMax}
                value={reminderRunAt}
                onChange={(event) => setReminderRunAt(event.target.value)}
                required
              />
              <p className="text-xs text-muted-foreground">需在现在之后、未来 7 天内</p>
            </div>
            {reminderError ? <p className="alert alert--err" role="alert">{reminderError}</p> : null}
            {submitDisabledReason ? <p className="text-xs text-muted-foreground" role="status">{submitDisabledReason}</p> : null}
            {retryRefresh ? (
              <Button type="button" size="sm" variant="outline" disabled={refreshing || pending} onClick={retryRefresh}>
                {refreshing ? "刷新中…" : "重试刷新"}
              </Button>
            ) : null}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={pending}>取消</AlertDialogCancel>
              <Button type="submit" size="sm" disabled={pending || submitDisabled}>
                {pending ? "创建中…" : "创建提醒"}
              </Button>
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
  );
}
