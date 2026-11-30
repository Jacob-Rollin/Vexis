import { useEffect, useRef } from "react";
import {
  signOut,
  updateProfileStatus,
  type AuthSession,
  type ProfileStatus,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import { formatGamertag } from "../lib/identity";

type Props = {
  open: boolean;
  session: AuthSession;
  onClose: () => void;
  onSessionChange: (session: AuthSession | null) => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  /** Local pool avatar when Appwrite avatar_url is empty. */
  avatarFallbackSrc?: string | null;
};

export default function AccountMenu({
  open,
  session,
  onClose,
  onSessionChange,
  onOpenProfile,
  onOpenSettings,
  avatarFallbackSrc = null,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const profile = session.profile;
  const display =
    profile?.display_name ||
    profile?.username ||
    session.user.name ||
    session.user.email;
  const tag = formatGamertag(profile?.username || display, session.user.$id);
  const status = profile?.status ?? "offline";

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  async function setStatus(next: ProfileStatus) {
    const clients = getAppwrite();
    if (!clients || !profile) return;
    try {
      const updated = await updateProfileStatus(clients, profile.id, next);
      onSessionChange({ user: session.user, profile: updated });
    } catch {
      // Presence is best-effort.
    }
  }

  async function handleSignOut() {
    const clients = getAppwrite();
    if (!clients) return;
    await signOut(clients);
    onSessionChange(null);
  }

  return (
    <div className="account-menu" ref={ref} role="menu" aria-label="Account">
      <div className="account-menu-header">
        <div className="console-avatar is-circle is-md">
          {profile?.avatar_url || avatarFallbackSrc ? (
            <img src={profile?.avatar_url || avatarFallbackSrc || ""} alt="" />
          ) : (
            <span>{(display ?? "?").slice(0, 1).toUpperCase()}</span>
          )}
        </div>
        <div className="min-w-0">
          <p className="account-menu-name">{display}</p>
          <p className="account-menu-tag">{tag}</p>
          <p className="account-menu-status">
            <span className={`console-status-dot status-${status}`} />
            {status.replace("_", " ")}
          </p>
        </div>
      </div>

      <div className="account-menu-section">
        <p className="account-menu-label">Status</p>
        {(["online", "in_game", "offline"] as ProfileStatus[]).map((s) => (
          <button
            key={s}
            type="button"
            role="menuitem"
            className={`account-menu-item ${status === s ? "is-active" : ""}`}
            onClick={() => void setStatus(s)}
          >
            <span className={`console-status-dot status-${s}`} />
            {s === "in_game" ? "In game" : s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>

      <div className="account-menu-divider" />

      <button
        type="button"
        role="menuitem"
        className="account-menu-item"
        onClick={() => {
          onOpenProfile();
          onClose();
        }}
      >
        Profile
      </button>
      <button
        type="button"
        role="menuitem"
        className="account-menu-item"
        onClick={() => {
          onOpenSettings();
          onClose();
        }}
      >
        Settings
      </button>
      <button
        type="button"
        role="menuitem"
        className="account-menu-item is-danger"
        onClick={() => void handleSignOut()}
      >
        Sign out
      </button>
    </div>
  );
}
