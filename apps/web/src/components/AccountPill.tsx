"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  computeVxFromMedals,
  ensureProgressLoaded,
  isConvexConfigured,
  listInboxMessages,
  resolveAvatarSrc,
  signOut,
  subscribeProgress,
  VexisAvatar,
  type AuthSession,
  type MedalCatalogEntry,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import { markWebInboxSeen, readSeenInboxIds } from "../lib/webInboxSeen";
import ConvexAccountUnread from "./ConvexAccountUnread";

type Props = {
  session: AuthSession;
  /** When session changes after sign-out. */
  onSessionChange?: (session: AuthSession | null) => void;
  /** Convex / custom sign-out (skips Appwrite when set). */
  onSignOut?: () => Promise<void>;
  /** Highlight when on /profile, /admin, or menu open. */
  active?: boolean;
  /** Console (dark) chrome variant. */
  tone?: "light" | "console";
  /** Optional fallback avatar when profile has none. */
  avatarFallbackSrc?: string | null;
  /** Always show VX pill (default true). */
  showZeroVx?: boolean;
};

/**
 * Circular avatar + name + VX badge. Click opens dark glass menu:
 * Profile → /profile/{username}, Medals & VX, Messages, Admin (admins), Sign Out.
 * VX uses Convex profiles.vx_score when authenticated (same as Profile Total VX).
 */
export default function AccountPill({
  session,
  onSessionChange,
  onSignOut,
  active = false,
  tone = "light",
  avatarFallbackSrc = null,
  showZeroVx = true,
}: Props) {
  const router = useRouter();
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [catalog, setCatalog] = useState<MedalCatalogEntry[]>([]);
  const [unlockedIds, setUnlockedIds] = useState<Set<string> | null>(null);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [convexUnread, setConvexUnread] = useState(0);
  const convexOn = isConvexConfigured();

  const displayName =
    session.profile?.display_name ||
    session.profile?.username ||
    session.user.name ||
    session.user.email ||
    "Account";

  const username = session.profile?.username?.trim() || "";
  const profileHref = username
    ? `/profile/${encodeURIComponent(username)}`
    : "/profile";

  const avatarUrl = session.profile?.avatar_url
    ? resolveAvatarSrc(session.profile.avatar_url)
    : null;
  const storedVx = session.profile?.vx_score ?? 0;
  const liveVx = useMemo(() => {
    if (convexOn) return null;
    if (!catalog.length || !unlockedIds) return null;
    return computeVxFromMedals(catalog, unlockedIds);
  }, [catalog, unlockedIds, convexOn]);
  const vxScore = liveVx ?? storedVx;
  const showVx = showZeroVx || vxScore > 0;
  const unreadCount = convexOn ? convexUnread : unreadMessages;

  useEffect(() => {
    if (convexOn) return;
    const clients = getAppwrite();
    const userId = session.user.$id;
    if (!clients || !userId) return;
    void ensureProgressLoaded(clients, userId);
    return subscribeProgress((snap) => {
      if (!snap || snap.userId !== userId) return;
      if (snap.catalog.length) setCatalog(snap.catalog);
      setUnlockedIds(new Set(snap.unlockedIds));
    });
  }, [session.user.$id, convexOn]);

  // Lazy Appwrite inbox unread — only when the menu opens (Free-tier read budget).
  useEffect(() => {
    if (convexOn || !menuOpen) return;
    const clients = getAppwrite();
    const userId = session.user.$id;
    if (!clients || !userId) return;
    let cancelled = false;
    (async () => {
      try {
        const inbox = await listInboxMessages(clients, userId, 25);
        if (cancelled) return;
        const dmIds = inbox
          .filter((m) => !m.session_invite_id)
          .map((m) => m.id);
        const seen = readSeenInboxIds(userId);
        setUnreadMessages(dmIds.reduce((n, id) => (seen.has(id) ? n : n + 1), 0));
      } catch {
        if (!cancelled) setUnreadMessages(0);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [menuOpen, session.user.$id, convexOn]);

  useEffect(() => {
    if (!menuOpen) return;
    function onDoc(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      if (onSignOut) {
        await onSignOut();
      } else {
        const clients = getAppwrite();
        if (!clients) return;
        await signOut(clients);
      }
      onSessionChange?.(null);
      setMenuOpen(false);
      router.push("/");
    } catch {
      setMenuOpen(false);
    } finally {
      setSigningOut(false);
    }
  }

  function onOpenMessages() {
    if (!convexOn) {
      const clients = getAppwrite();
      const userId = session.user.$id;
      if (clients && userId) {
        void listInboxMessages(clients, userId, 25)
          .then((inbox) => {
            markWebInboxSeen(
              userId,
              inbox.filter((m) => !m.session_invite_id).map((m) => m.id),
            );
            setUnreadMessages(0);
          })
          .catch(() => {
            /* ignore */
          });
      }
    }
    setMenuOpen(false);
  }

  return (
    <div className="relative" ref={menuRef}>
      {convexOn ? (
        <ConvexAccountUnread
          menuOpen={menuOpen}
          onUnread={setConvexUnread}
        />
      ) : null}
      <button
        type="button"
        className={`profile-pill${tone === "console" ? " profile-pill--console" : ""}${
          active || menuOpen ? " is-active" : ""
        }`}
        aria-label="Account menu"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((open) => !open)}
      >
        <VexisAvatar
          src={avatarUrl}
          fallbackSrc={avatarFallbackSrc}
          name={displayName}
          size="xs"
          frameId={session.profile?.avatar_frame}
          className="profile-pill-avatar"
        />
        <span className="profile-pill-name">{displayName}</span>
        {showVx ? (
          <span className="profile-pill-vx" title={`${vxScore} VX`}>
            <span>VX</span>
            <span>{vxScore}</span>
          </span>
        ) : null}
      </button>
      {menuOpen && (
        <div className="profile-pill-menu" role="menu" aria-label="Account">
          <Link
            href={profileHref}
            role="menuitem"
            className="profile-pill-menu-item"
            onClick={() => setMenuOpen(false)}
          >
            Profile
          </Link>
          <Link
            href="/medals"
            role="menuitem"
            className="profile-pill-menu-item profile-pill-menu-item--row"
            onClick={() => setMenuOpen(false)}
          >
            <span>Medals & VX</span>
            {showVx ? (
              <span className="profile-pill-menu-vx" title={`${vxScore} VX`}>
                <span>VX</span>
                <span>{vxScore}</span>
              </span>
            ) : null}
          </Link>
          <Link
            href="/messages"
            role="menuitem"
            className="profile-pill-menu-item profile-pill-menu-item--row"
            onClick={onOpenMessages}
          >
            <span>Messages</span>
            {unreadCount > 0 ? (
              <span className="profile-pill-menu-badge" aria-label={`${unreadCount} unread`}>
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            ) : null}
          </Link>
          {session.profile?.is_admin ? (
            <Link
              href="/admin"
              role="menuitem"
              className="profile-pill-menu-item"
              onClick={() => setMenuOpen(false)}
            >
              Admin
            </Link>
          ) : null}
          <div className="profile-pill-menu-divider" role="separator" />
          <button
            type="button"
            role="menuitem"
            className="profile-pill-menu-item"
            onClick={handleSignOut}
            disabled={signingOut}
          >
            {signingOut ? "Signing out…" : "Sign Out"}
          </button>
        </div>
      )}
    </div>
  );
}
