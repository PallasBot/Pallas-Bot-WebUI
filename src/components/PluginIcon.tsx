import { useEffect, useRef, useState } from "react";
import { pluginThumbnailUrl } from "@/utils/pluginIconUrl";

// The browser can successfully decode a partial PNG returned by a proxy.
// Only local plugin assets are fetched here; remote icons keep native image loading.
function isLocalPluginPng(src: string | null): boolean {
  if (!src) return false;
  try {
    const url = new URL(src, window.location.href);
    return url.origin === window.location.origin &&
      (url.pathname.startsWith("/pallas/plugin-assets/") || url.pathname.startsWith("/pallas/store-assets/")) &&
      url.pathname.toLowerCase().endsWith(".png");
  } catch {
    return false;
  }
}

export function isCompletePng(bytes: Uint8Array): boolean {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  const end = [0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130];
  return bytes.length > signature.length + end.length &&
    signature.every((value, index) => bytes[index] === value) &&
    end.every((value, index) => bytes[bytes.length - end.length + index] === value);
}

interface PngRequest {
  controller: AbortController;
  promise: Promise<string | null>;
  refs: number;
  url: string | null;
}

const pngRequests = new Map<string, PngRequest>();

function acquirePng(src: string) {
  const key = new URL(src, window.location.href).href;
  let entry = pngRequests.get(key);
  if (!entry) {
    const controller = new AbortController();
    const request: PngRequest = {
      controller,
      refs: 0,
      url: null,
      promise: Promise.resolve(null),
    };
    request.promise = (async () => {
      for (const cache of ["default", "reload"] as const) {
        if (controller.signal.aborted) return null;
        try {
          const response = await fetch(key, { cache, signal: controller.signal, credentials: "same-origin", redirect: "error" });
          if (!response.ok) return null;
          const bytes = await response.arrayBuffer();
          if (controller.signal.aborted) return null;
          if (!isCompletePng(new Uint8Array(bytes))) continue;
          request.url = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
          return request.url;
        } catch {
          // Network interruption can also truncate a response. Retry once unless aborted.
          if (controller.signal.aborted) return null;
        }
      }
      return null;
    })();
    pngRequests.set(key, request);
    entry = request;
  }
  entry.refs += 1;
  const current = entry;
  return {
    promise: current.promise,
    release() {
      current.refs -= 1;
      if (current.refs === 0) {
        pngRequests.delete(key);
        current.controller.abort();
        if (current.url) URL.revokeObjectURL(current.url);
      }
    },
  };
}

function PluginDefaultIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      className="plugin-default-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 22v-5" />
      <path d="M9 8V2" />
      <path d="M15 8V2" />
      <path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z" />
    </svg>
  );
}

export default function PluginIcon({
  pluginId = "",
  label = "",
  iconUrl,
  size = "md",
  loading = "eager",
  verifyLocalPng = false,
}: {
  pluginId?: string;
  label?: string;
  iconUrl?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
  loading?: "eager" | "lazy";
  verifyLocalPng?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const [verified, setVerified] = useState<{ key: string; url: string } | null>(null);
  const [visible, setVisible] = useState(false);
  const iconRef = useRef<HTMLSpanElement>(null);
  const resolvedUrl = pluginThumbnailUrl(iconUrl || "") || null;
  const needsVerification = verifyLocalPng && isLocalPluginPng(resolvedUrl);
  const imageSrc = needsVerification
    ? verified?.key === resolvedUrl ? verified.url : null
    : resolvedUrl;

  useEffect(() => {
    if (!needsVerification || loading !== "lazy" || !iconRef.current) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "100px" });
    observer.observe(iconRef.current);
    return () => observer.disconnect();
  }, [needsVerification, loading]);

  useEffect(() => {
    if (!needsVerification || !resolvedUrl || (loading === "lazy" && !visible)) return;
    const request = acquirePng(resolvedUrl);
    let active = true;
    void request.promise.then((url) => {
      if (active && url) setVerified({ key: resolvedUrl, url });
    });
    return () => {
      active = false;
      request.release();
      setVerified(null);
    };
  }, [needsVerification, resolvedUrl, visible, loading]);

  useEffect(() => {
    setImgFailed(false);
  }, [pluginId, iconUrl]);

  const defaultSize = size === "xl" ? 26 : size === "lg" ? 22 : size === "sm" ? 11 : 14;
  const boxSize = size === "xl" ? 48 : size === "lg" ? 40 : size === "sm" ? 18 : 22;

  return (
    <span ref={iconRef} className={`plugin-icon plugin-icon--${size}`} aria-hidden>
      {imageSrc && !imgFailed ? (
        <img
          key={imageSrc}
          className="plugin-icon__img"
          src={imageSrc}
          alt={label || pluginId}
          width={boxSize}
          height={boxSize}
          loading={loading}
          decoding="async"
          onError={() => setImgFailed(true)}
          onLoad={(event) => {
            const image = event.currentTarget;
            // A successful response can still contain a broken or incomplete image.
            if (typeof image.decode === "function") {
              const loadedSrc = image.currentSrc;
              void image.decode().catch(() => {
                if (image.isConnected && image.currentSrc === loadedSrc) setImgFailed(true);
              });
            }
          }}
        />
      ) : (
        <span className="plugin-icon__fallback">
          <PluginDefaultIcon size={defaultSize} />
        </span>
      )}
    </span>
  );
}
