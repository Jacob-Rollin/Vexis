/**
 * Pure redaction helpers for the durable fail log (node:test safe — no Electron).
 */

/** Best-effort redact of tokens / cookies / passwords in free-text lines. */
export function redactFailLogText(raw: string): string {
  let s = String(raw ?? "");
  // Bearer tokens before generic key:value (Authorization: Bearer …).
  s = s.replace(/\bBearer\s+[A-Za-z0-9._\-+=/]+/gi, "Bearer [redacted]");
  s = s.replace(
    /(authorization|api[_-]?key|token|password|secret|cookie)\s*[:=]\s*["']?([^\s"',}]+)/gi,
    "$1=[redacted]",
  );
  s = s.replace(
    /\b(eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+)\b/g,
    "[jwt-redacted]",
  );
  s = s.replace(
    /\b([a-f0-9]{32}|[a-f0-9]{40}|[a-f0-9]{64})\b/gi,
    "[hex-redacted]",
  );
  return s.slice(0, 8_000);
}
