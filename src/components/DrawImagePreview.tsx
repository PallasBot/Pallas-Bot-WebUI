import { useState } from "react";
import { Download, ImageOff, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function DrawImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  return failed
    ? <div role="status" className="flex h-full min-h-24 items-center justify-center gap-1 text-xs text-muted-foreground"><ImageOff className="size-4" aria-hidden />图片不可用</div>
    : <img loading="lazy" src={src} alt={alt} className={className} onError={() => setFailed(true)} />;
}

export default function DrawImagePreview({ thumbnail, original, download, label, previewClassName }: {
  thumbnail: string;
  original: string;
  download: string;
  label: string;
  previewClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" aria-label={`放大${label}`} onClick={() => setOpen(true)}
      className={`group relative flex w-full min-w-0 items-center justify-center overflow-hidden rounded-pallas-md bg-muted/45 ${previewClassName || "aspect-square"}`}>
      <DrawImage key={thumbnail} src={thumbnail} alt={label} className="h-full w-full object-contain" />
      <span aria-hidden className="absolute bottom-2 right-2 rounded-pallas-md border bg-card p-1.5 text-foreground"><Maximize2 className="size-4" /></span>
    </button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="gap-3">
        <DialogHeader>
          <DialogTitle>绘图预览</DialogTitle>
          <DialogDescription>{label}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 min-w-0 overflow-auto rounded-pallas-md bg-muted/45">
          <DrawImage key={original} src={original} alt={label} className="mx-auto max-h-[65dvh] max-w-full object-contain" />
        </div>
        <Button asChild variant="outline" className="self-end"><a href={download} download><Download className="size-4" aria-hidden />下载原图</a></Button>
      </DialogContent>
    </Dialog>
  </>;
}
