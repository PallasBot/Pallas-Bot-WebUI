"use strict";

const { contextBridge, ipcRenderer } = require("electron");

const host = {
  isDesktopHost: true,
  platform: process.platform,
  getStatus: () => ipcRenderer.invoke("desktop:get-status"),
  retry: () => ipcRenderer.invoke("desktop:retry"),
  reload: () => ipcRenderer.invoke("desktop:reload"),
  restartBackend: () => ipcRenderer.invoke("desktop:restart-backend"),
  selectBackendDir: () => ipcRenderer.invoke("desktop:select-backend-dir"),
  openLogs: () => ipcRenderer.invoke("desktop:open-logs"),
  quit: () => ipcRenderer.invoke("desktop:quit"),
  onBackendStatus: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("desktop:backend-status", listener);
    return () => ipcRenderer.removeListener("desktop:backend-status", listener);
  },
};

// Setup credentials are only accepted from the packaged local loading page.
if (process.isMainFrame && location.protocol === "file:" && location.pathname.endsWith("/loading.html")) {
  host.setupLocal = (choice) => ipcRenderer.invoke("desktop:setup-local", choice);
}

contextBridge.exposeInMainWorld("pallasDesktopHost", host);

window.addEventListener("DOMContentLoaded", () => {
  document.documentElement.dataset.pallasDesktop = "true";
});
