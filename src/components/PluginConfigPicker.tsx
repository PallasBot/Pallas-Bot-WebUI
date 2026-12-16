import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import PluginIcon from "@/components/PluginIcon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export type PluginConfigChoice = {
  id: string;
  label: string;
  module: string;
  iconUrl?: string;
};

const RECENT_CONFIGS_KEY = "pallas_plugin_config_recent_v1";
const RECENT_LIMIT = 5;

function readRecent(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(RECENT_CONFIGS_KEY) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return [...new Set(saved.filter((item): item is string => typeof item === "string" && Boolean(item)))].slice(0, RECENT_LIMIT);
  } catch {
    return [];
  }
}

type Props = {
  currentId: string;
  choices: PluginConfigChoice[];
  disabled?: boolean;
  onSelect: (id: string) => void;
};

export default function PluginConfigPicker({ currentId, choices, disabled, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState(readRecent);
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState(currentId);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!currentId || !choices.some((choice) => choice.id === currentId)) return;
    // Record the actual route, not the requested destination (it may have been blocked by a draft).
    const next = [currentId, ...readRecent().filter((id) => id !== currentId)].slice(0, RECENT_LIMIT);
    setRecent(next);
    try { localStorage.setItem(RECENT_CONFIGS_KEY, JSON.stringify(next)); } catch { /* optional storage */ }
  }, [currentId, choices]);

  const needle = query.trim().toLowerCase();
  const byId = new Map(choices.map((item) => [item.id, item]));
  const recentItems = needle ? [] : recent.flatMap((id) => {
    const item = byId.get(id);
    return item ? [item] : [];
  });
  const recentIds = new Set(recentItems.map((item) => item.id));
  const otherItems = choices.filter((item) => !recentIds.has(item.id) && (
    !needle || [item.label, item.id, item.module].some((field) => field.toLowerCase().includes(needle))
  ));
  const visibleItems = [...recentItems, ...otherItems];
  const activeIndex = Math.max(0, visibleItems.findIndex((item) => item.id === activeId));
  const activeItem = visibleItems[activeIndex];

  function changeOpen(next: boolean) {
    if (next && disabled) return;
    setOpen(next);
    if (next) {
      setQuery("");
      setActiveId(currentId);
    }
  }

  function choose(id: string) {
    if (disabled) return;
    setOpen(false);
    if (id !== currentId) onSelect(id);
  }

  function onSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || !activeItem) return;
    if (event.key === "Enter") {
      event.preventDefault();
      choose(activeItem.id);
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const delta = event.key === "ArrowDown" ? 1 : -1;
    const next = (activeIndex + delta + visibleItems.length) % visibleItems.length;
    setActiveId(visibleItems[next].id);
    document.getElementById(`${listId}-option-${next}`)?.scrollIntoView?.({ block: "nearest" });
  }

  function renderGroup(label: string, items: PluginConfigChoice[], offset: number) {
    if (!items.length) return null;
    return (
      <div role="group" aria-label={label} className="space-y-1">
        <div aria-hidden="true" className="px-1 pt-1 text-xs font-medium text-muted-foreground">{label}</div>
        {items.map((item, index) => {
          const current = item.id === currentId;
          const focused = item.id === activeItem?.id;
          return (
            <div
              key={item.id}
              id={`${listId}-option-${offset + index}`}
              role="option"
              aria-selected={current}
              data-highlighted={focused || undefined}
              className="plugin-config-picker__option flex min-h-9 min-w-0 cursor-pointer items-center gap-2 rounded-[var(--control-foundation-radius,var(--radius-control,8px))] border border-transparent px-2 py-1.5 text-sm"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(item.id)}
            >
              <PluginIcon pluginId={item.id} iconUrl={item.iconUrl} size="md" />
              <span className="min-w-0 flex-1 truncate" title={item.label}>{item.label}</span>
              {item.id !== item.label ? (
                <span className="max-w-[36%] shrink-0 truncate font-mono text-xs text-muted-foreground" title={item.id}>{item.id}</span>
              ) : null}
              {current ? <Check className="size-4 shrink-0" aria-label="当前插件" /> : null}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <Popover open={open && !disabled} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="plugin-config-dialog__switch-button shrink-0" disabled={disabled}>
          切换插件
          <ChevronDown className="size-3.5" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={12}
        aria-label="快速切换插件"
        className="plugin-config-picker w-[min(360px,calc(100vw-24px))] space-y-2 p-2.5"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          inputRef.current?.focus();
        }}
      >
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 z-[1] size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={inputRef}
            role="combobox"
            aria-expanded={open}
            aria-autocomplete="list"
            aria-controls={listId}
            aria-activedescendant={activeItem ? `${listId}-option-${activeIndex}` : undefined}
            aria-label="搜索要切换的插件"
            placeholder="搜索插件名称、模块…"
            autoComplete="off"
            value={query}
            className="pl-8"
            onChange={(event) => { setQuery(event.target.value); setActiveId(""); }}
            onKeyDown={onSearchKey}
          />
        </div>
        <div id={listId} role="listbox" aria-label="可切换插件" className="plugin-config-picker__options space-y-2 overflow-y-auto px-0.5">
          {renderGroup("最近打开", recentItems, 0)}
          {renderGroup(needle ? "搜索结果" : recentItems.length ? "其他插件" : "全部插件", otherItems, recentItems.length)}
        </div>
        {!visibleItems.length ? <p role="status" className="px-1 py-2 text-sm text-muted-foreground">没有匹配的插件。</p> : null}
        <div aria-hidden="true" className="border-t border-[var(--border)] px-0.5 pt-2 text-xs text-muted-foreground">
          ↑↓ 选择 · Enter 切换 · Esc 关闭
        </div>
      </PopoverContent>
    </Popover>
  );
}
