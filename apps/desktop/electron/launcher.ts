import { spawn } from "node:child_process";
import fs from "node:fs";
import { shell } from "electron";
import { loadSettings } from "./settings";
import { markPlayed, type LocalGame, loadLibrary } from "./library";

export type LaunchResult = {
  ok: boolean;
  mode: "emulator" | "associate" | "error";
  message: string;
  game: LocalGame | null;
  /** True when Play needs the setup wizard / Settings → Emulator. */
  needsSetup?: boolean;
};

function expandArgs(template: string, romPath: string): string[] {
  const replaced = template.replaceAll("{rom}", romPath);
  // Simple quoted-token split: "path with spaces" or bare tokens.
  const tokens: string[] = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(replaced))) {
    tokens.push(m[1] ?? m[2] ?? m[3] ?? "");
  }
  return tokens.filter((t) => t.length > 0);
}

/** Launch via configured emulator, or OS file association as a stub. */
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
    const args = expandArgs(settings.emulatorArgs || '"{rom}"', game.filePath);
    try {
      const child = spawn(emu, args, {
        detached: true,
        stdio: "ignore",
        windowsHide: false,
      });
      child.unref();
      const updated = markPlayed(gameId);
      return {
        ok: true,
        mode: "emulator",
        message: `Launched with ${emu}`,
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

  // No emulator configured — do not silently open via OS association for Play
  // dogfood; steer the user to the setup wizard.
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
