/**
 * Account dropdown column jumps for pad focus.
 * Spatial row-band often skips the Weekly Bounties stack on the right;
 * callers force Left/Right (and LT/RT) via these helpers.
 */

/** True when focus id is a Weekly Bounty card inside the account menu. */
export function isAccountBountyFocusId(id: string): boolean {
  return id.startsWith("account-bounty-");
}

/** True when focus id is an account-menu control (menu or bounty). */
export function isAccountMenuFocusId(id: string): boolean {
  return id.startsWith("account-");
}

/**
 * Resolve D-pad Left/Right override while the account menu is open.
 * Returns a target id, `false` to consume with no move, or `undefined` to
 * fall through to spatial picking (Up/Down, etc.).
 */
export function accountMenuColumnJump(
  direction: "up" | "down" | "left" | "right",
  fromId: string,
  firstBountyId: string | null,
): string | false | void {
  if (!isAccountMenuFocusId(fromId)) return;
  if (direction === "right" && !isAccountBountyFocusId(fromId)) {
    return firstBountyId || false;
  }
  if (direction === "left" && isAccountBountyFocusId(fromId)) {
    return "account-profile";
  }
}
