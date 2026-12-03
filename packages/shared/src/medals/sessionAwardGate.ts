/**
 * Session-scoped gate so remounts / effect storms cannot re-hit awardMedal for
 * the same user+medal(+awardKey) after a successful alreadyHad/awarded reply.
 */

const sessionAwardedKeys = new Set<string>();

function sessionAwardKey(
  userId: string,
  medalId: string,
  awardKey?: string,
): string {
  return `${userId}::${awardKey?.trim() || medalId}`;
}

export function wasAwardedThisSession(
  userId: string,
  medalId: string,
  awardKey?: string,
): boolean {
  if (!userId || !medalId) return false;
  return sessionAwardedKeys.has(sessionAwardKey(userId, medalId, awardKey));
}

export function markAwardedThisSession(
  userId: string,
  medalId: string,
  awardKey?: string,
): void {
  if (!userId || !medalId) return;
  sessionAwardedKeys.add(sessionAwardKey(userId, medalId, awardKey));
}

export function unmarkAwardedThisSession(
  userId: string,
  medalId: string,
  awardKey?: string,
): void {
  if (!userId || !medalId) return;
  sessionAwardedKeys.delete(sessionAwardKey(userId, medalId, awardKey));
}

export function clearSessionAwardedGate(userId?: string): void {
  if (!userId) {
    sessionAwardedKeys.clear();
    return;
  }
  const prefix = `${userId}::`;
  for (const key of [...sessionAwardedKeys]) {
    if (key.startsWith(prefix)) sessionAwardedKeys.delete(key);
  }
}
