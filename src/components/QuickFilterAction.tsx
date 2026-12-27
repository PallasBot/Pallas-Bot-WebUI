import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import QuickFilterDialog from "@/components/QuickFilterDialog";

/** Invoke only from the chosen, currently visible message body; no body is retained here. */
export default function QuickFilterAction({ sourceText, botId, groupId, ariaLabel = "添加过滤词" }: {
  sourceText: string;
  botId: string | number | null;
  groupId: string | number | null;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  return <>
    <Button variant="ghost" size="sm" className="shrink-0 px-2" icon={Plus} aria-label={ariaLabel}
      onClick={() => setOpen(true)}>添加过滤词</Button>
    {open && <QuickFilterDialog open={open} onOpenChange={setOpen} sourceText={sourceText}
      botId={botId} groupId={groupId} />}
  </>;
}
