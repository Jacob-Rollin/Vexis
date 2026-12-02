"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  MedalsShowcase,
  SYSTEM_MEDALS_SEED,
  VxProfileHeader,
  listUserMedals,
  signOut,
  updateProfileStatus,
  uploadAvatar,
  useMedalUnlock,
  MedalToast,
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
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(() => new Set());
  const fileRef = useRef<HTMLInputElement>(null);
  const clients = getAppwrite();

  const medals = useMedalUnlock({
    clients,
    userId: user.$id,
    enabled: Boolean(clients),
    onProfileProgress: (vx, sync) => {
      if (!localProfile) return;
      const next = { ...localProfile, vx_score: vx, sync_level: sync };
      setLocalProfile(next);
      onSessionChange({ user, profile: next });
    },
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!clients) return;
      try {
        const owned = await listUserMedals(clients, user.$id);
        if (!cancelled) setUnlockedIds(new Set(owned.map((m) => m.medal_id)));
      } catch {
        // offline
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clients, user.$id, localProfile?.vx_score]);

  const showcaseUnlocked = useMemo(() => {
    const merged = new Set(unlockedIds);
    for (const id of medals.unlockedIds) merged.add(id);
    return merged;
  }, [unlockedIds, medals.unlockedIds]);

  async function handleSignOut() {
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
    if (!clients || !localProfile) return;
    setBusy(true);
    setError(null);
    try {
      const next = await updateProfileStatus(clients, localProfile.id, status, {
        current: localProfile,
      });
      setLocalProfile(next);
      onSessionChange({ user, profile: next });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update status");
    } finally {
      setBusy(false);
    }
  }

  async function handleAvatar(file: File | undefined) {
    if (!clients || !localProfile || !file) return;
    setBusy(true);
    setError(null);
    try {
      const next = await uploadAvatar(clients, localProfile.id, file);
      setLocalProfile(next);
      onSessionChange({ user, profile: next });
      void medals.unlock("sys_set_avatar");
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
    <section className="w-full max-w-2xl">
      {medals.currentToast ? (
        <div className="medal-toast-host" style={{ position: "fixed" }}>
          <MedalToast
            medal={medals.currentToast.medal}
            vxScore={medals.currentToast.vx_score}
            syncLevel={medals.currentToast.sync_level}
            onDismiss={medals.dismissToast}
          />
        </div>
      ) : null}

      <VxProfileHeader
        displayName={display || "Player"}
        username={localProfile?.username ? `@${localProfile.username}` : user.email}
        avatarUrl={localProfile?.avatar_url}
        vxScore={localProfile?.vx_score ?? 0}
        syncLevel={localProfile?.sync_level ?? 1}
      >
        <button
          type="button"
          className="vx-cta"
          onClick={() => fileRef.current?.click()}
          disabled={busy || !localProfile}
        >
          Upload avatar
        </button>
      </VxProfileHeader>
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => handleAvatar(e.target.files?.[0])}
      />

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

      <div className="mt-10">
        <MedalsShowcase
          catalog={[...SYSTEM_MEDALS_SEED]}
          unlockedIds={showcaseUnlocked}
        />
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
