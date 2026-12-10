import { app, net } from "electron";
import fs from "node:fs";
import path from "node:path";
import { inflateRawSync } from "node:zlib";
import {
  coresDirectory,
  expectedCoreNames,
  normalizeRomExt,
  platformCoreExtension,
} from "./cores";

/** Official Libretro buildbot nightlies — trusted upstream, never bundled in git. */
export const LIBRETRO_BUILDBOT_ORIGIN = "https://buildbot.libretro.com";

export type CoreDownloadPhase =
  | "checking"
  | "downloading"
  | "extracting"
  | "ready"
  | "error";

export type CoreDownloadProgress = {
  phase: CoreDownloadPhase;
  coreName: string;
  /** 0–100 while downloading; otherwise undefined. */
  percent?: number;
  message: string;
};

export type EnsureCoreResult =
  | { ok: true; corePath: string; downloaded: boolean }
  | { ok: false; message: string; retryable: boolean };

type ProgressHandler = (event: CoreDownloadProgress) => void;

let progressHandler: ProgressHandler | null = null;

/** In-flight downloads keyed by core basename — coalesce parallel Play presses. */
const inflight = new Map<string, Promise<EnsureCoreResult>>();

export function setCoreDownloadProgressHandler(
  handler: ProgressHandler | null,
): void {
  progressHandler = handler;
}

function emit(event: CoreDownloadProgress): void {
  try {
    progressHandler?.(event);
  } catch {
    // Renderer must not break main.
  }
}

/** Vexis-managed core cache (writable even when RetroArch lives under Program Files). */
export function managedCoresDirectory(): string {
  return path.join(app.getPath("userData"), "libretro-cores");
}

/**
 * Buildbot platform segment for the running host.
 * @see https://buildbot.libretro.com/nightly/
 */
export function buildbotPlatformPath(): string | null {
  const arch = process.arch;
  if (process.platform === "win32") {
    if (arch === "x64") return "windows/x86_64";
    if (arch === "ia32") return "windows/x86";
    if (arch === "arm64") return "windows/arm64";
    return null;
  }
  if (process.platform === "darwin") {
    if (arch === "arm64") return "apple/osx/arm64";
    if (arch === "x64") return "apple/osx/x86_64";
    return null;
  }
  if (process.platform === "linux") {
    if (arch === "x64") return "linux/x86_64";
    if (arch === "arm64") return "linux/arm64";
    if (arch === "arm") return "linux/armhf";
    return null;
  }
  return null;
}

export function buildbotCoreZipUrl(coreBasename: string): string | null {
  const plat = buildbotPlatformPath();
  if (!plat) return null;
  const ext = platformCoreExtension();
  // e.g. nestopia_libretro.dll.zip
  return `${LIBRETRO_BUILDBOT_ORIGIN}/nightly/${plat}/latest/${coreBasename}${ext}.zip`;
}

function coreFileName(coreBasename: string): string {
  return `${coreBasename}${platformCoreExtension()}`;
}

function findInstalledCore(
  dirs: string[],
  coreBasename: string,
): string | null {
  const file = coreFileName(coreBasename);
  for (const dir of dirs) {
    const full = path.join(dir, file);
    if (fs.existsSync(full)) return full;
  }
  return null;
}

/** Search RetroArch cores/ then Vexis userData cache. */
export function resolveInstalledCore(
  emulatorPath: string,
  romExtension: string,
  consoleSystem?: string | null,
): string | null {
  const names = expectedCoreNames(romExtension, consoleSystem);
  if (names.length === 0) return null;
  const dirs = [coresDirectory(emulatorPath), managedCoresDirectory()];
  for (const name of names) {
    const hit = findInstalledCore(dirs, name);
    if (hit) return hit;
  }
  return null;
}

function canWriteDir(dir: string): boolean {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const probe = path.join(dir, `.vexis-write-${process.pid}`);
    fs.writeFileSync(probe, "ok");
    fs.unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}

