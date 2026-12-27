import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DatabaseZap, Search, Settings2, ShieldCheck, Trash2 } from "lucide-react";
import {
  fetchDbLifecycleCatalog,
  fetchDbLifecycleJob,
  previewDbLifecycle,
  putDbLifecyclePolicies,
  startDbLifecycleJob,
} from "@/api/fullConsole";
import type { DbLifecyclePolicy } from "@/api/pallasTypes";
import { axiosErrorDetail } from "@/api/http";
import ConsoleConfirmModal from "@/components/ConsoleConfirmModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import SearchInput from "@/components/SearchInput";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { pushConsoleToast } from "@/utils/consoleToast";
import { formatLifecycleBytes, lifecycleRiskMeta } from "./model";
import "./databaseLifecycle.css";

type Dataset = NonNullable<ReturnType<typeof useLifecycleCatalog>["data"]>["datasets"][number];

function useLifecycleCatalog() {
  const query = useQuery({
    queryKey: ["db-lifecycle-catalog"],
    queryFn: fetchDbLifecycleCatalog,
    refetchInterval: 30_000,
  });
  return query;
}

function policyDraft(policy: DbLifecyclePolicy): DbLifecyclePolicy {
  return {
    enabled: policy.enabled,
    retention_days: policy.retention_days ?? null,
    max_bytes: policy.max_bytes ?? null,
  };
}

