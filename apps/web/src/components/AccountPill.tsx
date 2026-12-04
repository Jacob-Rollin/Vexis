"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  computeVxFromMedals,
  ensureProgressLoaded,
  resolveAvatarSrc,
  signOut,
  subscribeProgress,
  VexisAvatar,
  type AuthSession,
  type MedalCatalogEntry,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";

type Props = {
  session: AuthSession;
  /** When session changes after sign-out. */
  onSessionChange?: (session: AuthSession | null) => void;
  /** Convex / custom sign-out (skips Appwrite when set). */
  onSignOut?: () => Promise<void>;
  /** Highlight when on /profile or menu open. */
  active?: boolean;
  /** Console (dark) chrome variant. */
  tone?: "light" | "console";
  /** Optional fallback avatar when profile has none. */
  avatarFallbackSrc?: string | null;
  /** Always show VX pill (default true). */
  showZeroVx?: boolean;
};

/**
 * Circular avatar + name + VX badge. Click opens glass menu:
 * Profile → /profile, Sign Out → session delete → /.
 * VX matches profile Total VX (medal-sum when catalog is loaded).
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

  const displayName =
    session.profile?.display_name ||
    session.profile?.username ||
    session.user.name ||
    session.user.email ||
    "Account";

  const avatarUrl = session.profile?.avatar_url
    ? resolveAvatarSrc(session.profile.avatar_url)
    : null;
  const storedVx = session.profile?.vx_score ?? 0;
  const liveVx = useMemo(() => {
    if (!catalog.length || !unlockedIds) return null;
    return computeVxFromMedals(catalog, unlockedIds);
  }, [catalog, unlockedIds]);
  const vxScore = liveVx ?? storedVx;
  const showVx = showZeroVx || vxScore > 0;

  useEffect(() => {
    const clients = getAppwrite();
    const userId = session.user.$id;
    if (!clients || !userId) return;
    void ensureProgressLoaded(clients, userId);
    return subscribeProgress((snap) => {
      if (!snap || snap.userId !== userId) return;
      if (snap.catalog.length) setCatalog(snap.catalog);
      setUnlockedIds(new Set(snap.unlockedIds));
    });
  }, [session.user.$id]);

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

  return (
    <div className="relative" ref={menuRef}>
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
            href="/profile"
            role="menuitem"
            className="profile-pill-menu-item"
            onClick={() => setMenuOpen(false)}
          >
            Profile
          </Link>
          <Link
            href="/messages"
            role="menuitem"
            className="profile-pill-menu-item"
            onClick={() => setMenuOpen(false)}
          >
            Messages
          </Link>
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
