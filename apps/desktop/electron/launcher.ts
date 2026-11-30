import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { shell } from "electron";
import {
  expectedCoreNames,
  isRetroArchPath,
  LEGACY_DEFAULT_ARGS,
  resolveCoreForRom,
} from "./cores";
import { loadSettings } from "./settings";
import { markPlayed, type LocalGame, loadLibrary } from "./library";

/** How long we wait to see if RetroArch exits immediately (silent failure). */
const STABLE_MS = 1800;

export type LaunchResult = {
  ok: boolean;
  mode: "emulator" | "associate" | "error";
  message: string;
  game: LocalGame | null;
  /** True when Play needs the setup wizard / Settings → Emulator. */
  needsSetup?: boolean;
  /** True when RetroArch needs a core path / `-L` for this system. */
  needsCore?: boolean;
};

/**
 * Quote-aware `{rom}` / `{core}` expansion.
 * Paths are substituted raw; wrap placeholders in quotes in the template
 * (`-L "{core}" "{rom}"`) so spaces survive tokenization.
 */
export function expandArgs(
  template: string,
  vars: { rom: string; core?: string },
): string[] {
  let replaced = template.replaceAll("{rom}", vars.rom);
  if (vars.core != null) {
    replaced = replaced.replaceAll("{core}", vars.core);
  }
  const tokens: string[] = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(replaced))) {
    tokens.push(m[1] ?? m[2] ?? m[3] ?? "");
  }
  return tokens.filter((t) => t.length > 0);
}

function isLegacyDefaultArgs(args: string): boolean {
  const t = args.trim();
  return t.length === 0 || t === LEGACY_DEFAULT_ARGS || t === "{rom}";
}

function buildArgv(
  emulatorPath: string,
  romPath: string,
  romExt: string,
  template: string,
):
  | { ok: true; args: string[]; corePath: string | null; usedAutoCore: boolean }
  | { ok: false; needsCore: true; message: string } {
  const wantsCoreToken = template.includes("{core}");
  const autoCore =
    isRetroArchPath(emulatorPath) &&
    (isLegacyDefaultArgs(template) || wantsCoreToken);

  let corePath: string | null = null;
  if (autoCore || wantsCoreToken) {
    corePath = resolveCoreForRom(emulatorPath, romExt);
  }

  if (isRetroArchPath(emulatorPath) && isLegacyDefaultArgs(template)) {
    if (!corePath) {
      const names = expectedCoreNames(romExt);
      const coresDir = path.join(path.dirname(emulatorPath), "cores");
      const hint =
        names.length > 0
          ? `Install one of: ${names.map((n) => n + " (libretro)").join(", ")} via RetroArch Online Updater → Core Downloader, or set Arguments to -L "{core}" "{rom}" / a full core path in Settings → Emulator.`
          : `Set Arguments in Settings → Emulator to include -L "path\\to\\core.dll" "{rom}".`;
      return {
        ok: false,
        needsCore: true,
        message: `No libretro core found for ${romExt || "this ROM"} under ${coresDir}. ${hint}`,
      };
    }
    // Prefer argv array (no shell) — correct for paths with spaces.
    return {
      ok: true,
      args: ["-L", corePath, romPath],
      corePath,
      usedAutoCore: true,
    };
  }

  if (wantsCoreToken && !corePath) {
    return {
      ok: false,
      needsCore: true,
      message: `Arguments use {core} but no matching core was found next to the emulator for ${romExt}. Install a core or replace {core} with a full .dll path.`,
    };
  }

  return {
    ok: true,
    args: expandArgs(template || LEGACY_DEFAULT_ARGS, {
      rom: romPath,
      core: corePath ?? "",
    }),
    corePath,
    usedAutoCore: false,
  };
}

