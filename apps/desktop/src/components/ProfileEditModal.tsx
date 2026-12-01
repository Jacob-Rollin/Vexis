import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  MedalBadge,
  SYSTEM_MEDALS_SEED,
  updateProfile,
  type AuthSession,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";

type Props = {
  open: boolean;
  session: AuthSession;
  onClose: () => void;
  onSessionChange: (session: AuthSession) => void;
  onMedalUnlock?: (medalId: string) => void;
};

const MAX_PINNED = 3;

/**
 * Controller-friendly edit modal for bio + pinned Medals (MedalBadge glyphs).
 */
export default function ProfileEditModal({
  open,
  session,
  onClose,
  onSessionChange,
  onMedalUnlock,
}: Props) {
  const profile = session.profile;
  const [displayName, setDisplayName] = useState(
    profile?.display_name || profile?.username || "",
  );
  const [bio, setBio] = useState(profile?.bio || "");
  const [pinned, setPinned] = useState<string[]>(
    profile?.pinned_medals?.slice(0, MAX_PINNED) ?? [],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unlockedIds = useMemo(() => {
    try {
      const raw = window.localStorage.getItem(
        `vexis.medals.unlocked.${session.user.$id}`,
      );
      if (!raw) return new Set<string>();
      const parsed = JSON.parse(raw) as string[];
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set<string>();
    }
  }, [session.user.$id]);

  useEffect(() => {
    if (!open || !profile) return;
    setDisplayName(profile.display_name || profile.username || "");
    setBio(profile.bio || "");
    setPinned(profile.pinned_medals?.slice(0, MAX_PINNED) ?? []);
    setError(null);
  }, [open, profile]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !profile) return null;

  function togglePin(medalId: string) {
    setPinned((prev) => {
      if (prev.includes(medalId)) return prev.filter((id) => id !== medalId);
      if (prev.length >= MAX_PINNED) return prev;
      return [...prev, medalId];
    });
  }

  async function handleSave() {
    const clients = getAppwrite();
    if (!clients || !profile) return;
    setBusy(true);
    setError(null);
    try {
      const next = await updateProfile(clients, profile.id, {
        display_name: displayName.trim() || null,
        bio: bio.trim() || null,
        pinned_medals: pinned,
      });
      onSessionChange({ user: session.user, profile: next });
      const customName =
        Boolean(next.display_name?.trim()) &&
        next.display_name !== next.username;
      if (customName || next.bio?.trim()) {
        onMedalUnlock?.("sys_profile_bio");
      }
      onClose();
    } catch (err) {
      setError(
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Could not save profile.",
      );
    } finally {
      setBusy(false);
    }
  }

  const pinCandidates = SYSTEM_MEDALS_SEED.filter(
    (m) => unlockedIds.has(m.id) || pinned.includes(m.id),
  );

  if (typeof document === "undefined") return null;

  /* Portal above AccountScreen animate-fade-up so fixed overlay is not
     trapped to the profile scroll box or clipped by shell overflow. */
  return createPortal(
    <div
      className="profile-edit-overlay"
      role="presentation"
      data-profile-edit="true"
      onClick={onClose}
    >
      <div
        className="profile-edit-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-edit-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="profile-edit-top">
          <h2 id="profile-edit-title">Edit profile</h2>
          <button
            type="button"
            className="settings-close"
            data-console-focus="profile-edit-close"
            aria-label="Close"
            onClick={onClose}
          >
            ×
          </button>
        </header>

        <div className="profile-edit-body">
          <label className="console-field">
            <span className="mb-1 block text-xs text-console-muted">
              Display name
            </span>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={64}
              disabled={busy}
              data-console-focus="profile-edit-name"
              data-osk="profile-edit-name"
            />
          </label>

          <label className="console-field mt-3">
            <span className="mb-1 block text-xs text-console-muted">Bio</span>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={280}
              rows={3}
              disabled={busy}
              data-console-focus="profile-edit-bio"
              data-osk="profile-edit-bio"
              className="w-full resize-y rounded-[var(--console-radius-md)] border border-[var(--console-border)] bg-[rgba(11,13,16,0.65)] px-3 py-2 text-sm"
            />
          </label>

          <div className="mt-4">
            <p className="mb-2 font-mono text-xs uppercase tracking-[0.18em] text-console-muted">
              Pinned Medals ({pinned.length}/{MAX_PINNED})
            </p>
            {pinCandidates.length === 0 ? (
              <p className="text-sm text-console-muted">
                Unlock Medals to pin them on your card.
              </p>
            ) : (
              <ul className="profile-edit-pins">
                {pinCandidates.map((medal) => {
                  const active = pinned.includes(medal.id);
                  return (
                    <li key={medal.id}>
                      <button
                        type="button"
                        className={`profile-edit-pin ${active ? "is-active" : ""}`}
                        data-console-focus={`profile-edit-pin-${medal.id}`}
                        disabled={busy || (!active && pinned.length >= MAX_PINNED)}
                        onClick={() => togglePin(medal.id)}
                      >
                        <MedalBadge
                          medalId={medal.id}
                          iconName={medal.icon_name}
                          tier={medal.tier}
                          size={18}
                        />
                        <span>{medal.title}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {error ? (
            <p className="mt-3 text-sm text-console-danger" role="alert">
              {error}
            </p>
          ) : null}

          <div className="profile-edit-actions">
            <button
              type="button"
              className="console-ghost-btn"
              data-console-focus="profile-edit-cancel"
              onClick={onClose}
              disabled={busy}
            >
              Cancel
            </button>
            <button
              type="button"
              className="console-cta"
              data-console-focus="profile-edit-save"
              onClick={() => void handleSave()}
              disabled={busy}
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