function pickWritableCoresDir(emulatorPath: string): string {
  const primary = coresDirectory(emulatorPath);
  if (canWriteDir(primary)) return primary;
  const fallback = managedCoresDirectory();
  fs.mkdirSync(fallback, { recursive: true });
  return fallback;
}

/**
 * Minimal ZIP extractor for Libretro single-core archives (STORE / DEFLATE).
 * Avoids shipping a zip dependency for one-file nightlies.
 */
export function extractLibretroCoreFromZip(
  zipBuf: Buffer,
  destDir: string,
  expectedFileName: string,
): string {
  const SIG = 0x04034b50;
  let offset = 0;
  while (offset + 30 <= zipBuf.length) {
    const sig = zipBuf.readUInt32LE(offset);
    if (sig !== SIG) break;

    const method = zipBuf.readUInt16LE(offset + 8);
    const flags = zipBuf.readUInt16LE(offset + 6);
    if (flags & 0x08) {
      throw new Error("ZIP data descriptor not supported for core extract.");
    }
    const compSize = zipBuf.readUInt32LE(offset + 18);
    const nameLen = zipBuf.readUInt16LE(offset + 26);
    const extraLen = zipBuf.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const name = zipBuf.subarray(nameStart, nameStart + nameLen).toString("utf8");
    const dataStart = nameStart + nameLen + extraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > zipBuf.length) {
      throw new Error("Truncated core ZIP.");
    }
    offset = dataEnd;

    const base = path.basename(name.replace(/\\/g, "/"));
    if (base !== expectedFileName) continue;
    if (base.includes("..") || path.isAbsolute(base)) {
      throw new Error("Unsafe path in core ZIP.");
    }

    const compressed = zipBuf.subarray(dataStart, dataEnd);
    let raw: Buffer;
    if (method === 0) {
      raw = Buffer.from(compressed);
    } else if (method === 8) {
      raw = inflateRawSync(compressed);
    } else {
      throw new Error(`Unsupported ZIP method ${method} for core.`);
    }

    fs.mkdirSync(destDir, { recursive: true });
    const dest = path.join(destDir, base);
    const tmp = `${dest}.part`;
    fs.writeFileSync(tmp, raw);
    fs.renameSync(tmp, dest);
    return dest;
  }

  throw new Error(`Core file ${expectedFileName} not found in ZIP.`);
}

async function downloadZip(
  url: string,
  onPercent: (n: number) => void,
): Promise<Buffer> {
  const res = await net.fetch(url);
  if (!res.ok) {
    throw new Error(`Core download failed (HTTP ${res.status}).`);
  }
  const total = Number(res.headers.get("content-length") || 0);
  const body = res.body;
  if (!body) {
    const buf = Buffer.from(await res.arrayBuffer());
    onPercent(100);
    return buf;
  }

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      received += value.byteLength;
      if (total > 0) {
        onPercent(Math.min(99, Math.round((received / total) * 100)));
      }
    }
  }
  onPercent(100);
  return Buffer.concat(chunks.map((c) => Buffer.from(c)));
}

async function downloadOneCore(
  emulatorPath: string,
  coreBasename: string,
  opts?: { silent?: boolean },
): Promise<EnsureCoreResult> {
  const silent = Boolean(opts?.silent);
  const url = buildbotCoreZipUrl(coreBasename);
  if (!url) {
    return {
      ok: false,
      retryable: false,
      message: `Auto core download is not available on this platform (${process.platform}/${process.arch}).`,
    };
  }

  const file = coreFileName(coreBasename);
  const destDir = pickWritableCoresDir(emulatorPath);
  const friendly = coreBasename.replace(/_libretro$/, "").replace(/_/g, " ");

  if (!silent) {
    emit({
      phase: "downloading",
      coreName: coreBasename,
      percent: 0,
      message: `Getting ${friendly}…`,
    });
  }

  try {
    const zipBuf = await downloadZip(url, (percent) => {
      if (silent) return;
      emit({
        phase: "downloading",
        coreName: coreBasename,
        percent,
        message: `Getting ${friendly}… ${percent}%`,
      });
    });

    if (!silent) {
      emit({
        phase: "extracting",
        coreName: coreBasename,
        message: `Installing ${friendly}…`,
      });
    }

    const corePath = path.resolve(
      extractLibretroCoreFromZip(zipBuf, destDir, file),
    );
    if (!fs.existsSync(corePath)) {
      return {
        ok: false,
        retryable: true,
        message: `Core extract finished but file missing at ${corePath}. Try Play again.`,
      };
    }

    if (!silent) {
      emit({
        phase: "ready",
        coreName: coreBasename,
        percent: 100,
        message: `Ready · ${friendly}`,
      });
    }

    return { ok: true, corePath, downloaded: true };
  } catch (err) {
    const detail =
      err && typeof err === "object" && "message" in err
        ? String((err as { message: string }).message)
        : "Network or extract error.";
    if (!silent) {
      emit({
        phase: "error",
        coreName: coreBasename,
        message: `Couldn’t get ${friendly}. ${detail}`,
      });
    }
    return {
      ok: false,
      retryable: true,
      message: `Couldn’t download ${friendly}. Check your connection and try Play again. (${detail})`,
    };
  }
}

