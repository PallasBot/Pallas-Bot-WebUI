/// <reference types="vite/client" />
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react-swc";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv, type UserConfig } from "vite";
import { fontsourceWoff2Only } from "./src/build/fontsourceWoff2Only";
import { isWebuiDevTag, shortenWebuiDevTag } from "./src/utils/webuiDevTag";
import { precompressStatic } from "./src/build/precompressStatic";
import { resolveConsoleVersionMetadata } from "./scripts/write-console-version.mjs";

const reactSrc = fileURLToPath(new URL("./src", import.meta.url));

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as {
  version: string;
};

/** 发版 tag 为 v*（CONSOLE_VERSION）；本地 package.json 无前缀时补 v 以对齐 tag */
function webuiVersionForDefine(raw: string): string {
  const s = raw.trim();
  if (!s) return s;
  if (isWebuiDevTag(s)) return shortenWebuiDevTag(s);
  if (/^v/i.test(s)) return `v${s.slice(1)}`;
  if (/^\d/.test(s)) return `v${s}`;
  return s;
}

/** 与现有控件一致 */
const BASE = "/pallas/";

/** 不把字体仓库化，也不让浏览器向第三方字体服务发请求。 */
function optionalMiSans() {
  const directory = new URL("./public/fonts/misans/", import.meta.url);
  const fonts = [
    ["MiSans-VF.woff2", "woff2"],
    ["MiSans-VF.ttf", "truetype"],
  ] as const;
  const font = fonts.find(([file]) => existsSync(new URL(file, directory)));
  if (!font) return {
    name: "pallas-misans",
    transformIndexHtml: () => [{
      tag: "link",
      injectTo: "head-prepend" as const,
      attrs: { rel: "preload", as: "style", href: BASE + "fonts/misans/font.css" },
    }, {
      tag: "meta",
      injectTo: "head" as const,
      attrs: { name: "pallas-font-css", content: BASE + "fonts/misans/font.css" },
    }],
  };
  if (!existsSync(new URL("LICENSE.pdf", directory))) {
    throw new Error("MiSans 缺少官方许可文件：public/fonts/misans/LICENSE.pdf");
  }
  const [filename, format] = font;
  return {
    name: "pallas-misans",
    transformIndexHtml: () => [{
      tag: "style",
      injectTo: "head" as const,
      children: '@font-face{font-family:"Pallas MiSans";src:url("' + BASE + "fonts/misans/" + filename
        + '") format("' + format + '");font-weight:150 700;font-style:normal;font-display:swap}',
    }],
  };
}

function resolveDevProxyTarget(env: Record<string, string>): string {
  const explicit = (env.VITE_PROXY_TARGET ?? process.env.VITE_PROXY_TARGET ?? "").trim();
  if (explicit) return explicit;
  const port = (env.VITE_PROXY_PORT ?? process.env.VITE_PROXY_PORT ?? "8088").trim() || "8088";
  for (const infos of Object.values(os.networkInterfaces())) {
    if (!infos) continue;
    for (const ni of infos) {
      if (ni.family !== "IPv4" || ni.internal) continue;
      const addr = ni.address?.trim();
      if (!addr || addr.startsWith("169.254.")) continue;
      return `http://${addr}:${port}`;
    }
  }
  return `http://127.0.0.1:${port}`;
}

export default defineConfig(async ({ mode, command }): Promise<UserConfig> => {
  const metadata = await resolveConsoleVersionMetadata({ packageVersion: pkg.version });
  const env = loadEnv(mode, process.cwd(), "");
  const devProxyTarget = resolveDevProxyTarget(env);

  return {
    base: BASE,
    define: {
      __WEBUI_VERSION__: JSON.stringify(webuiVersionForDefine(metadata.version)),
      __WEBUI_BUILD__: JSON.stringify({ ...metadata, serving: command === "serve" }),
    },
    plugins: [
      {
        name: "console-version",
        generateBundle() {
          this.emitFile({ type: "asset", fileName: "console-version.json", source: JSON.stringify(metadata, null, 2) });
        },
      },
      {
        name: "fontsource-woff2-only",
        enforce: "pre",
        transform(code, id) {
          const transformed = fontsourceWoff2Only(code, id);
          return transformed === null ? null : { code: transformed, map: null };
        },
      },
      tailwindcss(),
      react(),
      optionalMiSans(),
      precompressStatic(),
    ],
    resolve: {
      alias: {
        "@": reactSrc,
      },
    },
    server: {
      port: 5173,
      proxy: {
        "/pallas/api": { target: devProxyTarget, changeOrigin: true },
        "/pallas/fonts/misans/font.css": { target: devProxyTarget, changeOrigin: true },
        "/pallas/fonts/misans/MiSans-VF-": { target: devProxyTarget, changeOrigin: true },
        "/pallas/store-assets": { target: devProxyTarget, changeOrigin: true },
        "/pallas/plugin-assets": { target: devProxyTarget, changeOrigin: true },
        "/pallas/assets": { target: devProxyTarget, changeOrigin: true },
        "/pallas/_pallas_ui": { target: devProxyTarget, changeOrigin: true },
        "/pallas/favicon.png": { target: devProxyTarget, changeOrigin: true },
        // /pallas/login 由 Vite SPA 承接；仅 logout / API 走 Bot
        "/pallas/logout": { target: devProxyTarget, changeOrigin: true },
        "/protocol": { target: devProxyTarget, changeOrigin: true },
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes("node_modules")) return;
            if (
              id.includes("node_modules/react-dom") ||
              id.includes("node_modules/react/") ||
              id.includes("node_modules/scheduler")
            ) {
              return "vendor-react";
            }
            if (id.includes("@radix-ui/") || id.includes("node_modules/cmdk/")) return "vendor-ui";
            if (id.includes("react-router")) return "vendor-router";
            if (id.includes("@tanstack")) return "vendor-query";
            if (id.includes("lucide-react")) return "vendor-lucide";
            if (id.includes("marked") || id.includes("dompurify")) return "vendor-markdown";
            if (id.includes("graphology")) return "vendor-graph";
            if (id.includes("@fontsource")) return "vendor-fonts";
            if (id.includes("date-fns") || id.includes("react-day-picker")) return "vendor-date";
            if (id.includes("axios")) return "vendor-http";
          },
        },
      },
    },
  };
});
