"use client";

import Link from "next/link";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";

type Props = {
  className?: string;
  /** When true, render only the count pill (parent already has "Messages"). */
  pillOnly?: boolean;
};

/**
 * Tiny site-wide unread sub — `messages.unreadBadge` only.
 * Does not subscribe to friends rail or open-thread history.
 */
export default function ConvexUnreadBadge({
  className = "site-nav-link",
  pillOnly = false,
}: Props) {
  const { isAuthenticated } = useConvexAuth();
  const badge = useQuery(
    api.messages.unreadBadge,
    isAuthenticated ? {} : "skip",
  );
  const count = badge?.unread_threads ?? 0;
  const href = badge?.latest_peer_id
    ? `/messages?peer=${encodeURIComponent(String(badge.latest_peer_id))}`
    : "/messages";

  const pill =
    count > 0 ? (
      <span
        style={{
          marginLeft: pillOnly || count > 0 ? "0.35rem" : 0,
          display: "inline-block",
          minWidth: "1.1rem",
          padding: "0 0.3rem",
          borderRadius: "999px",
          background: "var(--vx, #6366F1)",
          color: "#fff",
          fontSize: "0.7rem",
          fontWeight: 700,
          lineHeight: "1.15rem",
          textAlign: "center",
        }}
      >
        {count > 9 ? "9+" : count}
      </span>
    ) : null;

  if (pillOnly) return pill;

  return (
    <Link
      href={href}
      className={className}
      aria-label={
        count > 0
          ? `Messages, ${count} unread`
          : "Messages"
      }
    >
      Messages
      {pill}
    </Link>
  );
}
