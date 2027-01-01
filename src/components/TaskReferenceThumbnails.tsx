import { useState } from "react";
import { ImageOff, Maximize2 } from "lucide-react";
import type { TaskBody } from "@/api/taskBodyApi";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

function ReferenceThumbnail({ name, thumbnail, index }: { name: string; thumbnail: string; index: number }) {
  const label = `参考图 ${index + 1} · ${name}`;
  const [preview, setPreview] = useState({ source: thumbnail, loaded: false, failed: false, open: false });
  // Reset before committing a different source, even if a later response restores the old image.
  if (preview.source !== thumbnail) setPreview({ source: thumbnail, loaded: false, failed: false, open: false });
  const failed = preview.source === thumbnail && preview.failed;
  const ready = preview.source === thumbnail && preview.loaded && !failed;
  const open = ready && preview.open;
  const setLoaded = () => setPreview(current => current.source === thumbnail ? { ...current, loaded: true } : current);
  const setFailed = () => setPreview(current => current.source === thumbnail ? { ...current, failed: true, open: false } : current);

  return <figure className="min-w-0">
    <Dialog open={open} onOpenChange={value => setPreview(current => current.source === thumbnail
      ? { ...current, open: value && ready } : current)}>
      <DialogTrigger asChild>
        <button type="button" title={name} aria-label={`放大参考图缩略图 · ${name}`} disabled={!ready}
          className="group relative flex aspect-square w-full min-w-0 items-center justify-center overflow-hidden rounded-pallas-md border border-border bg-muted/45 p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default">
          {failed ? <span role="status" className="flex flex-col items-center gap-1 text-[10px] leading-tight text-muted-foreground"><ImageOff className="size-4" aria-hidden />图片不可用</span>
            : <img src={thumbnail} alt={label} className="h-full w-full object-contain" onLoad={setLoaded}
              onError={setFailed} />}
          {ready && <span aria-hidden className="absolute bottom-1 right-1 rounded-sm border bg-card/95 p-0.5 text-foreground"><Maximize2 className="size-3" /></span>}
        </button>
      </DialogTrigger>
      {open && <DialogContent className="gap-3">
        <DialogHeader>
          <DialogTitle>参考图缩略图 · {name}</DialogTitle>
          <DialogDescription>仅放大已保存的缩略图，不提供原图</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 min-w-0 overflow-auto rounded-pallas-md bg-muted/45 p-2">
          <img src={thumbnail} alt={label} className="mx-auto max-h-[60dvh] w-auto max-w-full object-contain" onError={setFailed} />
        </div>
      </DialogContent>}
    </Dialog>
    <figcaption title={name} className="mt-1 line-clamp-2 text-center text-xs leading-snug [overflow-wrap:anywhere]">{name}</figcaption>
  </figure>;
}

/** Inline previews are opt-in cached thumbnails only; never fetch or claim an original. */
export default function TaskReferenceThumbnails({ references, expiryLabel }: { references: NonNullable<TaskBody["references"]>; expiryLabel?: string }) {
  const available = references.flatMap(({ name, thumbnail }, index) =>
    typeof thumbnail === "string" && thumbnail.startsWith("data:image/webp;base64,")
      ? [{ name: typeof name === "string" && name.trim() ? name : `角色 ${index + 1}`, thumbnail, index }] : []);
  if (!available.length) return null;
  return <section aria-label="角色参考图" className="space-y-2">
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <h5 className="text-xs font-medium">角色参考图</h5>
      <span className="text-xs text-muted-foreground">末次请求 · {available.length} 张缩略图</span>
    </div>
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,52px),68px))] gap-2">
      {available.map(reference => <ReferenceThumbnail key={reference.index} {...reference} />)}
    </div>
    {expiryLabel && <p className="text-xs text-muted-foreground">缩略图最晚保留至 {expiryLabel}</p>}
  </section>;
}
