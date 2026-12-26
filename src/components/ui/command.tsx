import * as React from "react";
import { Command as CommandPrimitive, useCommandState } from "cmdk";
import { Search } from "lucide-react";
import { SearchClearButton } from "@/components/SearchInput";
import { useImeDraft } from "@/hooks/useImeText";

import { cn } from "@/lib/utils";

const Command = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive>
>(({ className, ...props }, ref) => (
  <CommandPrimitive
    ref={ref}
    className={cn(
      "flex h-full w-full flex-col overflow-hidden rounded-[var(--radius-control,8px)] bg-popover text-popover-foreground",
      className,
    )}
    {...props}
  />
));
Command.displayName = CommandPrimitive.displayName;

const CommandInput = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Input>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Input>
>(({ className, value, onValueChange, ...props }, ref) => {
  const [localValue, setLocalValue] = React.useState("");
  const query = value ?? localValue;
  const ime = useImeDraft();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const setRef = React.useCallback((node: HTMLInputElement | null) => {
    inputRef.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  }, [ref]);
  const update = (next: string) => {
    if (value === undefined) setLocalValue(next);
    onValueChange?.(next);
  };
  return (
    <div className="flex items-center border-b border-[var(--control-edge)] px-3" cmdk-input-wrapper="">
      <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" aria-hidden />
      <CommandPrimitive.Input
        {...props}
        ref={setRef}
        value={ime.draft ?? query}
        onValueChange={(next) => { if (ime.change(next)) update(next); }}
        onCompositionStart={(event) => {
          ime.start(event.currentTarget.value);
          props.onCompositionStart?.(event);
        }}
        onCompositionEnd={(event) => {
          const next = event.currentTarget.value;
          if (ime.end(next) && next !== query) update(next);
          props.onCompositionEnd?.(event);
        }}
        onKeyDown={(event) => {
          if (!ime.handlesKey(event)) props.onKeyDown?.(event);
        }}
        className={cn(
          "flex h-10 min-w-0 flex-1 bg-transparent py-3 text-[length:var(--console-control-font-size,14px)] outline-none placeholder:text-[length:var(--console-control-font-size,14px)] placeholder:text-[var(--console-placeholder-color)] disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
      />
      {/* 保留尾部空间，输入变化时布局不跳动。 */}
      <div className="ml-1 size-7 shrink-0">
        {query && !props.disabled && !props.readOnly ? (
          <SearchClearButton onClear={() => {
            update("");
            inputRef.current?.focus({ preventScroll: true });
          }} />
        ) : null}
      </div>
    </div>
  );
});
CommandInput.displayName = CommandPrimitive.Input.displayName;

const CommandList = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.List>
>(function CommandList({ className, ...props }, ref) {
  const selectedItemId = useCommandState((state) => state.selectedItemId);
  const listRef = React.useRef<HTMLDivElement | null>(null);
  const updateHighlight = React.useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const selected = selectedItemId ? document.getElementById(selectedItemId) : null;
    const item = selected && list.contains(selected)
      ? selected
      : list.querySelector<HTMLElement>('[data-selected="true"]');
    if (!item) {
      delete list.dataset.commandHighlight;
      return;
    }
    const listRect = list.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();
    list.dataset.commandHighlight = "true";
    list.style.setProperty("--command-highlight-x", `${itemRect.left - listRect.left}px`);
    list.style.setProperty("--command-highlight-y", `${itemRect.top - listRect.top + list.scrollTop}px`);
    list.style.setProperty("--command-highlight-width", `${itemRect.width}px`);
    list.style.setProperty("--command-highlight-height", `${itemRect.height}px`);
  }, [selectedItemId]);

  const setRef = React.useCallback((node: HTMLDivElement | null) => {
    listRef.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
  }, [ref]);

  React.useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    updateHighlight();
    const selected = selectedItemId ? document.getElementById(selectedItemId) : null;
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateHighlight);
    observer?.observe(list);
    if (selected && list.contains(selected)) observer?.observe(selected);
    window.addEventListener("resize", updateHighlight);
    list.addEventListener("scroll", updateHighlight);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateHighlight);
      list.removeEventListener("scroll", updateHighlight);
    };
  }, [selectedItemId, updateHighlight]);

  return (
    <CommandPrimitive.List
      ref={setRef}
      className={cn("command-list max-h-[min(18rem,50vh)] overflow-y-auto overflow-x-hidden", className)}
      {...props}
    />
  );
});
CommandList.displayName = CommandPrimitive.List.displayName;

const CommandEmpty = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Empty>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Empty>
>((props, ref) => (
  <CommandPrimitive.Empty ref={ref} className="py-6 text-center text-sm text-[var(--text-muted)]" {...props} />
));
CommandEmpty.displayName = CommandPrimitive.Empty.displayName;

const CommandGroup = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Group>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Group>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.Group
    ref={ref}
    className={cn(
      "overflow-hidden p-1 text-foreground [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-[var(--text-muted)]",
      className,
    )}
    {...props}
  />
));
CommandGroup.displayName = CommandPrimitive.Group.displayName;

const CommandSeparator = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.Separator
    ref={ref}
    className={cn("-mx-1 h-px bg-[color-mix(in_srgb,var(--text)_10%,transparent)]", className)}
    {...props}
  />
));
CommandSeparator.displayName = CommandPrimitive.Separator.displayName;

const CommandItem = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Item>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.Item
    ref={ref}
    className={cn(
      "relative z-[1] flex cursor-default select-none items-center gap-2 rounded-[calc(var(--radius-control,8px)-2px)] px-2 py-1.5 text-xs outline-none data-[disabled=true]:pointer-events-none data-[selected=true]:bg-transparent data-[selected=true]:text-foreground data-[disabled=true]:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
      className,
    )}
    {...props}
  />
));
CommandItem.displayName = CommandPrimitive.Item.displayName;

function CommandShortcut({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={cn("ml-auto text-xs tracking-widest text-[var(--text-muted)]", className)} {...props} />
  );
}
CommandShortcut.displayName = "CommandShortcut";

export {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandShortcut,
  CommandSeparator,
};
