/**
 * Map Appwrite / network failures to short UI copy. Never surface raw
 * permission role lists or SDK jargon on web or desktop.
 */
export function formatSocialError(
  err: unknown,
  fallback = "Something went wrong. Please try again.",
): string {
  const raw =
    err instanceof Error
      ? err.message
      : err && typeof err === "object" && "message" in err
        ? String((err as { message: unknown }).message)
        : typeof err === "string"
          ? err
          : "";
  const msg = raw.trim();
  if (!msg) return fallback;

  // Preserve intentional app-level messages from social helpers.
  if (
    /^(No player|You cannot|You are already|Unable to send|Only the|Only pending|Message cannot|That session|Could not|Invite |This invite|This session)/i.test(
      msg,
    ) &&
    !/permissions must be one of/i.test(msg)
  ) {
    return msg;
  }

  const lower = msg.toLowerCase();
  if (
    lower.includes("permissions must be one of") ||
    lower.includes("user_unauthorized") ||
    (lower.includes("permission") && lower.includes("not authorized"))
  ) {
    return "Could not update sharing permissions. Try again in a moment.";
  }
  if (
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("network request failed") ||
    lower.includes("load failed")
  ) {
    return "Network error. Check your connection and try again.";
  }
  if (
    /user:[a-z0-9/]+/i.test(msg) ||
    /read\("|update\("|delete\("/i.test(msg) ||
    lower.includes("appwrite") ||
    lower.includes("invalid document") ||
    lower.includes("document with the requested id") ||
    msg.length > 160 ||
    /must be one of/i.test(msg)
  ) {
    return fallback;
  }
  return msg;
}

/**
 * Document-security ACL for two-party social rows (friendships, DMs, invites).
 *
 * Appwrite Client SDKs may only grant roles the caller already holds:
 * `any`, `users`, and `user:<self>` (plus unverified variants). Granting
 * `user:<otherId>` fails with "Permissions must be one of…".
 *
 * Strings match `Permission.*(Role.users())` from the Appwrite SDK so the
 * peer can Accept / Deny / Cancel. App logic still scopes by party ids.
 */
export function dualPartyPermissions(
  _userA: string,
  _userB: string,
): string[] {
  return ['read("users")', 'update("users")', 'delete("users")'];
}
