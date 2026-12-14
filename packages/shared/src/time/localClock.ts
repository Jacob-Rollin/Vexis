/**
 * Client-local wall-clock helpers for medal / bounty time windows.
 *
 * Always use `Date#getHours()` / `Date#getDay()` (user timezone), never
 * `getUTCHours()` / UTC day. Server/edge TZ must not gate these awards —
 * callers pass an optional `Date` for tests; production uses `new Date()`.
 */

/** Local hour 0–23 from the given (or current) instant. */
export function localHour(now: Date = new Date()): number {
  return now.getHours();
}

/** Local weekday 0=Sun … 6=Sat. */
export function localWeekday(now: Date = new Date()): number {
  return now.getDay();
}

/**
 * Night Owl medal window: midnight–5 AM local (hours 0,1,2,3,4).
 * Matches catalog copy: "between midnight and 5 AM local time."
 */
export function isNightOwlLocalHour(
  hourOrDate: number | Date = new Date(),
): boolean {
  const hour =
    typeof hourOrDate === "number" ? hourOrDate : localHour(hourOrDate);
  return hour >= 0 && hour < 5;
}

/**
 * Night Shift bounty window: 10 PM–3 AM local (hours 22,23,0,1,2).
 * Catalog: "between 10 PM and 3 AM."
 * Keep in sync with `isNightShiftHour` in bounties/weeklyBounties.ts
 * (that module stays import-free for the Node test runner).
 */
export function isNightShiftLocalHour(
  hourOrDate: number | Date = new Date(),
): boolean {
  const hour =
    typeof hourOrDate === "number" ? hourOrDate : localHour(hourOrDate);
  return hour >= 22 || hour <= 2;
}

/**
 * Friday Night Couch: Fri or Sat local, after 7 PM (hour ≥ 19).
 * Catalog: "Host or join Co-Op/Party Fri or Sat after 7 PM local."
 */
export function isFridayNightCouchLocal(
  now: Date = new Date(),
): boolean {
  const day = localWeekday(now);
  // 5 = Friday, 6 = Saturday
  if (day !== 5 && day !== 6) return false;
  return localHour(now) >= 19;
}
