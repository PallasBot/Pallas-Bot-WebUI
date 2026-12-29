import { GitBranch, GitCommitHorizontal } from "lucide-react";
import { ConsoleMetaItem, ConsoleMetaRow } from "@/components/ConsoleMeta";
import type { UpdateApplyJobResult, UpdateApplyTargetResult } from "@/api/pallasTypes";

const messages = new Map([
  ["git_stash_push_failed", { title: "暂存本地改动失败", guidance: "检查 Git 工作区后再试" }],
  ["git_stash_restore_failed", { title: "恢复暂存失败", guidance: "先检查 Git 工作区和暂存，再重启 Bot" }],
  ["git_stash_conflict", { title: "恢复暂存时发现冲突", guidance: "先处理冲突，再重启 Bot" }],
]);

export type BotGitUpdateFailure = Pick<UpdateApplyTargetResult, "recovery_ref" | "stash_sha" | "conflict_files"> & {
  title: string;
  guidance: string;
};

export function botGitUpdateFailure(result: UpdateApplyJobResult | null | undefined): BotGitUpdateFailure | undefined {
  const bot = (result?.tick?.targets ?? result?.targets)?.bot;
  const failure = bot?.error_code ? bot : result;
  const message = messages.get(failure?.error_code ?? "");
  if (!message) return;
  return {
    ...message,
    recovery_ref: failure?.recovery_ref || result?.recovery_ref,
    stash_sha: failure?.stash_sha,
    conflict_files: failure?.conflict_files,
  };
}

export function BotGitUpdateFailureDetails({ failure }: { failure: BotGitUpdateFailure }) {
  return (
    <div className="grid min-w-0 gap-1">
      {failure.recovery_ref || failure.stash_sha ? <ConsoleMetaRow>
        {failure.recovery_ref ? <ConsoleMetaItem icon={GitBranch} label="Git 恢复点" showLabel><code>{failure.recovery_ref}</code></ConsoleMetaItem> : null}
        {failure.stash_sha ? <ConsoleMetaItem icon={GitCommitHorizontal} label="暂存提交" showLabel><code>{failure.stash_sha}</code></ConsoleMetaItem> : null}
      </ConsoleMetaRow> : null}
      {failure.conflict_files?.length ? <div className="min-w-0 text-sm">
        <div>冲突文件</div>
        <ul aria-label="冲突文件" className="m-0 list-disc space-y-1 pl-5">
          {failure.conflict_files.map(path => <li key={path} className="[overflow-wrap:anywhere]"><code>{path}</code></li>)}
        </ul>
      </div> : null}
    </div>
  );
}
