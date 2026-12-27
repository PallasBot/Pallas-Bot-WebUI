import { useState, type ReactNode } from "react";
import "@/styles/config-directory.css";
import { Cloud, HardDrive, Plus } from "lucide-react";
import type { LlmProviderRow } from "@/api/console";
import AiSearchInput from "@/components/ai/AiSearchInput";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function ProviderWorkspaceDirectory({
  providers,
  selectedIndex,
  creating,
  busy,
  currencyControl,
  onChoose,
  onAdd,
}: {
  providers: LlmProviderRow[];
  selectedIndex: number | null;
  creating: boolean;
  busy: boolean;
  currencyControl?: ReactNode;
  onChoose: (index: number) => void;
  onAdd: () => void;
}) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLocaleLowerCase();
  const entries = providers
    .map((provider, index) => ({ provider, index }))
    .filter(({ provider }) => [provider.id, provider.default_model, provider.base_url]
      .some((value) => String(value || "").toLocaleLowerCase().includes(query)));
  const selected = selectedIndex == null ? undefined : providers[selectedIndex];

  return (
    <Card className="llm-provider-workspace__list llm-provider-directory">
      {providers.length ? (
        <>
          <div className={currencyControl ? "config-directory__compact llm-provider-directory__compact--currency" : "config-directory__compact"}>
            <Select
              value={selected ? String(selectedIndex) : ""}
              disabled={busy}
              onValueChange={(value) => onChoose(Number(value))}
            >
              <SelectTrigger aria-label="切换服务商" className="h-9 min-h-9 min-w-0">
                <SelectValue placeholder={creating ? "新增服务商" : "选择服务商"} />
              </SelectTrigger>
              <SelectContent align="start">
                {providers.map((provider, index) => (
                  <SelectItem key={provider.id} value={String(index)}>
                    {provider.id}{provider.enabled ? "" : "（已停用）"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button type="button" variant="secondary" size="sm" icon={Plus} disabled={busy} aria-label="添加服务商" onClick={onAdd}>
              <span className="max-[360px]:hidden">添加服务商</span>
            </Button>
            {currencyControl}
          </div>
          <CardContent className="config-directory__desktop">
            <div className="llm-provider-directory__head">
              <div className="flex min-w-0 items-center gap-2">
                <h2>服务商</h2>
                <Badge variant="outline" size="compact" className="tabular-nums">{providers.length}</Badge>
              </div>
              <Button type="button" variant="ghost" size="icon" icon={Plus} aria-label="添加服务商" disabled={busy} onClick={onAdd} />
            </div>
            <AiSearchInput className="w-full" aria-label="搜索服务商" placeholder="搜索服务商或模型"
              value={search} onValueChange={setSearch} />
            <ul aria-label="服务商列表" className="llm-provider-directory__rows">
              {entries.map(({ provider, index }) => {
                const Icon = provider.kind === "local" ? HardDrive : Cloud;
                const selected = selectedIndex === index;
                return (
                  <li key={provider.id}>
                    <button
                      type="button"
                      className="llm-provider-directory__row"
                      aria-pressed={selected}
                      disabled={busy}
                      onClick={() => { if (!selected) onChoose(index); }}
                    >
                      <Icon size={16} aria-hidden />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{provider.id}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {provider.default_model || "未设默认模型"}
                        </span>
                      </span>
                      <span aria-label={provider.enabled ? "已启用" : "已停用"} title={provider.enabled ? "已启用" : "已停用"}
                        role="img" data-enabled={Boolean(provider.enabled)} className="llm-provider-directory__status" />
                    </button>
                  </li>
                );
              })}
            </ul>
            {!entries.length ? <p role="status" className="text-xs text-muted-foreground">没有匹配的服务商</p> : null}
          </CardContent>
        </>
      ) : (
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm text-muted-foreground">添加服务商后，就可以登记模型并分配给任务</p>
          <div className="ml-auto flex items-center gap-2">
            <Button type="button" icon={Plus} size="sm" disabled={busy} onClick={onAdd}>添加服务商</Button>
            {currencyControl}
          </div>
        </CardContent>
      )}
    </Card>
  );
}
