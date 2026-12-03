/**
 * Pure medal unlock-count mapping / query builders (no D1 / fetch).
 */

export function unlockAwQuery(
  method: string,
  attribute?: string,
  values?: unknown,
): string {
  const body: {
    method: string;
    attribute?: string;
    values?: unknown[];
  } = { method };
  if (attribute !== undefined) body.attribute = attribute;
  if (values !== undefined) {
    body.values = Array.isArray(values) ? values : [values];
  }
  return JSON.stringify(body);
}

export const USER_MEDALS_PAGE = 100;
/** Hobby-scale ceiling — ~25 users × ≤100 medals. */
export const USER_MEDALS_SNAPSHOT_LIMIT = 5000;

export type UnlockCountEntry = {
  medal_id: string;
  unlock_count: number;
};

export type AppwriteUserMedalDoc = {
  $id: string;
  medal_id?: string;
  user_id?: string;
};

export function buildUserMedalsPageQueries(
  limit = USER_MEDALS_PAGE,
  cursorAfterId?: string,
): string[] {
  const queries = [
    unlockAwQuery("select", undefined, ["medal_id", "user_id"]),
    unlockAwQuery("orderAsc", "$id"),
    unlockAwQuery("limit", undefined, limit),
  ];
  if (cursorAfterId) {
    queries.push(unlockAwQuery("cursorAfter", undefined, cursorAfterId));
  }
  return queries;
}

export function aggregateUnlockCounts(
  docs: AppwriteUserMedalDoc[],
): UnlockCountEntry[] {
  const counts = new Map<string, number>();
  for (const doc of docs) {
    const medalId = String(doc.medal_id ?? "").trim();
    if (!medalId) continue;
    counts.set(medalId, (counts.get(medalId) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([medal_id, unlock_count]) => ({ medal_id, unlock_count }))
    .sort((a, b) => b.unlock_count - a.unlock_count || a.medal_id.localeCompare(b.medal_id));
}
