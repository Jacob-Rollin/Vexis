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
};

/** Probe slots 0..count-1 for existing state files. */
export function listStateSlots(
  statesDir: string,
  contentBasename: string,
  count = 3,
): StateSlotInfo[] {
  const n = Math.max(1, Math.min(10, Math.floor(count)));
  const out: StateSlotInfo[] = [];
  for (let slot = 0; slot < n; slot++) {
    const filePath = stateFilePath(statesDir, contentBasename, slot);
    let exists = false;
    let mtimeMs: number | null = null;
    try {
      const st = fs.statSync(filePath);
      if (st.isFile()) {
        exists = true;
        mtimeMs = st.mtimeMs;
      }
    } catch {
      // missing
    }
    out.push({ slot, exists, mtimeMs, path: filePath });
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
