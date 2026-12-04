"use client";

import { useEffect } from "react";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";

/**
 * Mount only under ConvexAuthProvider. Feeds AccountPill menu badge
 * without pulling Appwrite inbox reads.
 */
export default function ConvexAccountUnread({
  menuOpen,
  onUnread,
}: {
  menuOpen: boolean;
  onUnread: (count: number) => void;
}) {
  const { isAuthenticated } = useConvexAuth();
  const badge = useQuery(
    api.messages.unreadBadge,
    isAuthenticated && menuOpen ? {} : "skip",
  );

  useEffect(() => {
    onUnread(badge?.unread_threads ?? 0);
  }, [badge?.unread_threads, onUnread]);

  return null;
}
