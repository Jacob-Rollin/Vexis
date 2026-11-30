import { useEffect, useRef, useState } from "react";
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

const STATUS_LABEL: Record<ProfileStatus, string> = {
  online: "Appear online",
  in_game: "Appear in game",
  offline: "Appear offline",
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
  const [statusOpen, setStatusOpen] = useState(false);
  const profile = session.profile;
  const display =
    profile?.display_name ||
    profile?.username ||
    session.user.name ||
    session.user.email;
  const tag = formatGamertag(profile?.username || display, session.user.$id);
  const status = profile?.status ?? "offline";
  const scoreStub = profile?.is_pro ? "Pro" : "—";
  const realName =
    profile?.display_name &&
    profile.username &&
    profile.display_name !== profile.username
      ? profile.display_name
      : session.user.email || null;

  useEffect(() => {
    if (!open) {
      setStatusOpen(false);
      return;
    }
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        if (statusOpen) {
          setStatusOpen(false);
          return;
        }
        onClose();
        return;
      }
      if (
        e.key !== "ArrowDown" &&
        e.key !== "ArrowUp" &&
        e.key !== "Home" &&
        e.key !== "End"
      ) {
        return;
      }
      const root = ref.current;
      if (!root) return;
      const items = Array.from(
        root.querySelectorAll<HTMLElement>('[role="menuitem"]'),
      ).filter((el) => {
        if (statusOpen) return Boolean(el.closest(".account-menu-status-list"));
        return !el.closest(".account-menu-status-list");
      });
      if (items.length === 0) return;
      e.preventDefault();
      const active = document.activeElement as HTMLElement | null;
      let idx = items.findIndex((el) => el === active || el.contains(active));
      if (e.key === "Home") idx = 0;
      else if (e.key === "End") idx = items.length - 1;
      else if (e.key === "ArrowDown") {
        idx = idx < 0 ? 0 : (idx + 1) % items.length;
      } else {
        idx =
          idx < 0 ? items.length - 1 : (idx - 1 + items.length) % items.length;
      }
      items[idx]?.focus();
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose, statusOpen]);

  // Focus first menuitem when the menu opens (console + keyboard).
  useEffect(() => {
    if (!open) return;
    const id = window.requestAnimationFrame(() => {
      const first = ref.current?.querySelector<HTMLElement>(
        '.account-menu-list > [role="menuitem"]',
      );
      first?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  if (!open) return null;

  async function setStatus(next: ProfileStatus) {
    const clients = getAppwrite();
    if (!clients || !profile) return;
    try {
      const updated = await updateProfileStatus(clients, profile.id, next);
      onSessionChange({ user: session.user, profile: updated });
      setStatusOpen(false);
    } catch {
      // Presence is best-effort.
    }
  }

  async function handleSignOut() {
    const clients = getAppwrite();
    if (!clients) {
      onSessionChange(null);
      return;
    }
    await signOut(clients);
    onSessionChange(null);
  }

  const avatarSrc = profile?.avatar_url || avatarFallbackSrc || null;

  return (
    <div
      className="account-menu"
      ref={ref}
      role="menu"
      aria-label="Account guide"
      data-account-menu="true"
    >
      <header className="account-menu-header">
        <div className="account-menu-score-row">
          <span className="account-menu-score" title="Score">
            <span className="account-menu-score-g" aria-hidden>
              G
            </span>
            {scoreStub}
          </span>
        </div>

        <div className="account-menu-avatar-wrap">
          <div className="console-avatar is-circle is-lg account-menu-avatar">
            {avatarSrc ? (
              <img src={avatarSrc} alt="" />
            ) : (
              <span>{(display ?? "?").slice(0, 1).toUpperCase()}</span>
            )}
          </div>
        </div>

        <div className="account-menu-identity">
          <p className="account-menu-name">
            {tag.replace(/^@/, "") || display}
            {profile?.is_pro ? (
              <span className="account-menu-badge">Pro</span>
            ) : null}
          </p>
          {realName ? (
            <p className="account-menu-realname">{realName}</p>
          ) : (
            <p className="account-menu-realname">{display}</p>
          )}
        </div>
      </header>

      <div className="account-menu-list">
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          data-console-focus="account-profile"
          className="account-menu-item"
          onClick={() => {
            onOpenProfile();
            onClose();
          }}
        >
          My profile
        </button>
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          data-console-focus="account-settings"
          className="account-menu-item"
          onClick={() => {
            onOpenSettings();
            onClose();
          }}
        >
          My account
        </button>
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          data-console-focus="account-status-toggle"
          className={`account-menu-item account-menu-item-expand ${statusOpen ? "is-expanded" : ""}`}
          aria-expanded={statusOpen}
          onClick={() => setStatusOpen((v) => !v)}
        >
          <span>{STATUS_LABEL[status]}</span>
          <span className="account-menu-chevron" aria-hidden>
            {statusOpen ? "▴" : "▾"}
          </span>
        </button>

        {statusOpen && (
          <div className="account-menu-status-list" role="group">
            {(["online", "in_game", "offline"] as ProfileStatus[]).map((s) => (
              <button
                key={s}
                type="button"
                role="menuitem"
                tabIndex={-1}
                data-console-focus={`account-status-${s}`}
                className={`account-menu-item is-nested ${status === s ? "is-active" : ""}`}
                onClick={() => void setStatus(s)}
              >
                <span className={`console-status-dot status-${s}`} />
                {s === "in_game"
                  ? "In game"
                  : s.charAt(0).toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
        )}

        <div className="account-menu-divider" />

        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          data-console-focus="account-signout"
          className="account-menu-item"
          onClick={() => void handleSignOut()}
        >
          Sign out
        </button>
      </div>
    </div>
  );
}
