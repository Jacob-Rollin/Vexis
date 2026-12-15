/**
 * Dogfood update policy — pure helpers (safe for node:test without Electron).
 *
 * Floor: clients below DOGFOOD_MIN_VERSION must not keep dogfooding against
 * a newer backend. Raising this constant in a later cut makes *that* build
 * refuse dismiss for anyone still below the new floor — only after they
 * already run a build that includes the raised gate (baked into the binary).
 *
 * Caveat: a client whose version == its own baked floor (typical after each
 * cut) still gets a *dismissible* update when a newer feed ships. Survival
 * until UpdatePrompt (soft-fail + ErrorBoundary) matters more than force for
 * ~11-day-stale installs; instruct NSIS reinstall if they dismiss forever.
 */
/** Force-update floor — bump with each dogfood cut Jacob asks to ship. */
export const DOGFOOD_MIN_VERSION = "0.2.120"; // #386 menu hang / Who's Playing Not Responding polish

/** Parse leading `major.minor.patch` (ignores prerelease / build metadata). */
export function parseSemver(
  version: string,
): [number, number, number] | null {
  const m = String(version)
    .trim()
    .match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** -1 if a < b, 0 if equal, 1 if a > b. Invalid → null. */
export function compareSemver(a: string, b: string): number | null {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return null;
  for (let i = 0; i < 3; i++) {
    if (pa[i]! < pb[i]!) return -1;
    if (pa[i]! > pb[i]!) return 1;
  }
  return 0;
}

export function isBelowDogfoodMin(
  currentVersion: string,
  minVersion: string = DOGFOOD_MIN_VERSION,
): boolean {
  const cmp = compareSemver(currentVersion, minVersion);
  return cmp !== null && cmp < 0;
}

/**
 * Force (non-dismissible) when the installed build is below the dogfood floor
 * and a newer feed target exists. Optional updates above the floor stay
 * dismissible so polish cuts are not hard-blocking.
 */
export function shouldForceUpdate(opts: {
  currentVersion: string;
  availableVersion: string;
  minVersion?: string;
}): boolean {
  const min = opts.minVersion ?? DOGFOOD_MIN_VERSION;
  if (!isBelowDogfoodMin(opts.currentVersion, min)) return false;
  const cmp = compareSemver(opts.currentVersion, opts.availableVersion);
  return cmp !== null && cmp < 0;
}

/**
 * electron-builder portable sets PORTABLE_EXECUTABLE_DIR (and often
 * PORTABLE_EXECUTABLE_FILE). NSIS installs do not.
 */
export function isPortableBuild(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return Boolean(
    env.PORTABLE_EXECUTABLE_DIR || env.PORTABLE_EXECUTABLE_FILE,
  );
}
