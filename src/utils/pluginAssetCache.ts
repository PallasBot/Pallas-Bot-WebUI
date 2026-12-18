// A bounded, document-local cache for public plugin thumbnails only.
// Retain the Blob URL rather than rebuilding it on each route mount.
const MAX_IDLE_ENTRIES = 128;
const MAX_IDLE_BYTES = 16 * 1024 * 1024;
const MAX_AGE_MS = 120_000;

interface AssetRequest {
  key: string;
  controller: AbortController;
  promise: Promise<string | null>;
  refs: number;
  url: string | null;
  bytes: number;
  expiresAt: number;
  decode: Promise<void> | null;
}

const requests = new Map<string, AssetRequest>();

export function publicPluginImageKey(src: string | null): string | null {
  if (!src) return null;
  try {
    const url = new URL(src, window.location.href);
    if (url.origin !== window.location.origin ||
      !/^\/pallas\/(?:plugin-assets|store-assets)\//.test(url.pathname) ||
      !/\.(?:png|jpe?g|webp)$/i.test(url.pathname) ||
      [...url.searchParams.keys()].some((key) => key !== "pb_thumb" && key !== "pb_icon_v")) return null;
    // Fragments don't identify different network content; preserve revision queries.
    url.hash = "";
    return url.href;
  } catch {
    return null;
  }
}

export function isCompletePng(bytes: Uint8Array): boolean {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  const end = [0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130];
  return bytes.length > signature.length + end.length &&
    signature.every((value, index) => bytes[index] === value) &&
    end.every((value, index) => bytes[bytes.length - end.length + index] === value);
}

function checkedImageType(bytes: Uint8Array): string | null {
  // The Bot serves PNG thumbnails even when the source URL ends in .jpg/.webp.
  // Older Bot versions may return the original format instead.
  if (isCompletePng(bytes)) return "image/png";
  if (bytes.length > 4 && bytes[0] === 255 && bytes[1] === 216 &&
    bytes[bytes.length - 2] === 255 && bytes[bytes.length - 1] === 217) return "image/jpeg";
  if (bytes.length >= 12 &&
    [82, 73, 70, 70].every((x, i) => bytes[i] === x) &&
    [87, 69, 66, 80].every((x, i) => bytes[i + 8] === x)) {
    const declared = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true);
    return declared === bytes.length - 8 ? "image/webp" : null;
  }
  return null;
}

function remove(entry: AssetRequest) {
  if (requests.get(entry.key) === entry) requests.delete(entry.key);
  entry.controller.abort();
  if (entry.url) {
    URL.revokeObjectURL(entry.url);
    entry.url = null;
  }
}

function trimIdle() {
  let count = 0;
  let bytes = 0;
  for (const entry of requests.values()) {
    if (entry.refs) continue;
    if (!entry.url || entry.expiresAt <= Date.now()) {
      remove(entry);
      continue;
    }
    count += 1;
    bytes += entry.bytes;
  }
  // Map insertion order is LRU order; actively displayed icons are never revoked.
  for (const entry of requests.values()) {
    if (count <= MAX_IDLE_ENTRIES && bytes <= MAX_IDLE_BYTES) break;
    if (entry.refs) continue;
    count -= 1;
    bytes -= entry.bytes;
    remove(entry);
  }
}

function touch(entry: AssetRequest) {
  requests.delete(entry.key);
  requests.set(entry.key, entry);
}

export function peekPluginAsset(key: string): string | null {
  const entry = requests.get(key);
  return entry && entry.url && entry.expiresAt > Date.now() ? entry.url : null;
}

export function acquirePluginAsset(key: string) {
  trimIdle();
  let entry = requests.get(key);
  if (!entry) {
    const controller = new AbortController();
    const request: AssetRequest = {
      key, controller, refs: 0, url: null, bytes: 0, expiresAt: 0, decode: null,
      promise: Promise.resolve(null),
    };
    request.promise = (async () => {
      for (const cache of ["default", "reload"] as const) {
        if (controller.signal.aborted) return null;
        try {
          // These are public asset routes. Do not send session cookies or follow redirects.
          const response = await fetch(key, { cache, signal: controller.signal, credentials: "omit", redirect: "error" });
          if (!response.ok) return null;
          const buffer = await response.arrayBuffer();
          if (controller.signal.aborted) return null;
          const type = checkedImageType(new Uint8Array(buffer));
          if (!type) continue;
          request.url = URL.createObjectURL(new Blob([buffer], { type }));
          request.bytes = buffer.byteLength;
          const control = response.headers?.get("cache-control") || "";
          request.expiresAt = /\b(?:private|no-store)\b/i.test(control) ? 0 : Date.now() + MAX_AGE_MS;
          return request.url;
        } catch {
          if (controller.signal.aborted) return null;
        }
      }
      return null;
    })();
    requests.set(key, request);
    entry = request;
  }
  entry.refs += 1;
  touch(entry);
  const current = entry;
  return {
    promise: current.promise,
    release() {
      current.refs -= 1;
      if (current.refs === 0 && (!current.url || current.expiresAt <= Date.now())) remove(current);
      trimIdle();
    },
  };
}

// An image that passes structural checks can still fail browser decoding.
export function decodePluginAsset(key: string, url: string, image: HTMLImageElement): Promise<void> {
  const entry = requests.get(key);
  if (!entry || entry.url !== url) return image.decode();
  if (!entry.decode) entry.decode = image.decode();
  return entry.decode;
}

export function rejectPluginAsset(key: string, url: string) {
  const entry = requests.get(key);
  if (!entry || entry.url !== url) return;
  entry.expiresAt = 0;
  // Keep active leases until their render cleanup; do not revoke other mounted icons.
  if (!entry.refs) remove(entry);
}

export function clearPluginAssetCache() {
  for (const entry of requests.values()) remove(entry);
}