/**
 * Ensure a preferred libretro core exists for this ROM extension.
 * Downloads the first missing preferred core from the Libretro buildbot.
 */
export async function ensureCoreForRom(
  emulatorPath: string,
  romExtension: string,
  consoleSystem?: string | null,
): Promise<EnsureCoreResult> {
  const ext = normalizeRomExt(romExtension);
  const names = expectedCoreNames(ext, consoleSystem);

  if (names.length === 0) {
    return {
      ok: false,
      retryable: false,
      message:
        ext === ".zip" || ext === ".7z"
          ? `Archive ${ext} is ambiguous — set Arguments in Settings → Emulator to include -L with a core path.`
          : `No preferred core mapped for ${ext || "this ROM"}.`,
    };
  }

  emit({
    phase: "checking",
    coreName: names[0]!,
    message: "Checking emulator core…",
  });

  const existing = resolveInstalledCore(emulatorPath, ext, consoleSystem);
  if (existing) {
    return { ok: true, corePath: path.resolve(existing), downloaded: false };
  }

  // Try preferred cores in order. On 404, fall through to the next candidate;
  // other errors (network) surface immediately so Play can retry.
  let lastFail: EnsureCoreResult | null = null;
  for (const name of names) {
    const cached = findInstalledCore(
      [coresDirectory(emulatorPath), managedCoresDirectory()],
      name,
    );
    if (cached) {
      return { ok: true, corePath: path.resolve(cached), downloaded: false };
    }

    let pending = inflight.get(name);
    if (!pending) {
      pending = downloadOneCore(emulatorPath, name).finally(() => {
        inflight.delete(name);
      });
      inflight.set(name, pending);
    }
    const result = await pending;
    if (result.ok) return result;
    lastFail = result;
    if (/HTTP 404/i.test(result.message)) continue;
    return result;
  }

  return (
    lastFail ?? {
      ok: false,
      retryable: true,
      message: `No libretro core available for ${ext}. Try Play again.`,
    }
  );
}

/** Curated first-run set — common 8/16-bit + handheld cores. */
export const CURATED_CORE_BASENAMES = [
  "nestopia_libretro",
  "snes9x_libretro",
  "gambatte_libretro",
  "mgba_libretro",
  "genesis_plus_gx_libretro",
  "mupen64plus_next_libretro",
  "melonds_libretro",
] as const;

/**
 * Best-effort silent prefetch after setup. Failures are ignored — Play will retry.
 */
export async function prefetchCuratedCores(
  emulatorPath: string,
): Promise<void> {
  if (!emulatorPath.trim() || !fs.existsSync(emulatorPath)) return;
  for (const name of CURATED_CORE_BASENAMES) {
    const hit = findInstalledCore(
      [coresDirectory(emulatorPath), managedCoresDirectory()],
      name,
    );
    if (hit) continue;
    try {
      await downloadOneCore(emulatorPath, name, { silent: true });
    } catch {
      // Soft — leave for on-demand Play.
    }
  }
}
