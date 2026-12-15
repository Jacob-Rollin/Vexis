/**
 * Keep the desktop renderer alive through Convex / auth mismatches so the
 * dogfood UpdatePrompt can still surface (stale clients vs current backend).
 *
 * Also mirrors uncaught renderer faults into the durable fail log via IPC
 * (userData/logs/fail.log) — no Sentry / no network.
 */

const SOFT_FAIL_RE =
  /Could not find (public )?function|ArgumentValidationError|ReturnsValidationError|Server Error|CONVEX_[A-Z_]+|Failed to authenticate|Unauthorized|Not authenticated|InvalidAccountId/i;

export function isConvexCompatSoftFail(reason: unknown): boolean {
  if (reason == null) return false;
  const msg =
    typeof reason === "string"
      ? reason
      : reason instanceof Error
        ? reason.message
        : typeof reason === "object" &&
            reason !== null &&
            "message" in reason &&
            typeof (reason as { message: unknown }).message === "string"
          ? (reason as { message: string }).message
          : String(reason);
  return SOFT_FAIL_RE.test(msg);
}

function detailString(reason: unknown): string {
  if (reason instanceof Error) {
    return reason.stack || `${reason.name}: ${reason.message}`;
  }
  if (typeof reason === "string") return reason;
  try {
    return JSON.stringify(reason);
  } catch {
    return String(reason);
  }
}

function writeFailLog(source: string, message: string, detail?: unknown): void {
  try {
    void window.retroConsole?.shell?.appendFailLog?.({
      source,
      message,
      detail: detail !== undefined ? detailString(detail) : undefined,
    });
  } catch {
    /* ignore — preload may be absent in pure browser preview */
  }
}

let installed = false;

/**
 * Idempotent. Install early in the renderer (before Convex session bootstrap).
 * Soft-fails known Convex/API mismatch rejections; always appends to fail log.
 * Pair with ShellErrorBoundary that keeps UpdatePrompt outside the guarded tree.
 */
export function installRendererSoftFail(): void {
  if (typeof window === "undefined" || installed) return;
  installed = true;

  window.addEventListener("unhandledrejection", (ev) => {
    const soft = isConvexCompatSoftFail(ev.reason);
    writeFailLog(
      soft ? "convex" : "renderer",
      soft ? "unhandledrejection (Convex soft-fail)" : "unhandledrejection",
      ev.reason,
    );
    if (!soft) return;
    console.warn(
      "[desktop] soft-fail unhandledrejection (Convex/API compat)",
      ev.reason,
    );
    ev.preventDefault();
  });

  window.addEventListener("error", (ev) => {
    const payload = ev.error ?? ev.message;
    const soft = isConvexCompatSoftFail(payload);
    writeFailLog(
      soft ? "convex" : "renderer",
      soft ? "window error (Convex soft-fail)" : "window error",
      payload,
    );
    if (!soft) return;
    console.warn("[desktop] soft-fail window error (Convex/API compat)", payload);
    ev.preventDefault();
  });
}

/** Explicit Convex/API failure from catch blocks / error boundaries. */
export function reportRendererFail(
  message: string,
  detail?: unknown,
  source = "renderer",
): void {
  writeFailLog(source, message, detail);
}
