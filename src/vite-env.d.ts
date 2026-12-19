/// <reference types="vite/client" />

declare const __WEBUI_VERSION__: string;
declare const __WEBUI_BUILD__: {
  version: string;
  commit: string;
  channel: "release" | "development" | "modified" | "unknown";
  build_time: string;
  serving: boolean;
};

declare module "*.css" {}
declare module "*.png?url" {
  const src: string;
  export default src;
}
