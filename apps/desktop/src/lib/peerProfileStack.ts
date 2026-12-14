/**
 * Friend Profile navigation stack (desktop).
 *
 * Friends → Profile → friend's friend (and Own Profile → friend → …) push
 * entries. B / Back pops to the previous profile; the last pop exits the
 * profile flow. Selectors (e.g. Compare) stay shell-owned and dismiss first.
 */

export type PeerProfileEntry = {
  id: string;
  label: string;
};

/** Open from Friends list / Own Profile — start a fresh stack. */
export function replacePeerProfileStack(
  entry: PeerProfileEntry,
): PeerProfileEntry[] {
  return [entry];
}

/** Drill into another friend from a Friend Profile rail. */
export function pushPeerProfileStack(
  stack: PeerProfileEntry[],
  entry: PeerProfileEntry,
): PeerProfileEntry[] {
  const top = stack[stack.length - 1];
  if (top?.id === entry.id) return stack;
  return [...stack, entry];
}

/** B / Back within the profile flow. Empty = exit to Friends or Own Profile. */
export function popPeerProfileStack(
  stack: PeerProfileEntry[],
): PeerProfileEntry[] {
  if (stack.length === 0) return stack;
  return stack.slice(0, -1);
}

export function peerProfileFromStack(
  stack: PeerProfileEntry[],
): PeerProfileEntry | null {
  return stack.length > 0 ? stack[stack.length - 1]! : null;
}
