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
  const listRef = useRef<HTMLDivElement>(null);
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
    const list = listRef.current;
    const option = document.getElementById(`${listId}-option-${next}`);
    if (list && option) {
      // Move only the results; scrollIntoView can also scroll the surrounding editor/dialog.
      const bounds = list.getBoundingClientRect();
      const item = option.getBoundingClientRect();
      if (item.top < bounds.top) list.scrollTop += item.top - bounds.top;
      else if (item.bottom > bounds.bottom) list.scrollTop += item.bottom - bounds.bottom;
    }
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
              className="plugin-config-picker__option flex min-h-9 min-w-0 cursor-pointer items-center gap-2 rounded-[var(--control-foundation-radius,var(--radius-control,8px))] border border-transparent px-2 py-1 text-sm"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(item.id)}
            >
              <PluginIcon pluginId={item.id} iconUrl={item.iconUrl} size="sm" />
              <span className="min-w-0 flex-1 truncate" title={item.label}>{item.label}</span>
              {item.id !== item.label ? (
                <span className="max-w-[36%] shrink-0 truncate font-mono text-xs text-muted-foreground" title={item.module || item.id}>{item.module || item.id}</span>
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
      {/* Keep the scrollable results inside the surrounding modal's scroll lock. */}
      <PopoverContent
        portalled={false}
        align="end"
        collisionPadding={12}
        aria-label="快速切换插件"
        className="plugin-config-picker flex w-[min(360px,calc(100vw-24px))] flex-col gap-1.5 p-2.5"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          inputRef.current?.focus({ preventScroll: true });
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
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveId("");
              if (listRef.current) listRef.current.scrollTop = 0;
            }}
            onKeyDown={onSearchKey}
          />
        </div>
        <div ref={listRef} id={listId} role="listbox" aria-label="可切换插件" className="plugin-config-picker__options min-h-0 space-y-1.5 overflow-y-auto px-0.5">
          {renderGroup("最近打开", recentItems, 0)}
          {renderGroup(needle ? "搜索结果" : recentItems.length ? "其他插件" : "全部插件", otherItems, recentItems.length)}
        </div>
        {!visibleItems.length ? <p role="status" className="px-1 py-2 text-sm text-muted-foreground">没有匹配的插件。</p> : null}
        <div aria-hidden="true" className="hidden shrink-0 border-t border-[var(--border)] px-0.5 pt-1.5 text-xs text-muted-foreground sm:block">
          ↑↓ 选择 · Enter 切换 · Esc 关闭
        </div>
      </PopoverContent>
    </Popover>
  );
}
