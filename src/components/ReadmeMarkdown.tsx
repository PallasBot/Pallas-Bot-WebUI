import { useEffect, useRef } from "react";
import { setupReadmeCodeCopyButtons } from "@/utils/readmeCodeCopy";

type Props = {
  html: string;
  /** 默认含 readme-markdown；更新页等自带排版时可整段覆盖。 */
  className?: string;
  enhance?: (root: HTMLElement) => void;
};

/** Markdown HTML 容器：挂载后为代码块补幽灵 Copy。 */
export default function ReadmeMarkdown({
  html,
  className = "readme-markdown markdown-body",
  enhance,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const next = html.trim() ? html : "";
    el.innerHTML = next;
    if (!next) return;
    enhance?.(el);
    return setupReadmeCodeCopyButtons(el);
  }, [html, enhance]);

  return <div ref={rootRef} className={className} />;
}
