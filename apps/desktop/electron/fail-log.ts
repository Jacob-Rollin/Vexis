/**
 * Durable local fail log for dogfood diagnosis — no Sentry / no network.
 *
 * Path: `<userData>/logs/fail.log` (Windows Roaming APPDATA \<productName>\logs\fail.log).
 * Rotates when over MAX_BYTES. Redacts obvious secrets. Safe for Free-tier / hobby.
 */
import fs from "node:fs";
import path from "node:path";
import { app, shell } from "electron";
import { redactFailLogText } from "./fail-log-redact";

export { redactFailLogText } from "./fail-log-redact";

const LOG_DIR_NAME = "logs";
/** Stable attach name under branded userData/logs/. */
const LOG_FILE_NAME = "fail.log";
const MAX_BYTES = 512 * 1024; // 512 KiB — keep small for email attach
const KEEP_TAIL_BYTES = 384 * 1024;

let hooksInstalled = false;

function logsDir(): string {
  return path.join(app.getPath("userData"), LOG_DIR_NAME);
}

export function getFailLogPath(): string {
  return path.join(logsDir(), LOG_FILE_NAME);
}

export function getFailLogDir(): string {
  return logsDir();
}

function ensureLogFile(): string {
  const dir = logsDir();
  fs.mkdirSync(dir, { recursive: true });
  const file = getFailLogPath();
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, "", "utf8");
  }
  return file;
}

function rotateIfNeeded(file: string): void {
  try {
    const st = fs.statSync(file);
    if (st.size <= MAX_BYTES) return;
    const fd = fs.openSync(file, "r");
    try {
      const start = Math.max(0, st.size - KEEP_TAIL_BYTES);
      const buf = Buffer.alloc(st.size - start);
      fs.readSync(fd, buf, 0, buf.length, start);
      const text = buf.toString("utf8");
      const cut = text.indexOf("\n");
      const tail = cut >= 0 ? text.slice(cut + 1) : text;
      fs.writeFileSync(
        file,
        `--- rotated ${new Date().toISOString()} (kept last ~${KEEP_TAIL_BYTES} bytes) ---\n${tail}`,
        "utf8",
      );
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    /* best-effort */
  }
}

export type FailLogSource =
  | "main"
  | "renderer"
  | "preload"
  | "updater"
  | "convex"
  | "unknown";

export function appendFailLog(
  source: FailLogSource | string,
  message: string,
  detail?: unknown,
): void {
  try {
    const file = ensureLogFile();
    rotateIfNeeded(file);
    const ts = new Date().toISOString();
    const ver = (() => {
      try {
        return app.getVersion();
      } catch {
        return "?";
      }
    })();
    let extra = "";
    if (detail !== undefined) {
      if (detail instanceof Error) {
        extra = `\n  ${detail.name}: ${redactFailLogText(detail.message)}`;
        if (detail.stack) {
          extra += `\n  ${redactFailLogText(detail.stack).split("\n").slice(0, 12).join("\n  ")}`;
        }
      } else if (typeof detail === "string") {
        extra = `\n  ${redactFailLogText(detail)}`;
      } else {
        try {
          extra = `\n  ${redactFailLogText(JSON.stringify(detail))}`;
        } catch {
          extra = `\n  ${redactFailLogText(String(detail))}`;
        }
      }
    }
    const line = `[${ts}] v${ver} [${source}] ${redactFailLogText(message)}${extra}\n`;
    fs.appendFileSync(file, line, "utf8");
  } catch (err) {
    try {
      console.error("[fail-log] append failed", err);
    } catch {
      /* ignore */
    }
  }
}

/** Install once after userData is branded — catches main-process crashes. */
export function installMainFailLogHooks(): void {
  if (hooksInstalled) return;
  hooksInstalled = true;

  process.on("uncaughtException", (err) => {
    appendFailLog("main", "uncaughtException", err);
    console.error("[main] uncaughtException", err);
  });

  process.on("unhandledRejection", (reason) => {
    appendFailLog("main", "unhandledRejection", reason);
    console.error("[main] unhandledRejection", reason);
  });

  appendFailLog(
    "main",
    `fail-log ready path=${getFailLogPath()} platform=${process.platform}`,
  );
}

export async function revealFailLogFolder(): Promise<boolean> {
  try {
    ensureLogFile();
    const err = await shell.openPath(getFailLogDir());
    return !err;
  } catch {
    return false;
  }
}
