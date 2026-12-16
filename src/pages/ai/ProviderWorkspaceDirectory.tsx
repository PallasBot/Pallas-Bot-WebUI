import { useState } from "react";
import { Cloud, HardDrive, Plus, Search } from "lucide-react";
import type { LlmProviderRow } from "@/api/console";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function ProviderWorkspaceDirectory({
  providers,
  selectedIndex,
  creating,
  busy,
  onChoose,
  onAdd,
}: {
  providers: LlmProviderRow[];
  selectedIndex: number | null;
  creating: boolean;
  busy: boolean;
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
          <div className="llm-provider-directory__compact">
            <Select
              value={selected ? String(selectedIndex) : ""}
              disabled={busy}
              onValueChange={(value) => onChoose(Number(value))}
            >
              <SelectTrigger aria-label="切换提供方" className="min-w-0">
                <SelectValue placeholder={creating ? "新增提供方" : "选择提供方"} />
              </SelectTrigger>
              <SelectContent align="start">
                {providers.map((provider, index) => (
                  <SelectItem key={provider.id} value={String(index)}>
                    {provider.id}{provider.enabled ? "" : "（已停用）"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button type="button" variant="secondary" size="sm" icon={Plus} disabled={busy} onClick={onAdd}>
              添加提供方
            </Button>
          </div>
          <CardContent className="llm-provider-directory__desktop">
            <div className="llm-provider-directory__head">
              <h2>提供方 <span>{providers.length}</span></h2>
              <Button type="button" variant="ghost" size="icon" icon={Plus} aria-label="添加提供方" disabled={busy} onClick={onAdd} />
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input type="search" className="pl-9" aria-label="搜索提供方" placeholder="搜索提供方或模型"
                value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            <ul aria-label="提供方列表" className="llm-provider-directory__rows">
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
            {!entries.length ? <p role="status" className="text-xs text-muted-foreground">没有匹配的提供方。</p> : null}
          </CardContent>
        </>
      ) : (
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm text-muted-foreground">添加提供方后，就可以登记模型并分配给任务。</p>
          <Button type="button" icon={Plus} disabled={busy} onClick={onAdd}>添加提供方</Button>
        </CardContent>
      )}
    </Card>
  );
}