function waitForStableProcess(
  child: ChildProcess,
  ms: number,
): Promise<{ alive: boolean; code: number | null; err: Error | null }> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (
      alive: boolean,
      code: number | null,
      err: Error | null,
    ) => {
      if (settled) return;
      settled = true;
      resolve({ alive, code, err });
    };

    child.once("error", (err) => finish(false, null, err));
    child.once("exit", (code) => finish(false, code ?? 0, null));

    // Already exited before listeners (rare race).
    if (child.exitCode != null || child.signalCode != null) {
      finish(false, child.exitCode, null);
      return;
    }

    setTimeout(() => finish(true, null, null), ms);
  });
}

/** Launch via configured emulator with RetroArch-aware defaults. */
export async function launchGame(gameId: string): Promise<LaunchResult> {
  const games = loadLibrary();
  const game = games.find((g) => g.id === gameId) ?? null;
  if (!game) {
    return {
      ok: false,
      mode: "error",
      message: "Game not found in local library.",
      game: null,
    };
  }

  if (!fs.existsSync(game.filePath)) {
    return {
      ok: false,
      mode: "error",
      message: `ROM file missing: ${game.filePath}`,
      game,
    };
  }

  const settings = loadSettings();
  const emu = settings.emulatorPath.trim();

  if (emu && !fs.existsSync(emu)) {
    return {
      ok: false,
      mode: "error",
      needsSetup: true,
      message: `Emulator not found at ${emu}. Re-run Setup or browse to retroarch.exe in Settings → Emulator.`,
      game,
    };
  }

  if (emu && fs.existsSync(emu)) {
    const built = buildArgv(
      emu,
      game.filePath,
      game.extension,
      settings.emulatorArgs,
    );
    if (!built.ok) {
      return {
        ok: false,
        mode: "error",
        needsCore: true,
        message: built.message,
        game,
      };
    }

    const cwd = path.dirname(path.resolve(emu));
    try {
      const child = spawn(emu, built.args, {
        detached: true,
        stdio: "ignore",
        windowsHide: false,
        shell: false,
        cwd,
      });

      const stable = await waitForStableProcess(child, STABLE_MS);
      if (!stable.alive) {
        const detail = stable.err
          ? stable.err.message
          : `process exited immediately (code ${stable.code ?? "?"})`;
        return {
          ok: false,
          mode: "error",
          needsCore: isRetroArchPath(emu),
          message: `Emulator failed to stay running: ${detail}. RetroArch usually needs -L <core> plus the ROM. Current args: ${built.args.join(" ")}. Check Settings → Emulator (core path / Online Updater cores).`,
          game,
        };
      }

      // Keep the emulator process after Electron quits.
      child.unref();

      const updated = markPlayed(gameId);
      const coreNote = built.corePath
        ? ` · core ${path.basename(built.corePath)}`
        : "";
      return {
        ok: true,
        mode: "emulator",
        message: `Launched with ${emu}${coreNote}`,
        game: updated ?? game,
      };
    } catch (err) {
      const message =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Failed to spawn emulator.";
      return { ok: false, mode: "error", message, game };
    }
  }

  return {
    ok: false,
    mode: "error",
    needsSetup: true,
    message:
      "No emulator path set. Finish Setup or open Settings → Emulator, browse to RetroArch (retroarch.exe), then try Play again.",
    game,
  };
}

/** Optional OS association path kept for advanced Settings use. */
export async function launchViaAssociation(
  gameId: string,
): Promise<LaunchResult> {
  const games = loadLibrary();
  const game = games.find((g) => g.id === gameId) ?? null;
  if (!game) {
    return {
      ok: false,
      mode: "error",
      message: "Game not found in local library.",
      game: null,
    };
  }
  const errMsg = await shell.openPath(game.filePath);
  if (errMsg) {
    return {
      ok: false,
      mode: "error",
      message: errMsg,
      game,
    };
  }
  const updated = markPlayed(gameId);
  return {
    ok: true,
    mode: "associate",
    message: "Opened via OS file association.",
    game: updated ?? game,
  };
}