function numberOrNull(value: string): number | null {
  const normalized = value.trim();
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function formatRows(value: number | null): string {
  return value == null ? "—" : new Intl.NumberFormat("zh-CN").format(value);
}

function DatasetState({ dataset }: { dataset: Dataset }) {
  if (dataset.errors.length) return <Badge variant="warn" size="compact">统计异常</Badge>;
  return <span className="text-xs text-muted-foreground">{dataset.policy.enabled ? "自动维护已启用" : "未启用自动维护"}</span>;
}

function DatasetRisk({ risk }: { risk: Dataset["risk"] }) {
  const { label } = lifecycleRiskMeta(risk);
  if (risk === "low") return <span className="text-xs text-muted-foreground">{label}</span>;
  return <Badge variant={risk === "high" ? "danger" : "warn"} size="compact">{label}</Badge>;
}

function policySummary(dataset: Dataset): string {
  if (dataset.dataset_id === "image_cache_files") return "仅孤儿文件";
  const retention = dataset.policy.retention_days == null ? "不按天数" : `${dataset.policy.retention_days} 天`;
  const capacity = dataset.policy.max_bytes == null ? "" : ` / ${formatLifecycleBytes(dataset.policy.max_bytes)}`;
  return `${retention}${capacity}`;
}

export default function DatabaseLifecyclePanel() {
  const queryClient = useQueryClient();
  const catalogQ = useLifecycleCatalog();
  const catalog = catalogQ.data;
  const [search, setSearch] = useState("");
  const needle = search.trim().toLowerCase();
  const matches = (values: string[]) => !needle || values.some((value) => value.toLowerCase().includes(needle));
  const datasets = catalog?.datasets.filter((dataset) => matches([
    dataset.dataset_id, dataset.label, ...dataset.present_objects,
    lifecycleRiskMeta(dataset.risk).label,
    dataset.errors.length ? "统计异常" : dataset.policy.enabled ? "自动维护已启用" : "未启用自动维护",
  ])) ?? [];
  const protectedObjects = catalog?.unmanaged_objects.filter((object) => matches([object.name, "受保护"])) ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DbLifecyclePolicy | null>(null);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [starting, setStarting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof previewDbLifecycle>> | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const selected = catalog?.datasets.find((dataset) => dataset.dataset_id === selectedId) ?? null;
  const jobQ = useQuery({
    queryKey: ["db-lifecycle-job", jobId],
    queryFn: () => fetchDbLifecycleJob(jobId!),
    enabled: Boolean(jobId),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === "queued" || status === "running" ? 1000 : false;
    },
  });

  useEffect(() => {
    if (!selected) return;
    setDraft(policyDraft(selected.policy));
    setError("");
    setPreview(null);
    setConfirmOpen(false);
  }, [selectedId]);

  useEffect(() => {
    if (jobQ.data?.status === "completed" || jobQ.data?.status === "failed") {
      void queryClient.invalidateQueries({ queryKey: ["db-lifecycle-catalog"] });
    }
  }, [jobQ.data?.status, queryClient]);

  const closeDialog = () => {
    if (saving || previewing || starting) return;
    setConfirmOpen(false);
    setPreview(null);
    setSelectedId(null);
  };

  const updateDraft = (next: DbLifecyclePolicy) => {
    setDraft(next);
    setPreview(null);
    setConfirmOpen(false);
    setError("");
  };

  const savePolicy = async () => {
    if (!selected || !draft) return;
    setSaving(true);
    setError("");
    try {
      await putDbLifecyclePolicies({ [selected.dataset_id]: draft });
      await queryClient.invalidateQueries({ queryKey: ["db-lifecycle-catalog"] });
      pushConsoleToast("生命周期策略已保存", "ok");
    } catch (cause) {
      const detail = axiosErrorDetail(cause) || "保存失败";
      setError(detail);
      pushConsoleToast(detail, "err");
    } finally {
      setSaving(false);
    }
  };

  const requestPreview = async () => {
    if (!selected || !draft) return;
    setPreviewing(true);
    setPreview(null);
    setConfirmOpen(false);
    setError("");
    try {
      setPreview(await previewDbLifecycle(selected.dataset_id, draft));
    } catch (cause) {
      const detail = axiosErrorDetail(cause) || "预估失败";
      setError(detail);
      pushConsoleToast(detail, "err");
    } finally {
      setPreviewing(false);
    }
  };

  const requestConfirmation = () => {
    if (!preview) return;
    if (preview.expires_at * 1000 <= Date.now()) {
      setPreview(null);
      setError("预估结果已过期，请重新预估");
      return;
    }
    setError("");
    setConfirmOpen(true);
  };

  const startJob = async () => {
    if (!selected || !draft || !preview || !confirmOpen || starting) return;
    if (preview.expires_at * 1000 <= Date.now()) {
      setConfirmOpen(false);
      setPreview(null);
      setError("预估结果已过期，请重新预估");
      return;
    }
    setStarting(true);
    setError("");
    try {
      const job = await startDbLifecycleJob(selected.dataset_id, draft, preview.confirmation_token);
      setJobId(job.job_id);
      setConfirmOpen(false);
      setPreview(null);
      await queryClient.invalidateQueries({ queryKey: ["db-lifecycle-catalog"] });
    } catch (cause) {
      setError(axiosErrorDetail(cause));
    } finally {
      setStarting(false);
    }
  };

  const activeJob = jobQ.data;

  return (
    <section className="database-lifecycle" aria-label="数据库生命周期">
      <div className="database-lifecycle__intro">
        <div>
          <h3>数据保留与存储上限</h3>
          <p>已登记的数据集可设置自动维护；未知、配置与安全对象始终受保护</p>
        </div>
      </div>
      <SearchInput className="w-full sm:max-w-xs" aria-label="搜索数据集" placeholder="搜索数据集、物理对象…" value={search} onValueChange={setSearch} />

      {activeJob ? (
        <div className={cn("database-lifecycle__job", activeJob.status === "failed" && "database-lifecycle__job--failed")}>
          <DatabaseZap aria-hidden="true" />
          <span>
            {activeJob.status === "queued" || activeJob.status === "running"
              ? `正在维护 ${activeJob.dataset_id}，已处理 ${formatRows(activeJob.deleted_rows)} 条`
              : activeJob.status === "completed"
                ? `维护完成：清理 ${formatRows(activeJob.deleted_rows)} 条，预计释放 ${formatLifecycleBytes(activeJob.freed_bytes)}`
                : activeJob.error || "维护任务失败"}
          </span>
        </div>
      ) : null}

      {catalog ? (
        <>
          {catalogQ.isError ? <p role="alert" className="text-sm text-destructive">刷新失败，当前为上次读取的目录</p> : null}
          {needle && <p className="text-xs text-muted-foreground">匹配 {datasets.length} 个数据集、{protectedObjects.length} 个受保护对象</p>}
          {needle && datasets.length === 0 && protectedObjects.length === 0 && (
            <p className="text-sm text-muted-foreground">没有匹配的数据集或受保护对象</p>
          )}
          {datasets.length > 0 ? <div className="database-lifecycle__table-wrap">
            <table className="data console-data-table database-lifecycle__table">
              <thead>
                <tr>
                  <th>数据集</th>
                  <th>物理对象</th>
                  <th>记录</th>
                  <th>存储</th>
                  <th>策略</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {datasets.map((dataset) => {
                  return (
                    <tr key={dataset.dataset_id}>
                      <td>
                        <div className="database-lifecycle__name">
                          <strong>{dataset.label}</strong>
                          <DatasetRisk risk={dataset.risk} />
                        </div>
                      </td>
                      <td className="database-lifecycle__objects">{dataset.present_objects.join("、") || "尚未发现"}</td>
                      <td className="database-lifecycle__numeric">{formatRows(dataset.row_count)}</td>
                      <td className="database-lifecycle__numeric">{formatLifecycleBytes(dataset.size_bytes)}</td>
                      <td>
                        {policySummary(dataset)}
                      </td>
                      <td><DatasetState dataset={dataset} /></td>
                      <td>
                        <Button type="button" size="sm" variant="outline" icon={Settings2} onClick={() => setSelectedId(dataset.dataset_id)}>
                          管理
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div> : null}

          <div className="database-lifecycle__cards">
            {datasets.map((dataset) => {
              return (
                <article key={dataset.dataset_id} className="database-lifecycle__card">
                  <div className="database-lifecycle__card-title">
                    <strong>{dataset.label}</strong>
                    <DatasetRisk risk={dataset.risk} />
                  </div>
                  <p>{dataset.present_objects.join("、") || "尚未发现物理对象"}</p>
                  <dl>
                    <div><dt>记录</dt><dd>{formatRows(dataset.row_count)}</dd></div>
                    <div><dt>存储</dt><dd>{formatLifecycleBytes(dataset.size_bytes)}</dd></div>
                  </dl>
                  <div className="database-lifecycle__card-footer">
                    <DatasetState dataset={dataset} />
                    <Button type="button" size="sm" variant="outline" icon={Settings2} onClick={() => setSelectedId(dataset.dataset_id)}>管理</Button>
                  </div>
                </article>
              );
            })}
          </div>

          {protectedObjects.length ? (
            <div className="database-lifecycle__protected">
              <div><ShieldCheck aria-hidden="true" /><span>受保护对象</span></div>
              <p>{protectedObjects.map((object) => object.name).join("、")}</p>
            </div>
          ) : null}
        </>
      ) : catalogQ.isError ? (
        <p role="alert" className="text-sm text-destructive">生命周期目录读取失败：{axiosErrorDetail(catalogQ.error)}</p>
      ) : <ConsoleBlockSkeleton lines={4} label="正在读取生命周期目录" /> }

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent className="database-lifecycle__dialog gap-0 overflow-hidden bg-card p-0">
          <DialogHeader className="border-b border-b-[var(--surface-divider)] px-4 py-3 text-left">
            <DialogTitle>{selected?.label ?? "生命周期策略"}</DialogTitle>
            <p className="muted m-0 text-sm">{selected?.present_objects.join("、") || "尚未发现物理对象"}</p>
          </DialogHeader>
          {selected && draft ? (
            <div className="database-lifecycle__form min-h-0 overflow-y-auto px-4 py-3">
              <label className="database-lifecycle__switch-row">
                <span><strong>自动维护</strong><small>每天 04:45 在维护进程检查此策略</small></span>
                <Switch
                  checked={draft.enabled}
                  onCheckedChange={(enabled) => updateDraft({ ...draft, enabled })}
                  disabled={saving || previewing || starting}
                />
              </label>
              <label>
                <span>保留天数 {!selected.supports_retention ? <small>该数据集仅清理已过期记录</small> : null}</span>
                <Input
                  inputMode="numeric"
                  type="number"
                  min="1"
                  max="3650"
                  value={draft.retention_days ?? ""}
                  onChange={(event) => updateDraft({ ...draft, retention_days: numberOrNull(event.target.value) })}
                  placeholder={selected.supports_retention ? "不按天数清理" : "不适用"}
                  disabled={!selected.supports_retention || saving || previewing || starting}
                />
              </label>
              <label>
                <span>存储上限（GiB） {!selected.supports_max_bytes ? <small>该数据集不支持按容量裁剪</small> : null}</span>
                <Input
                  inputMode="numeric"
                  type="number"
                  min="0.016"
                  max="2048"
                  step="0.1"
                  value={draft.max_bytes == null ? "" : String(draft.max_bytes / 1024 ** 3)}
                  onChange={(event) => {
                    const value = event.target.value.trim();
                    const gib = Number(value);
                    updateDraft({
                      ...draft,
                      max_bytes: value && Number.isFinite(gib) && gib > 0 ? Math.round(gib * 1024 ** 3) : null,
                    });
                  }}
                  placeholder={selected.supports_max_bytes ? "不按容量清理" : "不适用"}
                  disabled={!selected.supports_max_bytes || saving || previewing || starting}
                />
              </label>
              {selected.errors.length ? <p className="alert alert--err m-0">{selected.errors.join("；")}</p> : null}
              {error ? <p className="alert alert--err m-0">{error}</p> : null}
              {preview && <section aria-label="预估结果" className="space-y-2 border-t border-[var(--surface-divider)] pt-3">
                <div className="flex items-center gap-2"><h4 className="text-sm font-semibold">预估结果</h4><Badge size="compact" variant="secondary">尚未清理</Badge></div>
                <dl className="grid grid-cols-2 divide-x divide-[var(--surface-divider)] rounded-md border border-border py-3 text-center">
                  <div className="min-w-0 px-2"><dt className="text-xs text-muted-foreground">{selected.dataset_id === "image_cache_files" ? "预计孤儿文件" : "预计清理记录"}</dt><dd className="m-0 text-lg font-semibold tabular-nums">{formatRows(preview.candidate_rows)}</dd></div>
                  <div className="min-w-0 px-2"><dt className="text-xs text-muted-foreground">预计释放</dt><dd className="m-0 text-lg font-semibold tabular-nums">{formatLifecycleBytes(preview.candidate_bytes)}</dd></div>
                </dl>
              </section>}
              <div className="database-lifecycle__form-actions flex-wrap">
                <Button type="button" variant="outline" onClick={() => void savePolicy()} disabled={saving || previewing || starting}>
                  {saving ? "保存中…" : "保存策略"}
                </Button>
                <Button
                  type="button"
                  variant={preview ? "outline" : "default"}
                  icon={Search}
                  onClick={() => void requestPreview()}
                  disabled={saving || previewing || starting || Boolean(selected.errors.length)}
                >
                  {previewing ? "正在预估…" : preview ? "重新预估" : "预估影响"}
                </Button>
                {preview && <Button type="button" variant="destructive" icon={Trash2}
                  disabled={saving || previewing || starting || Boolean(selected.errors.length)}
                  onClick={requestConfirmation}>开始清理</Button>}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConsoleConfirmModal
        open={Boolean(confirmOpen && preview && selected && draft)}
        title={`确认清理${selected ? `：${selected.label}` : ""}`}
        subtitle={preview ? `预计清理 ${formatRows(preview.candidate_rows)} ${selected?.dataset_id === "image_cache_files" ? "个孤儿文件" : "条记录"}，预计释放 ${formatLifecycleBytes(preview.candidate_bytes)}；操作不可逆` : ""}
        warnings={["该操作会删除符合当前生命周期策略的数据；请确认策略和预估影响"]}
        error={error}
        confirmLabel="确认清理"
        busy={starting}
        busyLabel="正在启动…"
        onClose={() => !starting && setConfirmOpen(false)}
        onConfirm={() => void startJob()}
      />
    </section>
  );
}
