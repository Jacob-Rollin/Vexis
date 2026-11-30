import { useMemo, useState } from "react";
import {
  MedalsShowcase,
  SYSTEM_MEDALS_SEED,
  signOut,
  updateProfile,
  updateProfileStatus,
  uploadAvatar,
  VxProfileHeader,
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
  onMedalUnlock?: (medalId: string) => void;
};

const STATUSES: ProfileStatus[] = ["online", "in_game", "offline"];

export default function AccountScreen({
  session,
  onSessionChange,
  friendsCount = 0,
  onMedalUnlock,
}: Props) {
  const { user, profile } = session;
  const [localProfile, setLocalProfile] = useState(profile);
  const [displayName, setDisplayName] = useState(
    profile?.display_name || profile?.username || "",
  );
  const [bio, setBio] = useState(profile?.bio || "");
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
  const poolAvatar = avatarById(poolId);
  const avatarSrc = localProfile?.avatar_url || poolAvatar?.src || null;

  const unlockedIds = useMemo(() => {
    // Showcase uses local seed until listUserMedals refresh is wired into shell;
    // unlocked set is inferred from VX progress events via session profile medals toast.
    // For now show empty unlocked unless we track via a soft local cache.
    try {
      const raw = window.localStorage.getItem(`vexis.medals.unlocked.${user.$id}`);
      if (!raw) return new Set<string>();
      const parsed = JSON.parse(raw) as string[];
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set<string>();
    }
  }, [user.$id, localProfile?.vx_score]);

  function rememberUnlock(medalId: string) {
    try {
      const key = `vexis.medals.unlocked.${user.$id}`;
      const raw = window.localStorage.getItem(key);
      const list: string[] = raw ? (JSON.parse(raw) as string[]) : [];
      if (!list.includes(medalId)) {
        list.push(medalId);
        window.localStorage.setItem(key, JSON.stringify(list));
      }
    } catch {
      // ignore
    }
    onMedalUnlock?.(medalId);
  }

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

  async function handleSaveIdentity() {
    const clients = getAppwrite();
    if (!clients || !localProfile) return;
    setBusy(true);
    setError(null);
    try {
      const next = await updateProfile(clients, localProfile.id, {
        display_name: displayName.trim() || null,
        bio: bio.trim() || null,
      });
      setLocalProfile(next);
      onSessionChange({ user, profile: next });
      setNotice("Profile saved.");
      const customName =
        Boolean(next.display_name?.trim()) &&
        next.display_name !== next.username;
      if (customName || next.bio?.trim()) {
        rememberUnlock("sys_profile_bio");
      }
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
      rememberUnlock("sys_set_avatar");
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
      rememberUnlock("sys_set_avatar");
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
      <VxProfileHeader
        displayName={display || "Player"}
        username={copied ? "Copied!" : tag}
        avatarUrl={avatarSrc}
        vxScore={localProfile?.vx_score ?? 0}
        syncLevel={localProfile?.sync_level ?? 1}
      >
        <div className="vx-profile-actions">
          <button
            type="button"
            className="console-ghost-btn"
            data-console-focus="account-change-avatar"
            onClick={() => setShowPicker((v) => !v)}
            disabled={busy || !localProfile}
          >
            Change avatar
          </button>
          <button
            type="button"
            className="console-ghost-btn"
            onClick={() => void copyTag()}
            title="Copy Vexis ID"
          >
            Copy ID
          </button>
          <button
            type="button"
            className="console-ghost-btn"
            onClick={handleSignOut}
            disabled={busy}
          >
            Sign out
          </button>
        </div>
      </VxProfileHeader>

      <p className="mt-3 text-sm text-console-muted">
        {friendsCount} friend{friendsCount === 1 ? "" : "s"} · status{" "}
        {(localProfile?.status ?? "offline").replace("_", " ")}
      </p>

      {showPicker && (
        <section className="mb-10 mt-6 rounded-[var(--console-radius-lg)] border border-[var(--console-border)] bg-[rgba(24,27,33,0.85)] p-5">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
                Choose gamerpic
              </h2>
              <p className="mt-1 text-sm text-console-muted">
                Pool avatars upload to Appwrite — BYO art only.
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

      <section className="mb-10 mt-8">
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

      <section className="mb-10 max-w-lg">
        <h2 className="mb-3 font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
          Identity
        </h2>
        <div className="flex flex-col gap-3">
          <label className="console-field">
            <span className="mb-1 block text-xs text-console-muted">
              Display name
            </span>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={64}
              disabled={!localProfile || busy}
              data-console-focus="account-display-name"
            />
          </label>
          <label className="console-field">
            <span className="mb-1 block text-xs text-console-muted">Bio</span>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={280}
              rows={3}
              disabled={!localProfile || busy}
              data-console-focus="account-bio"
              className="w-full resize-y rounded-[var(--console-radius-md)] border border-[var(--console-border)] bg-[rgba(11,13,16,0.65)] px-3 py-2 text-sm"
            />
          </label>
          <button
            type="button"
            className="console-cta self-start"
            onClick={() => void handleSaveIdentity()}
            disabled={busy || !localProfile}
            data-console-focus="account-save-identity"
          >
            Save
          </button>
        </div>
      </section>

      <MedalsShowcase
        catalog={[...SYSTEM_MEDALS_SEED]}
        unlockedIds={unlockedIds}
      />

      {notice && (
        <p className="mt-4 text-sm text-console-accent-bright" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="mt-4 text-sm text-console-danger" role="alert">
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
