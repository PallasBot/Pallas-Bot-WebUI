import { useState } from "react";
import { browseAiDirectory, registerAiDirectory, setAiManagement, type AiInstallStatus } from "@/api/console";
import { axiosErrorDetail } from "@/api/http";
import BackupDirPicker from "@/components/BackupDirPicker";
import AiOptionSelect from "@/components/ai/AiOptionSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { pushConsoleToast } from "@/utils/consoleToast";

export default function MediaDirectory({ status, busy, refresh }: {
  status: AiInstallStatus;
  busy: boolean;
  refresh: () => Promise<unknown>;
}) {
  const { confirm, confirmDialog } = useConsoleConfirm();
  const [picker, setPicker] = useState(false);
  const [editing, setEditing] = useState(false);
  const [path, setPath] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const current = status.ai_root || status.clone_target || "";
  const options = status.management_options || [];
  const release = Boolean(status.ai_root && status.is_managed);
  const disabled = busy || pending;
  if (!current || status.in_docker || ["docker", "remote"].includes(status.layout || "")) return null;

  async function apply(target: string, manage: boolean) {
    setPending(true);
    setError("");
    try {
      const directory = options.find(row => row.path === target) || await registerAiDirectory(target);
      const title = !manage ? "解除托管" : directory.installed ? "托管已有仓库" : "设置安装目录";
      if (!await confirm({
        title: `${title}？`, subtitle: directory.path,
        warnings: !manage ? ["保留源码、配置与运行进程，后续需自行更新"] : [
          directory.installed ? "仅选择可信源码，托管后可执行仓库脚本、更新依赖和修改配置" : "保存后还需执行下载并安装",
          ...(current !== directory.path ? ["切换前需停止媒体服务，原目录和配置不会迁移"] : []),
        ], confirmLabel: title,
      })) return;
      await setAiManagement(directory, current, manage);
      await refresh();
      setEditing(false);
      pushConsoleToast(manage ? "已设置托管目录" : "已解除托管", "ok");
    } catch (e) {
      setError(axiosErrorDetail(e));
    } finally {
      setPending(false);
    }
  }

  return <div className="min-w-0 space-y-2">
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-medium">安装目录</span>
      <span className="text-xs text-muted-foreground">{release ? "已托管" : status.ai_root ? "独立管理" : "未安装"}</span>
      {status.can_select_root && <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => {
        setPath(current); setEditing(!editing); setError("");
      }}>{editing ? "取消" : "选择目录"}</Button>}
      {status.ai_root && options.some(row => row.path === current) &&
        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => void apply(current, !release)}>{release ? "解除托管" : "托管此仓库"}</Button>}
    </div>
    <code className="block break-all text-xs text-muted-foreground">{current}</code>
    {editing && <div className="min-w-0 space-y-2">
      {options.length > 1 && <AiOptionSelect ariaLabel="已登记目录" allowEmpty={false} options={options.map(row => row.path)}
        value={options.some(row => row.path === path) ? path : ""} placeholder="已登记目录" disabled={disabled} onValueChange={setPath} />}
      <div className="flex flex-wrap items-center gap-2">
        <Input className="min-w-0 basis-full sm:flex-1" aria-label="服务器绝对路径" value={path} disabled={disabled} onChange={e => setPath(e.target.value)} />
        <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => setPicker(true)}>浏览服务器</Button>
        <Button type="button" size="sm" disabled={disabled || !path.trim() || (path === current && release)} onClick={() => void apply(path.trim(), true)}>核对目录</Button>
      </div>
      <p className="text-xs text-muted-foreground">选择已有 AI 仓库，或在父目录路径后补上新文件夹名；核对时登记路径，确认后生效</p>
    </div>}
    {error && <p role="alert" className="break-all text-sm text-destructive">{error}</p>}
    {picker && <BackupDirPicker open title="选择服务器目录" description="已有仓库选根目录，新安装选父目录"
      browseDirectory={browseAiDirectory} initialPath={status.ai_root || undefined} onClose={() => setPicker(false)} onSelect={setPath} />}
    {confirmDialog}
  </div>;
}
