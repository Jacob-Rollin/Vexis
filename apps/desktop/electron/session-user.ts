/**
 * Signed-in Vexis user id known to the Electron main process.
 * Renderer pushes it on login / profile switch so Play can point RetroArch
 * save/state dirs at a user-scoped tree.
 */

let vexisUserId: string | null = null;

export function setVexisUserId(userId: string | null | undefined): void {
  const next = typeof userId === "string" ? userId.trim() : "";
  vexisUserId = next || null;
}

export function getVexisUserId(): string | null {
  return vexisUserId;
}
