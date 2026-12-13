import { useEffect, useRef } from "react";
import { playUiSfx, VexisAvatar } from "@retro-gaming/shared"; // pragma: allowlist secret
import { displayAvatarSrc } from "../lib/avatars";
import type { ChatToastPayload } from "../hooks/useNotifications";

export type ChatToastProps = {
  toast: ChatToastPayload;
  onDismiss: () => void;
  onOpen?: (peerUserId: string, label: string) => void;
  /** Auto-dismiss ms (default 6000). */
  durationMs?: number;
  muted?: boolean;
};

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Ambient DM toast — mirrors MedalToast placement (upper-right) so new
 * messages surface without opening the notifications bell.
 */
export function ChatToast({
  toast,
  onDismiss,
  onOpen,
  durationMs = 6000,
  muted,
}: ChatToastProps) {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  const reduce = prefersReducedMotion();
  const avatarSrc = displayAvatarSrc(toast.fromAvatarUrl);
  const canOpen = Boolean(toast.fromUserId && onOpen);

  useEffect(() => {
    if (!muted && !reduce) {
      try {
        playUiSfx("confirm");
      } catch {
        // ignore autoplay blocks
      }
    }
    const id = window.setTimeout(() => onDismissRef.current(), durationMs);
    return () => window.clearTimeout(id);
  }, [toast.id, durationMs, muted, reduce]);

  return (
    <div
      className="medal-toast chat-toast"
      role="status"
      aria-live="polite"
      data-kind="chat"
    >
      <div className="medal-toast-glow chat-toast-glow" aria-hidden />
      <VexisAvatar // pragma: allowlist secret
        className="chat-toast-avatar"
        src={avatarSrc}
        size={36}
        alt=""
      />
      <button
        type="button"
        className={`medal-toast-body chat-toast-body${canOpen ? " is-openable" : ""}`}
        onClick={() => {
          if (!toast.fromUserId || !onOpen) return;
          onOpen(toast.fromUserId, toast.fromName);
          onDismiss();
        }}
        disabled={!canOpen}
      >
        <p className="medal-toast-kicker">New message</p>
        <p className="medal-toast-title">{toast.fromName}</p>
        <p className="medal-toast-desc chat-toast-preview">{toast.body}</p>
      </button>
      <button
        type="button"
        className="medal-toast-dismiss console-focusable"
        data-console-focus="chat-toast-dismiss"
        onClick={onDismiss}
        aria-label="Dismiss"
      >
        ×
      </button>
    </div>
  );
}

export default ChatToast;
