"use client";

import { useRef, useState } from "react";
import {
  signOut,
  updateProfileStatus,
  uploadAvatar,
  type AuthSession,
  type ProfileStatus,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";

type Props = {
  session: AuthSession;
  onSessionChange: (session: AuthSession | null) => void;
};

const STATUSES: ProfileStatus[] = ["online", "in_game", "offline"];

export default function ProfileStub({ session, onSessionChange }: Props) {
  const { user, profile } = session;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localProfile, setLocalProfile] = useState(profile);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleSignOut() {
    const clients = getAppwrite();
    if (!clients) return;
    setBusy(true);
    try {
      await signOut(clients);
      onSessionChange(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-out failed");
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
      setError(err instanceof Error ? err.message : "Could not update status");
    } finally {
      setBusy(false);
    }
  }

  async function handleAvatar(file: File | undefined) {
    const clients = getAppwrite();
    if (!clients || !localProfile || !file) return;
    setBusy(true);
    setError(null);
    try {
      const next = await uploadAvatar(clients, localProfile.id, file);
      setLocalProfile(next);
      onSessionChange({ user, profile: next });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Avatar upload failed");
    } finally {
      setBusy(false);
    }
  }

  const display =
    localProfile?.display_name ||
    localProfile?.username ||
    user.name ||
    user.email;

  return (
    <section className="w-full max-w-lg">
      <div className="flex items-start gap-5">
        <button
          type="button"
          className="vx-avatar"
          onClick={() => fileRef.current?.click()}
          disabled={busy || !localProfile}
          title="Upload avatar"
          aria-label="Upload avatar"
        >
          {localProfile?.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={localProfile.avatar_url} alt="" />
          ) : (
            <span>{(display ?? "?").slice(0, 1).toUpperCase()}</span>
          )}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => handleAvatar(e.target.files?.[0])}
        />

        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--vx-deep)]">
            Profile
          </p>
          <h2
            className="mt-1 truncate text-3xl font-bold tracking-tight text-[var(--text)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {display}
          </h2>
          {localProfile?.username && (
            <p className="mt-1 text-sm text-[var(--muted)]">
              @{localProfile.username}
            </p>
          )}
          <p className="mt-2 text-sm text-[var(--ink)]">{user.email}</p>
        </div>
      </div>

      <div className="mt-8">
        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
          Status
        </p>
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              disabled={busy || !localProfile}
              className={`vx-status-chip ${localProfile?.status === s ? "is-active" : ""}`}
              onClick={() => handleStatus(s)}
            >
              <span className={`vx-status-dot status-${s}`} />
              {s.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      {!localProfile && (
        <p className="mt-6 text-sm text-[var(--warn)]">
          No profile document yet. Sign up creates one; existing accounts may need a
          one-time profile create from desktop.
        </p>
      )}

      {error && (
        <p className="mt-4 text-sm text-[var(--danger)]" role="alert">
          {error}
        </p>
      )}

      <button
        type="button"
        className="vx-cta mt-8"
        onClick={handleSignOut}
        disabled={busy}
      >
        Sign out
      </button>
    </section>
  );
}
