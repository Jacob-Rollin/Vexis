/**
 * Per signed-in Vexis user RetroArch save / savestate directories (pure helpers).
 *
 * Isolation is local filesystem only (no Appwrite Storage required):
 *   <userData>/users/<safeUserId>/saves
 *   <userData>/users/<safeUserId>/states
 *
 * Guest / signed-out play uses the `local` scope so BYO ROMs still get a
 * predictable tree without mixing into another account's states.
 *
 * Electron `ensureUserSaveRoots` lives in `user-save-paths-fs.ts` so Node
 * unit tests never import `electron`.
 */

import fs from "node:fs";
import path from "node:path";

/** Safe folder segment for Appwrite user ids (or guest). */
export function sanitizeUserScopeId(
  userId: string | null | undefined,
): string {
  const raw = (userId ?? "").trim();
  if (!raw) return "local";
  const safe = raw.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
  return safe || "local";
}

export type UserSaveRoots = {
  userScopeId: string;
  saves: string;
  states: string;
};

/** Pure path builder — unit-tested without Electron. */
export function buildUserSaveRoots(
  userDataRoot: string,
  userId: string | null | undefined,
): UserSaveRoots {
  const userScopeId = sanitizeUserScopeId(userId);
  const base = path.join(userDataRoot, "users", userScopeId);
  return {
    userScopeId,
    saves: path.join(base, "saves"),
    states: path.join(base, "states"),
  };
}

/**
 * RetroArch state file for slot N beside a content basename.
 * Slot 0 → `.state`; slot n → `.stateN` (libretro convention).
 */
export function stateFileNameForSlot(
  contentBasename: string,
  slot: number,
): string {
  const base = contentBasename.trim() || "content";
  if (slot <= 0) return `${base}.state`;
  return `${base}.state${slot}`;
}

/** Absolute path to a state file under a states root (flat — sort disabled). */
export function stateFilePath(
  statesDir: string,
  contentBasename: string,
  slot: number,
): string {
  return path.join(statesDir, stateFileNameForSlot(contentBasename, slot));
}

export type StateSlotInfo = {
  slot: number;
  exists: boolean;
  mtimeMs: number | null;
  path: string;
  /** Absolute path to RA savestate thumbnail (.png) when present. */
  thumbPath?: string | null;
};

/**
 * RetroArch writes `<statefile>.png` beside the slot (e.g. `Game.state.png`,
 * `Game.state1.png`). Soft-null when missing.
 */
export function resolveStateSlotThumbnail(statePath: string): string | null {
  const p = (statePath || "").trim();
  if (!p) return null;
  const candidates = [`${p}.png`];
  // Some builds use `.state.png` / `.stateN.png` already covered by `${p}.png`.
  for (const file of candidates) {
    try {
      const st = fs.statSync(file);
      if (st.isFile() && st.size > 0) return file;
    } catch {
      // missing
    }
  }
  return null;
}

/**
 * Resolve a slot file under the states root. Prefers the flat libretro path;
 * if missing, walks one level of subdirs (core / content-dir sort leftovers)
 * and picks the newest matching basename.state[N].
 */
export function resolveStateSlotFile(
  statesDir: string,
  contentBasename: string,
  slot: number,
): { path: string; exists: boolean; mtimeMs: number | null; size: number } {
  const preferred = stateFilePath(statesDir, contentBasename, slot);
  const name = stateFileNameForSlot(contentBasename, slot);
  let best: {
    path: string;
    exists: boolean;
    mtimeMs: number | null;
    size: number;
  } = { path: preferred, exists: false, mtimeMs: null, size: 0 };

  const consider = (filePath: string) => {
    try {
      const st = fs.statSync(filePath);
      if (!st.isFile() || st.size <= 0) return;
      if (
        !best.exists ||
        st.mtimeMs > (best.mtimeMs ?? 0) ||
        (st.mtimeMs === best.mtimeMs && st.size > best.size)
      ) {
        best = {
          path: filePath,
          exists: true,
          mtimeMs: st.mtimeMs,
          size: st.size,
        };
      }
    } catch {
      // missing
    }
  };

  consider(preferred);
  try {
    const entries = fs.readdirSync(statesDir, { withFileTypes: true });
    for (const ent of entries) {
      if (!ent.isDirectory()) continue;
      consider(path.join(statesDir, ent.name, name));
    }
  } catch {
    // states dir missing
  }
  return best;
}

/** Probe slots 0..count-1 for existing state files. */
export function listStateSlots(
  statesDir: string,
  contentBasename: string,
  count = 3,
): StateSlotInfo[] {
  const n = Math.max(1, Math.min(10, Math.floor(count)));
  const out: StateSlotInfo[] = [];
  for (let slot = 0; slot < n; slot++) {
    const found = resolveStateSlotFile(statesDir, contentBasename, slot);
    out.push({
      slot,
      exists: found.exists,
      mtimeMs: found.mtimeMs,
      path: found.path,
      thumbPath: found.exists
        ? resolveStateSlotThumbnail(found.path)
        : null,
    });
  }
  return out;
}

/** ROM path → content basename RetroArch uses for `.state` / `.srm` names. */
export function contentBasenameFromRomPath(romPath: string): string {
  const base = path.basename(romPath || "");
  const dot = base.lastIndexOf(".");
  if (dot <= 0) return base || "content";
  return base.slice(0, dot) || "content";
}
