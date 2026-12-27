import "./task-list-layout.css";

// Shared task-list surface roles. Dividers use the same quiet theme token as other console cards.
export const taskListStyles = {
  header: "border-b border-[var(--surface-divider)]",
  // A standalone list supplies its own row padding. Other first children keep the card inset.
  content: "ai-task-content min-w-0 space-y-3 p-3 sm:p-5 has-[>.ai-task-list-plain:first-child]:pt-0 sm:has-[>.ai-task-list-plain:first-child]:pt-0",
  plainListBody: "ai-task-list-plain",
  list: "divide-y divide-[var(--surface-divider)]",
  row: "flex min-w-0 flex-col gap-1 px-1 py-3 text-sm sm:px-2",
  rowWide: "lg:flex-row lg:items-center lg:justify-between lg:gap-3",
  adaptiveRow: "flex min-w-0 flex-wrap items-end gap-x-3 gap-y-1 px-1 py-3 text-sm sm:px-2",
  rowSummary: "min-w-0 flex-1 basis-auto",
  actions: "flex shrink-0 flex-wrap justify-end gap-1",
  detailWorkspace: "ai-task-detail-workspace grid min-w-0 items-start gap-3",
  navigation: "ai-task-detail-navigation hidden min-w-0 space-y-1",
  navigationItem: "block w-full min-w-0 rounded-pallas-md border border-transparent px-3 py-2.5 text-left text-sm hover:bg-pallas-muted/20 aria-current:border-[var(--foundation-panel-edge)] aria-current:bg-[var(--foundation-inset-fill)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring",
  detail: "ai-task-detail min-w-0 [overflow-wrap:anywhere]",
  detailHeader: "ai-task-detail-header flex items-center justify-between gap-2 border-b border-[var(--surface-divider)] p-3",
  empty: "rounded-pallas-md border border-dashed border-[var(--foundation-panel-edge)] px-3 py-6 text-center text-sm text-muted-foreground",
} as const;
