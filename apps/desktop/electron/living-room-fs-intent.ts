/**
 * Session intent for living-room exclusive FS.
 *
 * Boot soft-ensure / updater-dismiss settle / taskbar recover must not fight
 * bare F11 (or Settings / IPC) after the user intentionally leaves fullscreen.
 * Matches dogfood floor v0.2.69: soft ensure only when FS is missing — never
 * re-assert after an intentional windowed leave in the same session.
 */

let userLeftLivingRoomFs = false;

/** Record intentional FS on/off (F11, display IPC, Settings Living Room). */
export function noteLivingRoomFsUserIntent(wantFullscreen: boolean): void {
  userLeftLivingRoomFs = !wantFullscreen;
}

export function didUserLeaveLivingRoomFs(): boolean {
  return userLeftLivingRoomFs;
}

/** Alias — intentional F11 / Settings windowed leave this session. */
export function isUserWindowed(): boolean {
  return userLeftLivingRoomFs;
}

/** Soft-ensure may enter FS only when living-room wants it and user has not left. */
export function shouldEnsureLivingRoomFullscreen(opts: {
  wantLivingRoom: boolean;
  alreadyFullscreen: boolean;
  userLeft?: boolean;
}): boolean {
  const left = opts.userLeft ?? userLeftLivingRoomFs;
  if (!opts.wantLivingRoom) return false;
  if (left) return false;
  if (opts.alreadyFullscreen) return false;
  return true;
}

/** @internal tests */
export function _resetLivingRoomFsUserIntentForTests(): void {
  userLeftLivingRoomFs = false;
}
