import { useState } from "react";
import {
  signOut,
  updateProfile,
  updateProfileStatus,
  uploadAvatar,
  type AuthSession,
  type ProfileStatus,
} from "@retro-gaming/shared";
import AvatarPicker from "../components/AvatarPicker";
import {
  avatarById,
  avatarFileFromPool,
  getSavedAvatarId,
  saveAvatarId,
  type AvatarOption,
} from "../lib/avatars";
import { getAppwrite } from "../lib/appwrite";
import { copyText, formatGamertag } from "../lib/identity";

type Props = {
  session: AuthSession;
  onSessionChange: (session: AuthSession | null) => void;
  friendsCount?: number;
};

const STATUSES: ProfileStatus[] = ["online", "in_game", "offline"];

export default function AccountScreen({
  session,
  onSessionChange,
  friendsCount = 0,
}: Props) {
  const { user, profile } = session;
  const [localProfile, setLocalProfile] = useState(profile);
  const [displayName, setDisplayName] = useState(
    profile?.display_name || profile?.username || "",
  );
  const [poolId, setPoolId] = useState<string | null>(getSavedAvatarId());
  const [showPicker, setShowPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const display =
    localProfile?.display_name ||
    localProfile?.username ||
    user.name ||
    user.email;
  const tag = formatGamertag(localProfile?.username || display, user.$id);
  const scoreStub = localProfile?.is_pro ? "Pro" : "—";
  const poolAvatar = avatarById(poolId);
  const avatarSrc = localProfile?.avatar_url || poolAvatar?.src || null;

  async function handleSignOut() {
    const clients = getAppwrite();
    if (!clients) return;
    setBusy(true);
    try {
      await signOut(clients);
      onSessionChange(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleStatus(status: ProfileStatus) {
    const clients = getAppwrite();
    if (!clients || !localProfile) return;
    setBusy(true);
    setError(null);
    try {
      const next = await updateProfileStatus(clients, localProfile.id, status);
      setLocalProfile(next);
      onSessionChange({ user, profile: next });
    } catch (err) {
      setError(formatErr(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveName() {
    const clients = getAppwrite();
    if (!clients || !localProfile) return;
    setBusy(true);
    setError(null);
    try {
      const next = await updateProfile(clients, localProfile.id, {
        display_name: displayName.trim() || null,
      });
      setLocalProfile(next);
      onSessionChange({ user, profile: next });
      setNotice("Display name saved.");
    } catch (err) {
      setError(formatErr(err));
    } finally {
      setBusy(false);
    }
  }

  async function handlePoolSelect(avatar: AvatarOption) {
    const clients = getAppwrite();
    if (!clients || !localProfile) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const file = await avatarFileFromPool(avatar);
      const next = await uploadAvatar(clients, localProfile.id, file);
      saveAvatarId(avatar.id);
      setPoolId(avatar.id);
      setLocalProfile(next);
      onSessionChange({ user, profile: next });
      setNotice(`Avatar set to ${avatar.name}.`);
      setShowPicker(false);
    } catch (err) {
      setError(formatErr(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleCustomUpload(file: File | undefined) {
    const clients = getAppwrite();
    if (!clients || !localProfile || !file) return;
    setBusy(true);
    setError(null);
    try {
      const next = await uploadAvatar(clients, localProfile.id, file);
      setLocalProfile(next);
      onSessionChange({ user, profile: next });
      setNotice("Custom avatar uploaded.");
      setShowPicker(false);
    } catch (err) {
      setError(formatErr(err));
    } finally {
      setBusy(false);
    }
  }

  async function copyTag() {
    try {
      await copyText(tag);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Could not copy Vexis ID");
    }
  }

  return (
    <div className="screen-pad animate-fade-up">
      <header className="profile-hero">
        <div className="profile-hero-avatar-wrap">
          <div className="console-avatar is-circle is-xl">
            {avatarSrc ? (
              <img src={avatarSrc} alt="" />
            ) : (
              <span>{(display ?? "?").slice(0, 1).toUpperCase()}</span>
            )}
          </div>
          <button
            type="button"
            className="console-ghost-btn profile-change-avatar"
            data-console-focus="account-change-avatar"
            onClick={() => setShowPicker((v) => !v)}
            disabled={busy || !localProfile}
          >
            Change avatar
          </button>
        </div>

        <div className="min-w-0 flex-1">
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
            Profile
          </p>
          <h1 className="mt-1 font-display text-4xl font-semibold tracking-tight">
            {display}
          </h1>
          <button
            type="button"
            className="profile-tag"
            onClick={() => void copyTag()}
            title="Copy Vexis ID"
          >
            {copied ? "Copied!" : tag}
          </button>

          <div className="profile-stats">
            <div className="profile-stat">
              <span className="profile-stat-value">{scoreStub}</span>
              <span className="profile-stat-label">Score</span>
            </div>
            <div className="profile-stat">
              <span className="profile-stat-value">{friendsCount}</span>
              <span className="profile-stat-label">Friends</span>
            </div>
            <div className="profile-stat">
              <span className="profile-stat-value capitalize">
                {(localProfile?.status ?? "offline").replace("_", " ")}
              </span>
              <span className="profile-stat-label">Status</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          className="console-ghost-btn self-start"
          onClick={handleSignOut}
          disabled={busy}
        >
          Sign out
        </button>
      </header>

      {showPicker && (
        <section className="mb-10 rounded-[var(--console-radius-lg)] border border-[var(--console-border)] bg-[rgba(24,27,33,0.85)] p-5">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
                Choose gamerpic
              </h2>
              <p className="mt-1 text-sm text-console-muted">
                Generic pool only — no trademarked characters. Uploads to Appwrite
                avatars.
              </p>
            </div>
            <label className="console-ghost-btn cursor-pointer">
              Upload custom
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                disabled={busy || !localProfile}
                onChange={(e) => handleCustomUpload(e.target.files?.[0])}
              />
            </label>
          </div>
          <AvatarPicker
            selectedId={poolId}
            onSelect={handlePoolSelect}
            disabled={busy || !localProfile}
          />
        </section>
      )}

      <section className="mb-10">
        <h2 className="mb-3 font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
          Presence
        </h2>
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              disabled={busy || !localProfile}
              className={`console-status-chip ${localProfile?.status === s ? "is-active" : ""}`}
              onClick={() => handleStatus(s)}
            >
              <span className={`console-status-dot status-${s}`} />
              {s.replace("_", " ")}
            </button>
          ))}
        </div>
      </section>

      <section className="mb-10 max-w-md">
        <h2 className="mb-3 font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
          Display name
        </h2>
        <div className="flex flex-wrap gap-2">
          <label className="console-field flex-1">
            <span className="sr-only">Display name</span>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={64}
              disabled={!localProfile || busy}
            />
          </label>
          <button
            type="button"
            className="console-cta"
            onClick={handleSaveName}
            disabled={busy || !localProfile}
          >
            Save
          </button>
        </div>
      </section>

      {notice && (
        <p className="text-sm text-console-accent-bright" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="text-sm text-console-danger" role="alert">
          {error}
        </p>
      )}
      {!localProfile && (
        <p className="mt-4 text-sm text-console-warn">
          Profile document missing — finish Appwrite bootstrap / create a profile
          on sign-up.
        </p>
      )}
    </div>
  );
}

function formatErr(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) {
    return String((err as { message: string }).message);
  }
  return "Account update failed.";
}
