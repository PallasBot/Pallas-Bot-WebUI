import { useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import type { SemanticStyleExamplesData } from "@/api/pallasTypes";
import AiSearchInput from "@/components/ai/AiSearchInput";
import StateBlock from "@/components/StateBlock";
import SegTabs from "@/components/SegTabs";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useExpressionSampleActions, type SampleScope } from "./ExpressionSampleActions";
import ExpressionSampleList from "./ExpressionSampleList";

export default function SemanticStyleExamplesView({
  scope,
  data,
  loading,
  error,
  actions,
}: {
  scope: SampleScope;
  data: SemanticStyleExamplesData | undefined;
  loading: boolean;
  error: unknown;
  actions: ReactNode;
}) {
  const items = data?.items ?? [];
  const [source, setSource] = useState<"all" | "observed" | "self_reflection">("all");
  const [search, setSearch] = useState("");
  const searchField = useRef<HTMLInputElement>(null);
  const sampleActions = useExpressionSampleActions(() => searchField.current);
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const query = search.trim().toLowerCase();
  const hasFilters = !!query || source !== "all";
  const filtered = items.filter((item) =>
    (source === "all" || item.learning_type === source)
    && (!query || [item.trigger_text, item.reply_text].some((value) => value.toLowerCase().includes(query))),
  ).sort((a, b) => (sort === "newest" ? b.created_at - a.created_at : a.created_at - b.created_at));
  return (
    <section className="ai-learning-workspace__sample-panel min-w-0 space-y-3" aria-label="表达样本">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">

          <p className="text-xs text-muted-foreground">样本被收录不代表回复时已引用；搜索仅覆盖已载入的样本（最多 20 组）</p>
        </div>
        {actions}
      </div>
      {items.length ? (
        <div className="ai-learning-workspace__sample-tools">
          <AiSearchInput ref={searchField} className="ai-learning-workspace__sample-search"
            aria-label="搜索已载入样本" placeholder="搜索前句或接话" value={search} onValueChange={setSearch} />
          <SegTabs ariaLabel="样本来源筛选" value={source} size="toolbar" tone="inset"
            options={[{ value: "all", label: "全部" }, { value: "observed", label: "真人接话" }, { value: "self_reflection", label: "牛牛复盘" }]}
            listClassName="ai-growth-tabs ai-learning-sample-sources"
            onValueChange={(value) => setSource(value as typeof source)} />
          <Select value={sort} onValueChange={(value: typeof sort) => setSort(value)}>
            <SelectTrigger className="w-auto min-w-0" aria-label="样本排序"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">最新优先</SelectItem>
              <SelectItem value="oldest">最早优先</SelectItem>
            </SelectContent>
          </Select>
        </div>
      ) : null}
      {data && !error ? (
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground">
          <span role="status">
            {hasFilters ? `匹配 ${filtered.length} 组 · ` : ""}已载入 {items.length} / {data.total} 组
          </span>
          {hasFilters ? <Button type="button" variant="ghost" size="sm" className="h-8 px-2" icon={X}
            onClick={() => { setSearch(""); setSource("all"); searchField.current?.focus(); }}>清除筛选</Button> : null}
        </div>
      ) : null}
      <StateBlock loading={loading} error={error} empty={!filtered.length}
        emptyText={items.length ? "没有匹配的样本" : "暂无表达样本"}>
        <ExpressionSampleList
          label="本群样本" items={filtered} scope={scope} actions={sampleActions} query={query}
          className="-mx-3 border-y sm:-mx-4"
        />
      </StateBlock>
      {sampleActions.dialogs}
    </section>
  );
}
