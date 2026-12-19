import { Pencil } from "lucide-react";
import type { RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { memorySourceLabel, type ReadableRecord } from "./memoryRecordPresentation";

export default function MemoryRecordReader({
  openRecord, isEditingEpisode, pending, correctionPreviewing, canCorrect, episodeDraft, episodeEditError,
  editorInput, editAction, recordTrigger, scopeName, group, onClose, onCancel, onSave, onEdit, onBegin,
}: {
  openRecord: ReadableRecord | null;
  isEditingEpisode: boolean;
  pending: boolean;
  correctionPreviewing: boolean;
  canCorrect: boolean;
  episodeDraft: string | null;
  episodeEditError: string;
  editorInput: RefObject<HTMLTextAreaElement | null>;
  editAction: RefObject<HTMLButtonElement | null>;
  recordTrigger: RefObject<HTMLButtonElement | null>;
  scopeName: string;
  group: number | null;
  onClose: () => void;
  onCancel: () => void;
  onSave: () => void;
  onEdit: (value: string) => void;
  onBegin: (record: ReadableRecord) => void;
}) {
  return (
<Dialog open={openRecord != null} onOpenChange={(open) => {
        if (!open && !pending) {
          if (isEditingEpisode) onCancel();
          else onClose();
        }
      }}>
        {openRecord ? (
          <DialogContent
            className="ai-memory-workbench__reader ai-growth-dialog"
            onPointerDownOutside={(event) => { if (isEditingEpisode) event.preventDefault(); }}
            onCloseAutoFocus={(event) => {
              const target = recordTrigger.current?.isConnected
                ? recordTrigger.current
                : document.querySelector<HTMLElement>('[data-state="active"][aria-label="记忆查询"]');
              if (target) {
                event.preventDefault();
                target.focus();
              }
            }}>
            <DialogHeader className="ai-memory-workbench__dialog-header">
              <DialogTitle>{isEditingEpisode ? "编辑记忆条目" : openRecord.title || openRecord.kind}</DialogTitle>
              <DialogDescription className="flex flex-wrap gap-x-2 gap-y-0.5 text-xs">
                <span>#{openRecord.id} · {scopeName}</span>
                {openRecord.sourceGroup && openRecord.sourceGroup !== group ? <span>来源群 {openRecord.sourceGroup}</span> : null}
                {openRecord.source ? <span className="break-all">{memorySourceLabel(openRecord.source)}</span> : null}
                {openRecord.time && openRecord.time !== "—" ? <span title="记录时间">{openRecord.time}</span> : null}
              </DialogDescription>
            </DialogHeader>
            {isEditingEpisode ? (
              <>
                <form id="memory-correction-form" className="ai-memory-workbench__dialog-body min-h-0 space-y-2" onSubmit={(event) => {
                  event.preventDefault();
                  onSave();
                }}>
                  <Label htmlFor="memory-correction-content">记忆内容</Label>
                  <Textarea
                    id="memory-correction-content"
                    ref={editorInput}
                    value={episodeDraft ?? ""}
                    onChange={(event) => { onEdit(event.target.value); }}
                    rows={4}
                    disabled={pending}
                    aria-describedby={episodeEditError ? "memory-correction-hint memory-correction-error" : "memory-correction-hint"}
                  />
                  <p id="memory-correction-hint" className="text-xs leading-relaxed text-muted-foreground">
                    保存前会先展示图谱影响并确认；确认后更新检索关键词，并移除旧内容派生的图谱关联
                  </p>
                  {episodeEditError ? <p id="memory-correction-error" role="alert" className="text-sm text-destructive">{episodeEditError}</p> : null}
                </form>
                <DialogFooter className="ai-memory-workbench__dialog-footer">
                  <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={onCancel}>
                    取消
                  </Button>
                  <Button type="submit" size="sm" form="memory-correction-form" disabled={!canCorrect}>
                    {pending ? "保存中…" : correctionPreviewing ? "检查影响中…" : "保存"}
                  </Button>
                </DialogFooter>
              </>
            ) : (
              <>
                <div className="ai-memory-workbench__dialog-body min-h-0 space-y-2">
                  <p className="ai-growth-primary-text whitespace-pre-wrap break-words text-base leading-7">
                    {openRecord.content || "这条记录没有附加说明"}
                  </p>
                  {openRecord.keywords ? <p className="break-words border-t pt-3 text-xs leading-relaxed text-muted-foreground">关键词：{openRecord.keywords}</p> : null}
                </div>
                {openRecord.editableEpisodeId ? <DialogFooter className="ai-memory-workbench__dialog-footer">
                  <Button ref={editAction} type="button" size="sm" variant="outline" icon={Pencil}
                    onClick={() => onBegin(openRecord)}>更正内容</Button>
                </DialogFooter> : null}
              </>
            )}
          </DialogContent>
        ) : null}
      </Dialog>
  );
}
