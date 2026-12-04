import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation } from "convex/react";
import {
  AVATAR_FRAMES,
  FAVORITE_SYSTEM_OPTIONS,
  MedalBadge,
  PIONEER_MEDAL_ID,
  SYSTEM_MEDALS_SEED,
  VexisAvatar,
  avatarFrameUnlockShortLabel,
  avatarFrameUnlocked,
  httpsArtUrl,
  mapConvexProfile,
  normalizeAvatarFrame,
  playUiSfx,
  resolvePersistedAvatarFrame,
  useGamepadNavigation,
  type AuthSession,
  type AvatarFrameId,
  type ConvexPublicProfile,
  type GamepadFocusTarget,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import { displayAvatarSrc } from "../lib/avatars";
import {
  isConsoleFocusCandidate,
  toConsoleFocusTargets,
} from "../lib/consoleFocus";
import { listFavorites } from "../lib/favorites";
import { isOskField } from "./OnScreenKeyboard";
import { useUpdatePromptBlocksPad } from "../lib/updatePromptPad";

type LocalGame = {
  id: string;
  title: string;
  coverArtUrl: string | null;
  /** Public https cover — preferred for peer-visible signature backdrops. */
  coverRemoteUrl?: string | null;
  consoleSystem?: string;
};

type Props = {
  open: boolean;
  session: AuthSession;
  onClose: () => void;
  onSessionChange: (session: AuthSession) => void;
  onMedalUnlock?: (medalId: string) => void;
  /** Local library for Signature Game picker. */
  games?: LocalGame[];
};

const MAX_PINNED = 3;
const SYSTEM_MEDAL_IDS = new Set(SYSTEM_MEDALS_SEED.map((m) => m.id));

/** Keep only known system Medal ids so the header matches highlighted pins. */
function sanitizePinned(ids: string[] | null | undefined): string[] {
  if (!ids?.length) return [];
  const out: string[] = [];
  for (const raw of ids) {
    const id = typeof raw === "string" ? raw.trim() : "";
    if (!id || !SYSTEM_MEDAL_IDS.has(id) || out.includes(id)) continue;
    out.push(id);
    if (out.length >= MAX_PINNED) break;
  }
  return out;
}


export const OPEN_OSK_EVENT = "vexis:open-osk";

/**
 * Controller-friendly edit modal: bio, favorite console, pinned Medals,
 * avatar frames, signature game. Locked frames stay focusable so pad can
 * read Sync gates, but A / click never equips them.
 *
 * Portaled to document.body with its own pad loop (shell cannot see portal
 * nodes). Marks `.xbox-shell` inert so Edit Profile cannot keep a focus ring.
 */
export default function ProfileEditModal({
  open,
  session,
  onClose,
  onSessionChange,
  onMedalUnlock,
  games = [],
}: Props) {
  const profile = session.profile;
  const updateMine = useMutation(api.profiles.updateMine);
  const panelRef = useRef<HTMLDivElement>(null);
  const [targets, setTargets] = useState<GamepadFocusTarget[]>([]);
  const [oskOpen, setOskOpen] = useState(false);
  const updateBlocksPad = useUpdatePromptBlocksPad();
  /**
   * Residual A from Profile “Edit Profile” must not open the OSK on Display
   * name the instant the modal mounts — modal only until the user confirms
   * a text field (or Esc/B closes).
   */
  const confirmArmedRef = useRef(false);
  const backArmedRef = useRef(false);
  const ignoreOverlayCloseUntilRef = useRef(0);
  const [displayName, setDisplayName] = useState(
    profile?.display_name || profile?.username || "",
  );
  const [bio, setBio] = useState(profile?.bio || "");
  const [favoriteSystem, setFavoriteSystem] = useState(
    profile?.favorite_system?.trim() || "",
  );
  const [pinned, setPinned] = useState<string[]>(() =>
    sanitizePinned(profile?.pinned_medals),
  );
  /** When pins are full, the pinned Medal selected to swap out. */
  const [replaceTarget, setReplaceTarget] = useState<string | null>(null);
  const [frameId, setFrameId] = useState<AvatarFrameId>("default");
  const [sigTitle, setSigTitle] = useState(
    profile?.signature_game_title || "",
  );
  const [sigCover, setSigCover] = useState(
    profile?.signature_game_cover || "",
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

  const syncLevel = profile?.sync_level ?? 1;
  const hasApex = unlockedIds.has(PIONEER_MEDAL_ID);
  const avatarSrc = displayAvatarSrc(profile?.avatar_url);

  useEffect(() => {
    if (!open || !profile) return;
    setDisplayName(profile.display_name || profile.username || "");
    setBio(profile.bio || "");
    setFavoriteSystem(profile.favorite_system?.trim() || "");
    setPinned(sanitizePinned(profile.pinned_medals));
    setReplaceTarget(null);
    const nextFrame = normalizeAvatarFrame(profile.avatar_frame);
    const level = profile.sync_level ?? 1;
    setFrameId(
      avatarFrameUnlocked(nextFrame, level, { hasApexMedal: hasApex })
        ? nextFrame
        : "default",
    );
    setSigTitle(profile.signature_game_title || "");
    setSigCover(profile.signature_game_cover || "");
    setError(null);
  }, [open, profile, hasApex]);

  useLayoutEffect(() => {
    if (!open) {
      setTargets([]);
      return;
    }
    const root = panelRef.current;
    if (!root) {
      setTargets([]);
      return;
    }
    const nodes = Array.from(
      root.querySelectorAll<HTMLElement>("[data-console-focus]"),
    ).filter(isConsoleFocusCandidate);
    setTargets(
      toConsoleFocusTargets(
        nodes,
        (el, i) => el.getAttribute("data-console-focus") || `profile-edit-${i}`,
      ),
    );
    // Layout harvest only — do not re-enable MutationObserver target scan.
  }, [
    open,
    busy,
    pinned,
    replaceTarget,
    frameId,
    sigTitle,
    favoriteSystem,
    games.length,
  ]);

  useEffect(() => {
    if (!open) return;
    const check = () =>
      setOskOpen(Boolean(document.querySelector(".osk-overlay")));
    check();
    const mo = new MutationObserver(check);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [open]);

  useEffect(() => {
    if (!open) {
      confirmArmedRef.current = false;
      backArmedRef.current = false;
      return;
    }
    confirmArmedRef.current = false;
    backArmedRef.current = false;
    ignoreOverlayCloseUntilRef.current = Date.now() + 400;
    const t = window.setTimeout(() => {
      confirmArmedRef.current = true;
      backArmedRef.current = true;
    }, 450);
    return () => window.clearTimeout(t);
  }, [open]);

  useGamepadNavigation({
    targets,
    enabled: open && targets.length > 0 && !updateBlocksPad && !oskOpen,
    mode: "spatial",
    wrap: false,
    focusResetKey: open ? "profile-edit" : null,
    // Land on Display name for pad browse — OSK only after armed A confirm.
    initialFocusId: "profile-edit-name",
    onConfirm: (t) => {
      if (!confirmArmedRef.current) return false;
      if (isOskField(t.element)) {
        window.dispatchEvent(
          new CustomEvent(OPEN_OSK_EVENT, { detail: t.element }),
        );
        return false;
      }
    },
    onBack: () => {
      if (!backArmedRef.current) return false;
      onClose();
      return false;
    },
  });

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        if (!backArmedRef.current) return;
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Inert the console shell so mouse / AT / residual focus cannot drive
  // Profile chrome (Edit Profile button) while this portal owns the pad.
  useEffect(() => {
    if (!open) return;
    const shell = document.querySelector(".xbox-shell");
    if (!(shell instanceof HTMLElement)) return;
    const prev = shell.inert;
    shell.inert = true;
    return () => {
      shell.inert = prev;
    };
  }, [open]);

  /**
   * Open slot → add. Full → select a pinned Medal, then pick its replacement.
   * Clicking the replace target again unpins it (opens a slot).
   */
  function togglePin(medalId: string) {
    const isPinned = pinned.includes(medalId);
    const full = pinned.length >= MAX_PINNED;

    if (isPinned) {
      if (full && replaceTarget !== medalId) {
        setReplaceTarget(medalId);
        playUiSfx("confirm");
        return;
      }
      setPinned(pinned.filter((id) => id !== medalId));
      setReplaceTarget(null);
      playUiSfx("back");
      return;
    }

    if (!full) {
      setPinned([...pinned, medalId]);
      setReplaceTarget(null);
      playUiSfx("confirm");
      return;
    }

    if (replaceTarget && pinned.includes(replaceTarget)) {
      setPinned(pinned.map((id) => (id === replaceTarget ? medalId : id)));
      setReplaceTarget(null);
      playUiSfx("confirm");
      return;
    }

    // Full with no replace target yet — need select-then-replace.
    playUiSfx("back");
  }

  function selectFrame(id: AvatarFrameId) {
    const unlocked = avatarFrameUnlocked(id, syncLevel, {
      hasApexMedal: hasApex,
    });
    if (!unlocked) {
      playUiSfx("back");
      return;
    }
    setFrameId(id);
    playUiSfx("confirm");
  }

  function selectSignature(game: LocalGame | null) {
    if (!game) {
      setSigTitle("");
      setSigCover("");
      playUiSfx("back");
      return;
    }
    setSigTitle(game.title);
    // Never persist vexis-art:// — peers can't load the local Electron protocol.
    setSigCover(
      httpsArtUrl(game.coverRemoteUrl) ||
        httpsArtUrl(game.coverArtUrl) ||
        "",
    );
    playUiSfx("confirm");
  }

  async function handleSave() {
    if (!profile) return;
    const frameToSave = resolvePersistedAvatarFrame(frameId, syncLevel, {
      hasApexMedal: hasApex,
    });
    const pinsToSave = sanitizePinned(pinned);
    setBusy(true);
    setError(null);
    try {
      const raw = await updateMine({
        displayName: displayName.trim() || null,
        bio: bio.trim() || null,
        favoriteSystem: favoriteSystem.trim() || null,
        pinnedMedals: pinsToSave,
        avatarFrame: frameToSave,
        signatureGameTitle: sigTitle.trim() || null,
        signatureGameCover: sigCover.trim() || null,
      });
      const next = mapConvexProfile(raw as ConvexPublicProfile);
      onSessionChange({ user: session.user, profile: next });
      const customName =
        Boolean(next.display_name?.trim()) &&
        next.display_name !== next.username;
      if (customName || next.bio?.trim()) {
        onMedalUnlock?.("sys_profile_bio");
      }
      playUiSfx("confirm");
      onClose();
    } catch (err) {
      setError(
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Could not save profile.",
      );
      playUiSfx("back");
    } finally {
      setBusy(false);
    }
  }

  const pinCandidates = SYSTEM_MEDALS_SEED.filter(
    (m) => unlockedIds.has(m.id) || pinned.includes(m.id),
  );

  const sigGames = useMemo(() => {
    const favIds = new Set(listFavorites(session.user.$id));
    // Favorites always list (title fallback when cover missing); others need cover.
    const eligible = games.filter(
      (g) => Boolean(g.coverArtUrl || g.coverRemoteUrl) || favIds.has(g.id),
    );
    const favs = eligible.filter((g) => favIds.has(g.id));
    const rest = eligible.filter((g) => !favIds.has(g.id));
    return [...favs, ...rest].slice(0, 24);
  }, [games, session.user.$id]);

  const pinHint = (() => {
    if (pinCandidates.length === 0) return null;
    if (pinned.length < MAX_PINNED) {
      return "Open slot — scroll the list and A to add.";
    }
    if (replaceTarget) {
      const label =
        SYSTEM_MEDALS_SEED.find((m) => m.id === replaceTarget)?.title ??
        "pinned Medal";
      return `Replacing ${label} — pick a new Medal.`;
    }
    return "Full — select a pinned Medal, then pick its replacement.";
  })();


  if (!open || !profile || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="profile-edit-overlay"
      role="presentation"
      data-profile-edit="true"
      onClick={() => {
        if (Date.now() < ignoreOverlayCloseUntilRef.current) return;
        onClose();
      }}
    >
      <div
        className="profile-edit-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-edit-title"
        data-console-scroll-y
        ref={panelRef}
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
              Favorite console
            </p>
            <p className="profile-edit-fav-hint">
              Shown on your Profile card — A to select, A · Save to keep.
            </p>
            <ul
              className="profile-edit-fav-list"
              role="listbox"
              aria-label="Favorite console"
            >
              <li>
                <button
                  type="button"
                  role="option"
                  aria-selected={!favoriteSystem}
                  className={`profile-edit-fav${!favoriteSystem ? " is-active" : ""}`}
                  data-console-focus="profile-edit-fav-none"
                  disabled={busy}
                  onClick={() => {
                    setFavoriteSystem("");
                    playUiSfx("back");
                  }}
                >
                  None
                </button>
              </li>
              {FAVORITE_SYSTEM_OPTIONS.map((sys) => {
                const active = favoriteSystem === sys;
                return (
                  <li key={sys}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={`profile-edit-fav${active ? " is-active" : ""}`}
                      data-console-focus={`profile-edit-fav-${sys}`}
                      disabled={busy}
                      onClick={() => {
                        setFavoriteSystem(sys);
                        playUiSfx("confirm");
                      }}
                    >
                      {sys}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="mt-4">
            <p className="mb-2 font-mono text-xs uppercase tracking-[0.18em] text-console-muted">
              Avatar frame
            </p>
            <p className="profile-edit-frames-hint">
              Sync Level {syncLevel}
              {hasApex ? " · Apex Medal" : ""} — locked frames stay browsable,
              not equippable.
            </p>
            <div className="profile-edit-frame-preview">
              <VexisAvatar
                src={avatarSrc}
                name={displayName || "Player"}
                size={72}
                frameId={frameId}
              />
              <div className="profile-edit-frame-preview-meta">
                <strong>
                  {AVATAR_FRAMES.find((f) => f.id === frameId)?.label ??
                    "Default"}
                </strong>
                <span>Equipped</span>
              </div>
            </div>
            <ul className="profile-edit-frames" role="listbox" aria-label="Avatar frames">
              {AVATAR_FRAMES.map((frame) => {
                const unlocked = avatarFrameUnlocked(frame.id, syncLevel, {
                  hasApexMedal: hasApex,
                });
                const active = unlocked && frameId === frame.id;
                return (
                  <li key={frame.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      aria-disabled={!unlocked}
                      title={
                        unlocked
                          ? frame.description
                          : avatarFrameUnlockShortLabel(frame)
                      }
                      className={`profile-edit-frame${active ? " is-active" : ""}${!unlocked ? " is-locked" : ""}`}
                      data-console-focus={`profile-edit-frame-${frame.id}`}
                      disabled={busy}
                      onClick={() => selectFrame(frame.id)}
                    >
                      <span className="profile-edit-frame-swatch" aria-hidden>
                        <VexisAvatar // pragma: allowlist secret
                          src={avatarSrc}
                          name={displayName || "Player"}
                          size={48}
                          frameId={frame.id}
                        />
                        {!unlocked ? (
                          <span className="profile-edit-frame-lock">
                            <svg
                              viewBox="0 0 16 16"
                              width="14"
                              height="14"
                              fill="currentColor"
                              aria-hidden
                            >
                              <path d="M8 1.5A2.75 2.75 0 0 0 5.25 4.25V6H4.5A1.5 1.5 0 0 0 3 7.5v5A1.5 1.5 0 0 0 4.5 14h7A1.5 1.5 0 0 0 13 12.5v-5A1.5 1.5 0 0 0 11.5 6h-.75V4.25A2.75 2.75 0 0 0 8 1.5Zm1.25 4.5h-2.5V4.25a1.25 1.25 0 1 1 2.5 0V6Z" />
                            </svg>
                          </span>
                        ) : null}
                        {active ? (
                          <span className="profile-edit-frame-check">Equipped</span>
                        ) : null}
                      </span>
                      <span className="profile-edit-frame-copy">
                        <span className="profile-edit-frame-label">
                          {frame.label}
                        </span>
                        <span className="profile-edit-frame-meta">
                          {unlocked
                            ? active
                              ? "Equipped"
                              : "A · Equip"
                            : avatarFrameUnlockShortLabel(frame)}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="mt-4">
            <p className="mb-2 font-mono text-xs uppercase tracking-[0.18em] text-console-muted">
              Signature game
            </p>
            <button
              type="button"
              className={`profile-edit-sig-clear${!sigTitle ? " is-active" : ""}`}
              data-console-focus="profile-edit-sig-none"
              disabled={busy}
              onClick={() => selectSignature(null)}
            >
              None
            </button>
            {sigGames.length === 0 ? (
              <p className="mt-2 text-sm text-console-muted">
                Favorite a game (or add cover art) to pin a signature backdrop.
              </p>
            ) : (
              <ul className="profile-edit-sig-list">
                {sigGames.map((g) => {
                  const active = sigTitle === g.title;
                  const cover = g.coverArtUrl || g.coverRemoteUrl;
                  return (
                    <li key={g.id}>
                      <button
                        type="button"
                        className={`profile-edit-sig${active ? " is-active" : ""}${!cover ? " is-title-only" : ""}`}
                        data-console-focus={`profile-edit-sig-${g.id}`}
                        disabled={busy}
                        onClick={() => selectSignature(g)}
                      >
                        {cover ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={cover} alt="" />
                        ) : (
                          <span className="profile-edit-sig-fallback" aria-hidden>
                            {g.title.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        <span>{g.title}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="mt-4">
            <p className="mb-2 font-mono text-xs uppercase tracking-[0.18em] text-console-muted">
              Pinned Medals ({pinned.length}/{MAX_PINNED})
            </p>
            {pinHint ? (
              <p className="profile-edit-pins-hint">{pinHint}</p>
            ) : null}
            {pinCandidates.length === 0 ? (
              <p className="text-sm text-console-muted">
                Unlock Medals to pin them on your card.
              </p>
            ) : (
              <ul className="profile-edit-pins">
                {pinCandidates.map((medal) => {
                  const active = pinned.includes(medal.id);
                  const replacing = replaceTarget === medal.id;
                  return (
                    <li key={medal.id}>
                      <button
                        type="button"
                        className={`profile-edit-pin${active ? " is-active" : ""}${replacing ? " is-replace-target" : ""}`}
                        data-console-focus={`profile-edit-pin-${medal.id}`}
                        disabled={busy}
                        onClick={() => togglePin(medal.id)}
                      >
                        <MedalBadge
                          medalId={medal.id}
                          iconName={medal.icon_name}
                          tier={medal.tier}
                          size={18}
                        />
                        <span>{medal.title}</span>
                        {replacing ? (
                          <span className="profile-edit-pin-replace">Replace</span>
                        ) : null}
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
              B · Cancel
            </button>
            <button
              type="button"
              className="console-cta"
              data-console-focus="profile-edit-save"
              onClick={() => void handleSave()}
              disabled={busy}
            >
              A · Save
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
