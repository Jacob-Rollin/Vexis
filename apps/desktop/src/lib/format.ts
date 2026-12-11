export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let v = n;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v < 10 && i > 0 ? v.toFixed(1) : Math.round(v)} ${units[i]}`;
}

export function formatRelative(iso: string | null | undefined): string {
  if (!iso) return "Never";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "—";
  const diff = Date.now() - t;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 14) return `${days}d ago`;
  return new Date(t).toLocaleDateString();
}

/** Absolute local date+time for `title` tooltips on relative stamps. */
export function formatAbsolute(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  try {
    return new Date(t).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return new Date(t).toLocaleString();
  }
}

/**
 * Compact chat stamp — clock for today, weekday+time within a week,
 * short date otherwise. Prefer over per-bubble "Xm ago" clutter.
 */
export function formatChatStamp(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const d = new Date(t);
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const startOfMsg = new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate(),
  ).getTime();
  const dayDiff = Math.round((startOfToday - startOfMsg) / 86_400_000);
  try {
    if (dayDiff <= 0) {
      return d.toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit",
      });
    }
    if (dayDiff < 7) {
      return d.toLocaleString(undefined, {
        weekday: "short",
        hour: "numeric",
        minute: "2-digit",
      });
    }
    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return formatRelative(iso);
  }
}

/** Gap (ms) before a same-sender burst gets its own stamp again. */
export const CHAT_STAMP_GAP_MS = 5 * 60 * 1000;

/**
 * Show a stamp on the last message of a same-sender run, or when the gap
 * to the next message exceeds {@link CHAT_STAMP_GAP_MS}.
 */
export function shouldShowChatStamp(
  createdAt: string | null | undefined,
  nextCreatedAt: string | null | undefined,
  sameSenderAsNext: boolean,
): boolean {
  if (!createdAt) return false;
  if (!sameSenderAsNext) return true;
  if (!nextCreatedAt) return true;
  const a = Date.parse(createdAt);
  const b = Date.parse(nextCreatedAt);
  if (Number.isNaN(a) || Number.isNaN(b)) return true;
  return b - a >= CHAT_STAMP_GAP_MS;
}

function startOfLocalDay(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/**
 * Quiet day divider — only when the local calendar day changes (not first
 * message alone). Intra-day 5m gaps use {@link shouldShowTimeCluster} instead.
 */
export function shouldShowChatDivider(
  createdAt: string | null | undefined,
  prevCreatedAt: string | null | undefined,
): boolean {
  if (!createdAt || !prevCreatedAt) return false;
  const cur = Date.parse(createdAt);
  const prev = Date.parse(prevCreatedAt);
  if (Number.isNaN(cur) || Number.isNaN(prev)) return false;
  return startOfLocalDay(cur) !== startOfLocalDay(prev);
}

/**
 * Quiet day divider label — Today / Yesterday / weekday / short date.
 * Used for older calendar-day spans; clock times use time clusters.
 */
export function formatChatDivider(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const d = new Date(t);
  const now = new Date();
  const dayDiff = Math.round(
    (startOfLocalDay(now.getTime()) - startOfLocalDay(t)) / 86_400_000,
  );
  try {
    if (dayDiff <= 0) return "Today";
    if (dayDiff === 1) return "Yesterday";
    if (dayDiff < 7) {
      return d.toLocaleDateString(undefined, { weekday: "long" });
    }
    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return formatChatStamp(iso);
  }
}

/**
 * Start a new time cluster when there is no previous message or the gap is
 * ≥ {@link CHAT_STAMP_GAP_MS} (5 minutes). Day boundaries also qualify.
 */
export function shouldShowTimeCluster(
  createdAt: string | null | undefined,
  prevCreatedAt: string | null | undefined,
): boolean {
  if (!createdAt) return false;
  if (!prevCreatedAt) return true;
  const cur = Date.parse(createdAt);
  const prev = Date.parse(prevCreatedAt);
  if (Number.isNaN(cur) || Number.isNaN(prev)) return true;
  return cur - prev >= CHAT_STAMP_GAP_MS || prev - cur >= CHAT_STAMP_GAP_MS;
}

/**
 * Centered cluster label — `Today at 2:56 PM` or `MMM D • h:mm A`.
 */
export function formatTimeCluster(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const d = new Date(t);
  const now = new Date();
  const dayDiff = Math.round(
    (startOfLocalDay(now.getTime()) - startOfLocalDay(t)) / 86_400_000,
  );
  try {
    const time = d.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    });
    if (dayDiff <= 0) return `Today at ${time}`;
    if (dayDiff === 1) return `Yesterday at ${time}`;
    const day = d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
    return `${day} • ${time}`;
  } catch {
    return formatChatStamp(iso);
  }
}

/** Soft clock beside a bubble (hover / pad-focus). */
export function formatBubbleClock(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  try {
    return new Date(t).toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}
