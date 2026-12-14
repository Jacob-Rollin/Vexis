/**
 * Account dropdown column jumps for pad focus.
 * Spatial row-band often skips the Weekly Bounties stack on the right;
 * callers force Left/Right (and LT/RT) via these helpers.
 *
 * Status selector: when open, pad focus snaps to the current choice and
 * stays trapped on status options until A selects or B closes. On close
 * (A select or B), shell must re-harvest (accountMenuFocus nonce) and
 * prefer {@link ACCOUNT_STATUS_TOGGLE_FOCUS_ID} — otherwise pad stays on
 * detached status-option nodes (MO harvest is off).
 *
 * Account open/close leave-off: opening the dropdown clears useGamepad
 * `lastFocusId` (focusResetKey → account-menu). Capture the prior
 * `.is-focused` / active console-focus id on open; on Back/close prefer
 * that id so pad hover returns to the control that opened Account —
 * same leave-off class as Home/Library Details B restore.
 */

/** Pad focus id for the Online / Away / Appear Offline expand row. */
export const ACCOUNT_STATUS_TOGGLE_FOCUS_ID = "account-status-toggle";

/** Fallback when nothing was focused — top profile chip that opens Account. */
export const ACCOUNT_OPENER_FOCUS_ID = "profile";

/** True when focus id is a Weekly Bounty card inside the account menu. */
export function isAccountBountyFocusId(id: string): boolean {
  return id.startsWith("account-bounty-");
}

/** True when focus id is an account-menu control (menu or bounty). */
export function isAccountMenuFocusId(id: string): boolean {
  return id.startsWith("account-");
}

/**
 * Pick the leave-off id from pad ring + optional activeElement id.
 * Skips in-menu `account-*` ids (already inside the dropdown).
 */
export function resolveAccountLeaveOffFocusId(
  focusedId: string | null | undefined,
  activeId?: string | null | undefined,
): string {
  let id = focusedId?.trim() || "";
  if (!id || isAccountMenuFocusId(id)) {
    id = activeId?.trim() || "";
  }
  if (!id || isAccountMenuFocusId(id)) return ACCOUNT_OPENER_FOCUS_ID;
  return id;
}

/**
 * Read the pad/DOM focus id to restore after Account closes.
 * Prefers the shell `.is-focused` ring, then `document.activeElement`.
 */
export function captureAccountLeaveOffFocusId(): string {
  if (typeof document === "undefined") return ACCOUNT_OPENER_FOCUS_ID;
  const ring = document.querySelector<HTMLElement>(
    ".is-focused[data-console-focus]",
  );
  const focusedId = ring?.getAttribute("data-console-focus");
  const active = document.activeElement as HTMLElement | null;
  const host = active?.closest?.("[data-console-focus]") as HTMLElement | null;
  const activeId = host?.getAttribute("data-console-focus");
  return resolveAccountLeaveOffFocusId(focusedId, activeId);
}

/** Presence choice rows inside the expanded Online/Away/Offline list. */
export function isAccountStatusOptionFocusId(id: string): boolean {
  return (
    id === "account-status-online" ||
    id === "account-status-away" ||
    id === "account-status-offline"
  );
}

/** Pad focus id for the currently set presence choice. */
export function accountStatusOptionFocusId(
  choice: "online" | "away" | "offline",
): string {
  return `account-status-${choice}`;
}

/**
 * Resolve D-pad Left/Right override while the account menu is open.
 * Returns a target id, `false` to consume with no move, or `undefined` to
 * fall through to spatial picking (Up/Down, etc.).
 *
 * When the status selector is open, Left/Right are trapped (no column jump
 * to bounties / Settings).
 */
export function accountMenuColumnJump(
  direction: "up" | "down" | "left" | "right",
  fromId: string,
  firstBountyId: string | null,
  opts?: { statusSelectorOpen?: boolean },
): string | false | void {
  if (!isAccountMenuFocusId(fromId)) return;
  if (opts?.statusSelectorOpen) {
    if (direction === "left" || direction === "right") return false;
    return;
  }
  if (direction === "right" && !isAccountBountyFocusId(fromId)) {
    return firstBountyId || false;
  }
  if (direction === "left" && isAccountBountyFocusId(fromId)) {
    return "account-profile";
  }
}
