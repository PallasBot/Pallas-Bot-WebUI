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

function describeChoice({ id, label, module }: PluginConfigChoice): string {
  return label === (module || id) ? label : `${label}（${module || id}）`;
}

function getResultColumns(list: HTMLElement | null): number {
  // Floating content can shrink independently of the viewport. Read its actual grid columns.
  return Math.max(1, list ? getComputedStyle(list).gridTemplateColumns.trim().split(/\s+/).length : 1);
}

export function nextPluginOptionIndex(index: number, key: string, count: number, columns: number): number {
  if (count <= 1) return 0;
  if (key === "ArrowLeft") return (index - 1 + count) % count;
  if (key === "ArrowRight") return (index + 1) % count;
  if (count <= columns) return (index + (key === "ArrowUp" ? -1 : 1) + count) % count;
  const col = index % columns;
  if (key === "ArrowUp") {
    if (index >= columns) return index - columns;
    const last = (Math.ceil(count / columns) - 1) * columns + col;
    return last < count ? last : last - columns;
  }
  if (index + columns < count) return index + columns;
  // The next row can be incomplete; continue at its rightmost available tile.
  if (Math.floor(index / columns) + 1 < Math.ceil(count / columns)) return count - 1;
  return col;
}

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
  const visibleItems = needle ? choices.filter((item) => (
    [item.label, item.id, item.module].some((field) => field.toLowerCase().includes(needle))
  )) : choices;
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
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || !activeItem ||
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === "Enter") {
      event.preventDefault();
      choose(activeItem.id);
      return;
    }
    const horizontal = event.key === "ArrowLeft" || event.key === "ArrowRight";
    // Left/right stay native while editing the query. Up/down always navigate the results.
    if ((horizontal && query !== "") || (!horizontal && event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
    event.preventDefault();
    const list = listRef.current;
    const next = nextPluginOptionIndex(activeIndex, event.key, visibleItems.length, getResultColumns(list));
    setActiveId(visibleItems[next].id);
    const option = document.getElementById(`${listId}-option-${next}`);
    if (list && option) {
      // Move only the results; scrollIntoView can also scroll the surrounding editor/dialog.
      const bounds = list.getBoundingClientRect();
      const item = option.getBoundingClientRect();
      if (item.top < bounds.top) list.scrollTop += item.top - bounds.top;
      else if (item.bottom > bounds.bottom) list.scrollTop += item.bottom - bounds.bottom;
    }
  }

  return (
    <Popover open={open && !disabled} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="plugin-config-dialog__switch-button shrink-0 font-normal text-[length:var(--console-control-font-size,14px)]" disabled={disabled}>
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
        className="plugin-config-picker flex w-[min(560px,calc(100vw-24px))] flex-col gap-2 p-2.5"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          inputRef.current?.focus({ preventScroll: true });
        }}
      >
        <div className="relative shrink-0">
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
        {recentItems.length ? (
          <section className="plugin-config-picker__recent" aria-label="最近使用">
            <div className="plugin-config-picker__section-title">最近使用</div>
            <div className="plugin-config-picker__recent-items">
              {recentItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="plugin-config-picker__recent-button"
                  aria-current={item.id === currentId || undefined}
                  title={describeChoice(item)}
                  onClick={() => choose(item.id)}
                >
                  <PluginIcon pluginId={item.id} iconUrl={item.iconUrl} size="sm" loading="lazy" verifyLocalPng />
                  <span className="min-w-0 truncate">{item.label}</span>
                </button>
              ))}
            </div>
          </section>
        ) : null}
        <div className="plugin-config-picker__section-title flex shrink-0 items-baseline gap-1" aria-hidden="true">
          {needle ? "搜索结果" : "全部插件"}
          <span className="font-normal tabular-nums text-muted-foreground">（{visibleItems.length}）</span>
        </div>
        <div ref={listRef} id={listId} role="listbox" aria-label="可切换插件" className="plugin-config-picker__options min-h-0 overflow-y-auto">
          {visibleItems.map((item, index) => (
            <div
              key={item.id}
              id={`${listId}-option-${index}`}
              role="option"
              aria-label={describeChoice(item)}
              aria-selected={item.id === currentId}
              data-highlighted={item.id === activeItem?.id || undefined}
              className="plugin-config-picker__option"
              title={describeChoice(item)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(item.id)}
            >
              <PluginIcon pluginId={item.id} iconUrl={item.iconUrl} size="md" loading="lazy" verifyLocalPng />
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {item.id === currentId ? <Check className="size-3.5 shrink-0" aria-hidden="true" /> : null}
            </div>
          ))}
        </div>
        {!visibleItems.length ? <p role="status" className="shrink-0 px-1 py-2 text-sm text-muted-foreground">没有匹配的插件</p> : null}
        <div aria-hidden="true" className="plugin-config-picker__shortcuts hidden shrink-0 sm:flex">
          <span><kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd> 移动</span>
          <span><kbd>Enter</kbd> 切换</span>
          <span><kbd>Esc</kbd> 关闭</span>
        </div>
      </PopoverContent>
    </Popover>
  );
}
