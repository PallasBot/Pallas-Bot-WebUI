/**
 * Lightweight SVG displacement-map generator and device-local toggle for optional
 * liquid glass edge refraction. Mounts a hidden SVG filter on Chromium browsers
 * that support `backdrop-filter: url(#...)`; Safari/WebKit uses the specular CSS layer.
 */

const SVG_ID = "pallas-liquid-refraction-svg";
const STORAGE_KEY = "pallas_liquid_refraction_v1";
export const LIQUID_REFRACTION_FILTER_ID = "pallas-liquid-refraction-pill";

const listeners = new Set<() => void>();

export interface RefractionMapResult {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  scale: number;
}

function roundedRectSdf(px: number, py: number, hw: number, hh: number, radius: number): number {
  const qx = Math.abs(px) - (hw - radius);
  const qy = Math.abs(py) - (hh - radius);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
}

export function buildCapsuleRefractionMap(width = 360, height = 64, radius = 28, bezel = 14, resolution = 0.5): RefractionMapResult {
  const mw = Math.max(1, Math.round(width * resolution));
  const mh = Math.max(1, Math.round(height * resolution));
  const r = Math.max(0, Math.min(radius, Math.min(width, height) / 2));
  const b = Math.max(1, bezel);
  const hw = width / 2;
  const hh = height / 2;
  const eps = 0.5;
  const data = new Uint8ClampedArray(mw * mh * 4);
  const sdf = (px: number, py: number) => roundedRectSdf(px, py, hw, hh, r);

  let idx = 0;
  for (let j = 0; j < mh; j++) {
    const cy = (j + 0.5) / resolution - hh;
    for (let i = 0; i < mw; i++) {
      const cx = (i + 0.5) / resolution - hw;
      const depth = -sdf(cx, cy);
      if (depth >= b) {
        data[idx] = 128;
        data[idx + 1] = 128;
      } else {
        const t = 1 - Math.max(0, depth) / b;
        const mag = t ** 1.6;
        const gx = (sdf(cx + eps, cy) - sdf(cx - eps, cy)) / (2 * eps);
        const gy = (sdf(cx, cy + eps) - sdf(cx, cy - eps)) / (2 * eps);
        const len = Math.hypot(gx, gy) || 1;
        data[idx] = 128 + Math.round((-gx / len) * mag * 127);
        data[idx + 1] = 128 + Math.round((-gy / len) * mag * 127);
      }
      data[idx + 2] = 128;
      data[idx + 3] = 255;
      idx += 4;
    }
  }
  return { width: mw, height: mh, data, scale: Math.round(b * 1.45) };
}

export function supportsBackdropSvgRefraction(): boolean {
  if (typeof navigator === "undefined" || typeof CSS === "undefined") return false;
  if (!CSS.supports?.("backdrop-filter", `url(#${LIQUID_REFRACTION_FILTER_ID})`)) return false;
  const ua = navigator.userAgent;
  const isChromium = /Chrome|Chromium|Edg|OPR/.test(ua) && !/Firefox/.test(ua);
  const isIosWebKit = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  return isChromium && !isIosWebKit;
}

export function readLiquidRefraction(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeLiquidRefraction(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(STORAGE_KEY, "1");
    else localStorage.removeItem(STORAGE_KEY);
  } catch { /* keep runtime state usable even when storage is restricted */ }
  listeners.forEach((listener) => listener());
}

export function subscribeLiquidRefraction(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

let cachedDataUrl: string | null = null;

function createMapDataUrl(map: RefractionMapResult): string | null {
  if (cachedDataUrl) return cachedDataUrl;
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = map.width;
  canvas.height = map.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const imageData = ctx.createImageData(map.width, map.height);
  imageData.data.set(map.data);
  ctx.putImageData(imageData, 0, 0);
  cachedDataUrl = canvas.toDataURL("image/png");
  return cachedDataUrl;
}

export function syncLiquidRefractionFilter(enabled: boolean): boolean {
  if (typeof document === "undefined") return false;
  const existing = document.getElementById(SVG_ID);
  if (!enabled) {
    existing?.remove();
    return false;
  }
  if (existing) return true;
  const map = buildCapsuleRefractionMap();
  const href = createMapDataUrl(map);
  if (!href) return false;

  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.id = SVG_ID;
  svg.setAttribute("aria-hidden", "true");
  svg.style.cssText = "position:fixed;width:0;height:0;pointer-events:none;overflow:hidden";

  const defs = document.createElementNS(ns, "defs");
  const filter = document.createElementNS(ns, "filter");
  filter.id = LIQUID_REFRACTION_FILTER_ID;
  filter.setAttribute("x", "0%");
  filter.setAttribute("y", "0%");
  filter.setAttribute("width", "100%");
  filter.setAttribute("height", "100%");
  filter.setAttribute("color-interpolation-filters", "sRGB");

  const feImage = document.createElementNS(ns, "feImage");
  feImage.setAttribute("href", href);
  feImage.setAttribute("preserveAspectRatio", "none");
  feImage.setAttribute("result", "refractionMap");

  const feDisp = document.createElementNS(ns, "feDisplacementMap");
  feDisp.setAttribute("in", "SourceGraphic");
  feDisp.setAttribute("in2", "refractionMap");
  feDisp.setAttribute("scale", String(map.scale));
  feDisp.setAttribute("xChannelSelector", "R");
  feDisp.setAttribute("yChannelSelector", "G");

  filter.append(feImage, feDisp);
  defs.append(filter);
  svg.append(defs);
  document.body?.append(svg);
  return true;
}
