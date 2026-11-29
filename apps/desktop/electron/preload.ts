import { contextBridge } from "electron";

contextBridge.exposeInMainWorld("retroConsole", {
  platform: process.platform,
  phase: 1,
});
