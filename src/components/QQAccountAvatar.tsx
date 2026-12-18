import { useEffect, useRef, useState, type ImgHTMLAttributes } from "react";
import { normalizeAvatarAccount, qqAvatarCache } from "@/utils/qqAvatarCache";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "srcSet" | "onError"> & {
  account: number | string;
};

/** A single account identity and source shared by dashboard, picker, cards and dialogs. */
export default function QQAccountAvatar({ account, ...props }: Props) {
  const identity = normalizeAvatarAccount(account);
  return identity ? <AvatarImage key={identity} account={identity} {...props} /> : null;
}

function AvatarImage({ account, style, ...props }: Props & { account: string }) {
  const imageRef = useRef<HTMLImageElement>(null);
  const [source, setSource] = useState<string | undefined>();

  useEffect(() => {
    const image = imageRef.current;
    if (!image) return;
    let intersects = false;
    let release: (() => void) | undefined;
    const syncSource = () => { if (release) setSource(qqAvatarCache.getSource(account)); };
    const unsub = qqAvatarCache.subscribe(account, syncSource);

    function syncVisibility() {
      const shown = intersects && document.visibilityState !== "hidden";
      if (shown && !release) {
        release = qqAvatarCache.show(account);
        syncSource();
      } else if (!shown && release) {
        release();
        release = undefined;
      }
    }

    const observer = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(entries => {
        intersects = entries.some(entry => entry.isIntersecting);
        syncVisibility();
      })
      : undefined;
    if (observer) observer.observe(image);
    else {
      const rect = image.getBoundingClientRect();
      intersects = rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 &&
        rect.top < window.innerHeight && rect.left < window.innerWidth;
      syncVisibility();
    }
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", syncVisibility);
      release?.();
      unsub();
    };
  }, [account]);

  return <img {...props} ref={imageRef} src={source} decoding="async" referrerPolicy="no-referrer"
    loading="lazy" alt={props.alt ?? ""} style={{ ...style, visibility: source ? style?.visibility : "hidden" }}
    onError={() => { if (source) qqAvatarCache.displayError(account, source); }} />;
}
