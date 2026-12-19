import { useId, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Trash2 } from "lucide-react";
import { deleteLlmPersonaSemanticStyleExample, putLlmPersonaSemanticStyleExample } from "@/api/fullConsole";
import { axiosErrorDetail } from "@/api/http";
import type { SemanticStyleExampleData, SemanticStyleExampleUpdateBody } from "@/api/pallasTypes";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { pushConsoleToast } from "@/utils/consoleToast";
import { groupExpressionIntensityLabel } from "@/utils/groupExpressionModel";

export type SampleScope = { botId: number; groupId: number; scene: string };
type SampleTarget = { item: SemanticStyleExampleData; scope: SampleScope };

export function useExpressionSampleActions(getFallbackFocus?: () => HTMLElement | null) {
  const qc = useQueryClient();
  const fieldId = useId();
  const returnFocus = useRef<HTMLElement | null>(null);
  function restoreFocus(event: Event) {
    const element = returnFocus.current;
    returnFocus.current = null;
    if (element?.isConnected) {
      event.preventDefault();
      element.focus();
    }
  }
  const [editing, setEditing] = useState<SampleTarget | null>(null);
  const [editTrigger, setEditTrigger] = useState("");
  const [editReply, setEditReply] = useState("");
  const [editError, setEditError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<SampleTarget | null>(null);

  const invalidateLearning = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["llm-persona-semantic-style-groups"] }),
      qc.invalidateQueries({ queryKey: ["llm-persona-semantic-style-examples"] }),
      qc.invalidateQueries({ queryKey: ["llm-persona-group-style"] }),
      qc.invalidateQueries({ queryKey: ["llm-repeater-semantic-style"] }),
    ]);
  };

  const updateMutation = useMutation({
    mutationFn: (variables: { exampleId: string; body: SemanticStyleExampleUpdateBody }) =>
      putLlmPersonaSemanticStyleExample(variables.exampleId, variables.body),
    onSuccess: async () => {
      pushConsoleToast("表达样本已更新", "ok");
      setEditing(null);
      setEditError("");
      await invalidateLearning();
    },
    onError: (error) => {
      const message = axiosErrorDetail(error);
      setEditError(message);
      pushConsoleToast(message, "err");
    },
  });
  const deleteMutation = useMutation({
    mutationFn: (variables: { exampleId: string; botId: number; groupId: number; scene?: string }) =>
      deleteLlmPersonaSemanticStyleExample(variables.exampleId, {
        botId: variables.botId,
        groupId: variables.groupId,
        scene: variables.scene,
      }),
    onSuccess: async () => {
      pushConsoleToast("表达样本已删除", "ok");
      await invalidateLearning();
      const fallback = getFallbackFocus?.();
      if (fallback?.isConnected) returnFocus.current = fallback;
      setDeleteTarget(null);
    },
    onError: (error) => pushConsoleToast(axiosErrorDetail(error), "err"),
  });

  const openEdit = (item: SemanticStyleExampleData, scope: SampleScope, trigger: HTMLElement) => {
    returnFocus.current = trigger;
    setEditing({ item, scope });
    setEditTrigger(item.trigger_text ?? "");
    setEditReply(item.reply_text ?? "");
    setEditError("");
  };

  const saveEdit = () => {
    if (!editing || updateMutation.isPending) return;
    const trigger = editTrigger.trim();
    const reply = editReply.trim();
    if (!trigger || !reply) {
      setEditError("前句和接话不能为空");
      return;
    }
    updateMutation.mutate({
      exampleId: editing.item.example_id,
      body: {
        bot_id: editing.scope.botId,
        group_id: editing.scope.groupId,
        scene: editing.scope.scene,
        trigger_text: trigger,
        reply_text: reply,
      },
    });
  };

  const confirmDelete = () => {
    if (!deleteTarget || deleteMutation.isPending) return;
    deleteMutation.mutate({ exampleId: deleteTarget.item.example_id, ...deleteTarget.scope });
  };

  const dialogs = (
    <>
      <Dialog
        open={editing != null}
        onOpenChange={(open) => {
          if (!open && !updateMutation.isPending) setEditing(null);
        }}
      >
        <DialogContent className="ai-growth-dialog bg-card" onCloseAutoFocus={restoreFocus}>
          <DialogHeader>
            <DialogTitle>编辑表达样本</DialogTitle>
            <DialogDescription>
              群 {editing?.scope.groupId} · 修改后会更新本群表达画像
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor={fieldId + "-trigger"}>前句</Label>
              <Textarea
                id={fieldId + "-trigger"}
                value={editTrigger}
                onChange={(event) => setEditTrigger(event.target.value)}
                rows={3}
                maxLength={500}
                disabled={updateMutation.isPending}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={fieldId + "-reply"}>接话</Label>
              <Textarea
                id={fieldId + "-reply"}
                value={editReply}
                onChange={(event) => setEditReply(event.target.value)}
                rows={3}
                maxLength={500}
                disabled={updateMutation.isPending}
              />
            </div>
            {editError ? (
              <p className="text-sm text-destructive" role="alert">
                {editError}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={updateMutation.isPending}>
              取消
            </Button>
            <Button onClick={saveEdit} disabled={updateMutation.isPending || !editTrigger.trim() || !editReply.trim()
              || (editTrigger.trim() === editing?.item.trigger_text && editReply.trim() === editing?.item.reply_text)}>
              {updateMutation.isPending ? "保存中…" : "保存"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={deleteTarget != null}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent className="ai-growth-dialog bg-card" onCloseAutoFocus={restoreFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>删除表达样本</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              将从群 {deleteTarget?.scope.groupId} 删除样本「{deleteTarget?.item.trigger_text}」→「{deleteTarget?.item.reply_text}」，并重建该群表达画像；此操作不能恢复
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>取消</AlertDialogCancel>
            <Button
              size="sm"
              type="button"
              variant="destructive"
              icon={Trash2}
              iconMotion="scale"
              disabled={deleteMutation.isPending}
              onClick={confirmDelete}
            >
              {deleteMutation.isPending ? "删除中…" : "删除样本"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );

  return {
    openEdit,
    openDelete: (item: SemanticStyleExampleData, scope: SampleScope, trigger: HTMLElement) => {
      returnFocus.current = trigger;
      setDeleteTarget({ item, scope });
    },
    dialogs,
  };
}

export function ExpressionSampleActions({ item, scope, actions }: {
  item: SemanticStyleExampleData;
  scope: SampleScope;
  actions: Pick<ReturnType<typeof useExpressionSampleActions>, "openEdit" | "openDelete">;
}) {
  return (
    <div className="flex shrink-0 items-center gap-0.5" role="group" aria-label="样本操作">
      <Button type="button" size="icon-sm" variant="ghost" icon={Pencil}
        aria-label={"编辑样本：" + item.trigger_text} title="编辑样本" onClick={(event) => actions.openEdit(item, scope, event.currentTarget)} />
      <Button type="button" size="icon-sm" variant="ghost" className="text-muted-foreground hover:text-destructive"
        icon={Trash2} aria-label={"删除样本：" + item.trigger_text} title="删除样本" onClick={(event) => actions.openDelete(item, scope, event.currentTarget)} />
    </div>
  );
}

/** A single classification marker; structural details are normal label/value pairs. */
export function ExpressionSampleKind({ item }: { item: SemanticStyleExampleData }) {
  const kind = item.learning_type === "self_reflection" ? "接话复盘"
    : item.learning_type === "observed" ? "真人接话" : "来源未标注";
  return (
    <span className="ai-learning-example-kind">
      <span className="ai-learning-example-kind__label">{kind}</span>
      <span>{item.pair_relation === "quoted" ? "引用接话" : "相邻接话"}</span>
    </span>
  );
}

export function ExpressionSampleFacts({ item }: { item: SemanticStyleExampleData }) {
  const groups = [
    ["动作", item.label.interaction_actions],
    ["关系", item.label.semantic_relations],
    ["形式", item.label.forms],
  ] as const;
  const facts = groups.flatMap(([label, values]) => values?.length ? [[label, values.join("、")]] : []);
  if (!facts.length) return null;
  facts.push(["强度", groupExpressionIntensityLabel(item.label.intensity)]);
  return (
    <dl className="ai-learning-facts" aria-label="样本特征">
      {facts.map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
      ))}
    </dl>
  );
}
