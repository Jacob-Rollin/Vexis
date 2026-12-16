/** Routes that paint unlocks / catalog — skip fat medals subs elsewhere. */
export function medalsPathNeedsLiveData(
  pathname: string | null | undefined,
): boolean {
  if (!pathname) return false;
  const path = pathname.split("?")[0] || "";
  if (path === "/medals" || path.startsWith("/medals/")) return true;
  if (path === "/profile" || path.startsWith("/profile/")) return true;
  // CF Workers SPA rewrite keeps handle in the bar but mounts /profile-shell.
  if (path === "/profile-shell" || path.startsWith("/profile-shell/")) {
    return true;
  }
  return false;
}
