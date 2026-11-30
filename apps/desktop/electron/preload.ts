import { contextBridge, ipcRenderer } from "electron";

export type UpdateAvailablePayload = {
  version: string;
  releaseNotes: string | string[] | null;
};

export type UpdateProgressPayload = {
  percent: number;
  transferred: number;
  total: number;
};

export type UpdateDownloadedPayload = {
  version: string;
};

export type UpdateErrorPayload = {
  message: string;
};

contextBridge.exposeInMainWorld("retroConsole", {
  platform: process.platform,
  phase: 1,
  updater: {
    onAvailable: (cb: (payload: UpdateAvailablePayload) => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: UpdateAvailablePayload) =>
        cb(payload);
      ipcRenderer.on("updater:available", listener);
      return () => ipcRenderer.removeListener("updater:available", listener);
    },
    onProgress: (cb: (payload: UpdateProgressPayload) => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: UpdateProgressPayload) =>
        cb(payload);
      ipcRenderer.on("updater:progress", listener);
      return () => ipcRenderer.removeListener("updater:progress", listener);
    },
    onDownloaded: (cb: (payload: UpdateDownloadedPayload) => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: UpdateDownloadedPayload) =>
        cb(payload);
      ipcRenderer.on("updater:downloaded", listener);
      return () => ipcRenderer.removeListener("updater:downloaded", listener);
    },
    onError: (cb: (payload: UpdateErrorPayload) => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: UpdateErrorPayload) =>
        cb(payload);
      ipcRenderer.on("updater:error", listener);
      return () => ipcRenderer.removeListener("updater:error", listener);
    },
    download: () => ipcRenderer.invoke("updater:download") as Promise<boolean>,
    install: () => ipcRenderer.invoke("updater:install") as Promise<boolean>,
    dismiss: () => ipcRenderer.invoke("updater:dismiss") as Promise<boolean>,
  },
});
