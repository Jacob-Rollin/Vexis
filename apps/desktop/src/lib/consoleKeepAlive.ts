/**
 * Lazy keep-alive for ConsoleShell primary panes.
 * First visit mounts; later LB/RB only toggles `is-active` / `hidden` / `inert`
 * so Home/Library/Store/Friends/Account do not remount (Not Responding class).
 */

export type KeepAlivePaneId =
  | "home"
  | "store"
  | "library"
  | "friends"
  | "account";

/** Primary pane for the current nav (null = exclusive remount surface, e.g. chat). */
export function resolveKeepAlivePane(opts: {
  nav: string;
  friendsPanelOpen: boolean;
}): KeepAlivePaneId | null {
  if (opts.nav === "chat") return null;
  if (opts.nav === "friends" || opts.friendsPanelOpen) return "friends";
  if (opts.nav === "account") return "account";
  if (opts.nav === "store") return "store";
  if (opts.nav === "library") return "library";
  if (opts.nav === "home") return "home";
  return "home";
}

/** Details / Friend Profile / Chat replace the active harvest surface. */
export function shellOverlayBlocksKeepAlive(opts: {
  selected: boolean;
  selectedStoreEntry: boolean;
  peerProfile: boolean;
  nav: string;
}): boolean {
  return (
    opts.selected ||
    opts.selectedStoreEntry ||
    opts.peerProfile ||
    opts.nav === "chat"
  );
}

export function keepAlivePaneIsActive(opts: {
  paneId: KeepAlivePaneId;
  activePane: KeepAlivePaneId | null;
  overlayOpen: boolean;
}): boolean {
  return !opts.overlayOpen && opts.activePane === opts.paneId;
}

/** Next visited set — add pane on first visit; preserve Set identity when unchanged. */
export function visitKeepAlivePane(
  prev: ReadonlySet<KeepAlivePaneId>,
  pane: KeepAlivePaneId | null,
): Set<KeepAlivePaneId> {
  if (!pane || prev.has(pane)) return prev as Set<KeepAlivePaneId>;
  const next = new Set(prev);
  next.add(pane);
  return next;
}
