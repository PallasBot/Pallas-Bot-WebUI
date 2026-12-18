import { useEffect, useRef, useState } from "react";
import { pluginThumbnailUrl } from "@/utils/pluginIconUrl";

import { acquirePluginAsset, decodePluginAsset, peekPluginAsset, publicPluginImageKey, rejectPluginAsset } from "@/utils/pluginAssetCache";

export { isCompletePng } from "@/utils/pluginAssetCache";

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
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [verified, setVerified] = useState<{ key: string; url: string } | null>(null);
  const [visible, setVisible] = useState(false);
  const iconRef = useRef<HTMLSpanElement>(null);
  const resolvedUrl = pluginThumbnailUrl(iconUrl || "") || null;
  const cacheKey = verifyLocalPng ? publicPluginImageKey(resolvedUrl) : null;
  const needsVerification = Boolean(cacheKey);
  const cachedUrl = cacheKey ? peekPluginAsset(cacheKey) : null;
  const imageSrc = cacheKey
    ? cachedUrl || (verified?.key === cacheKey ? verified.url : null)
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
    if (!cacheKey || (loading === "lazy" && !visible && !cachedUrl)) return;
    const request = acquirePluginAsset(cacheKey);
    let active = true;
    void request.promise.then((url) => {
      if (active && url) setVerified({ key: cacheKey, url });
    });
    return () => {
      active = false;
      request.release();
      setVerified(null);
    };
  }, [cacheKey, visible, loading]);

  useEffect(() => {
    setFailedSrc(null);
  }, [pluginId, iconUrl]);

  const defaultSize = size === "xl" ? 26 : size === "lg" ? 22 : size === "sm" ? 11 : 14;
  const boxSize = size === "xl" ? 48 : size === "lg" ? 40 : size === "sm" ? 18 : 22;

  return (
    <span ref={iconRef} className={`plugin-icon plugin-icon--${size}`} aria-hidden>
      {imageSrc && failedSrc !== imageSrc ? (
        <img
          key={imageSrc}
          className="plugin-icon__img"
          src={imageSrc}
          alt={label || pluginId}
          width={boxSize}
          height={boxSize}
          loading={loading}
          decoding="async"
          onError={() => {
            if (cacheKey) rejectPluginAsset(cacheKey, imageSrc);
            setFailedSrc(imageSrc);
          }}
          onLoad={(event) => {
            const image = event.currentTarget;
            // A successful response can still contain a broken or incomplete image.
            if (typeof image.decode === "function") {
              const loadedSrc = image.currentSrc;
              void (cacheKey ? decodePluginAsset(cacheKey, imageSrc, image) : image.decode()).catch(() => {
                if (cacheKey) rejectPluginAsset(cacheKey, imageSrc);
                if (image.isConnected && image.currentSrc === loadedSrc) setFailedSrc(imageSrc);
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
