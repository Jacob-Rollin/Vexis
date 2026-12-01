/**
 * Electron-backed mkdir for per-user RetroArch save/state dirs.
 */

import { app } from "electron";
import fs from "node:fs";
import {
  buildUserSaveRoots,
  type UserSaveRoots,
} from "./user-save-paths";

/** Resolve + mkdir user-scoped RetroArch save/state dirs under app userData. */
export function ensureUserSaveRoots(
  userId: string | null | undefined,
): UserSaveRoots {
  const roots = buildUserSaveRoots(app.getPath("userData"), userId);
  fs.mkdirSync(roots.saves, { recursive: true });
  fs.mkdirSync(roots.states, { recursive: true });
  return roots;
}
