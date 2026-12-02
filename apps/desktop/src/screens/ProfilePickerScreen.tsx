import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AVATAR_SILHOUETTE_SRC,
  VxProfileHeader,
  padHintLabels,
  useGamepadNavigation,
  VexisLogo,
  type AuthSession,
  type GamepadFocusTarget,
} from "@retro-gaming/shared";
import ConsoleAtmosphere from "../components/ConsoleAtmosphere";
import { VEXIS_BRAND_BASE } from "../lib/assets";
import { avatarById, displayAvatarSrc } from "../lib/avatars";
import {
  isConsoleFocusCandidate,
  toConsoleFocusTargets,
} from "../lib/consoleFocus";
import {
  listLocalProfiles,
  type LocalProfile,
} from "../lib/localProfiles";
import { useUpdatePromptBlocksPad } from "../lib/updatePromptPad";

type Props = {
  /** Active Appwrite session if already signed in (cold boot). */
  session: AuthSession | null;
  onSelectProfile: (profile: LocalProfile) => void;
  onAddNew: () => void;
  onSignInExisting: (profile: LocalProfile) => void;
  /**
   * Prefer this tile after remount (e.g. B from Add-new auth).
   * Prevents snapping back to the first account after leaving Sign up.
   */
  initialFocusId?: string | null;
};

export default function ProfilePickerScreen({
  session,
  onSelectProfile,
  onAddNew,
  onSignInExisting,
  initialFocusId = null,
}: Props) {
  const [profiles, setProfiles] = useState<LocalProfile[]>(() =>
    listLocalProfiles(),
  );
  const [focusTargets, setFocusTargets] = useState<GamepadFocusTarget[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);
  /** Ignore residual A from Switch profile / Guide so we stay on Who's Playing. */
  const confirmArmedRef = useRef(false);
  const updateBlocksPad = useUpdatePromptBlocksPad();

  useEffect(() => {
    setProfiles(listLocalProfiles());
  }, [session?.user.$id]);

  useEffect(() => {
    confirmArmedRef.current = false;
    const t = window.setTimeout(() => {
      confirmArmedRef.current = true;
    }, 450);
    return () => window.clearTimeout(t);
  }, []);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) {
      setFocusTargets([]);
      return;
    }
    const nodes = Array.from(
      root.querySelectorAll<HTMLElement>("[data-console-focus]"),
    ).filter(isConsoleFocusCandidate);
    setFocusTargets(
      toConsoleFocusTargets(
        nodes,
        (el, i) => el.getAttribute("data-console-focus") || `picker-${i}`,
      ),
    );
  }, [profiles]);

  const gamepad = useGamepadNavigation({
    targets: focusTargets,
    // Update toast owns pad exclusively while interactive (same as ConsoleShell).
    enabled: !updateBlocksPad,
    mode: "spatial",
    focusResetKey: initialFocusId || "picker",
    initialFocusId,
    onConfirm: () => {
      // Suppress pad confirm until armed — mouse clicks still work immediately.
      if (!confirmArmedRef.current) return false;
    },
  });

  const hints = padHintLabels(gamepad.padFamily);

  function handleSelect(profile: LocalProfile) {
    if (session?.user.$id === profile.userId) {
      onSelectProfile(profile);
      return;
    }
    onSignInExisting(profile);
  }

  return (
    <div className="profile-picker xbox-shell" ref={rootRef}>
      <ConsoleAtmosphere />
      <div className="profile-picker-inner">
        <header className="profile-picker-head">
          <div className="mb-3 flex justify-center">
            <VexisLogo
              variant="dark"
              layout="mark"
              size="md"
              basePath={VEXIS_BRAND_BASE}
            />
          </div>
          <p className="profile-picker-kicker">Vexis</p>
          <h1 className="profile-picker-title">Who&apos;s playing today?</h1>
          <p className="profile-picker-sub">
            Pick a local profile or add a new account.
          </p>
        </header>

        <div
          className="profile-picker-row is-bpm"
          data-console-scroll-row
          role="list"
          aria-label="Profiles"
        >
          {profiles.map((profile) => {
            const pool = avatarById(profile.avatarPoolId);
            // Heal Storage / `/avatars/…` the same way friends list does so
            // packaged file:// never shows a blank circle.
            const src =
              displayAvatarSrc(profile.avatarUrl) ||
              pool?.src ||
              null;
            const initial = (profile.displayName || "?").slice(0, 1).toUpperCase();
            const warm =
              session?.user.$id === profile.userId ? "Session ready" : null;
            return (
              <button
                key={profile.userId}
                type="button"
                role="listitem"
                className="profile-picker-tile is-bpm"
                data-console-focus={`picker-profile-${profile.userId}`}
                onClick={() => handleSelect(profile)}
              >
                <span className="profile-picker-avatar is-bpm" aria-hidden>
                  {src ? (
                    <img
                      src={src}
                      alt=""
                      onError={(e) => {
                        const el = e.currentTarget;
                        if (el.dataset.avatarFallback === "1") return;
                        el.dataset.avatarFallback = "1";
                        const fallback =
                          pool?.src || AVATAR_SILHOUETTE_SRC;
                        el.src = fallback;
                      }}
                    />
                  ) : (
                    <span>{initial}</span>
                  )}
                </span>
                <span className="profile-picker-name">{profile.displayName}</span>
                {profile.username ? (
                  <span className="profile-picker-tag">{profile.username}</span>
                ) : null}
                {warm ? (
                  <span className="profile-picker-warm">{warm}</span>
                ) : null}
                {session?.user.$id === profile.userId ? (
                  <VxProfileHeader
                    compact
                    displayName={profile.displayName}
                    vxScore={session.profile?.vx_score ?? 0}
                    syncLevel={session.profile?.sync_level ?? 1}
                    className="profile-picker-vx"
                  />
                ) : null}
              </button>
            );
          })}

          <button
            type="button"
            role="listitem"
            className="profile-picker-tile is-bpm is-add"
            data-console-focus="picker-add"
            onClick={onAddNew}
          >
            <span className="profile-picker-avatar is-bpm is-add" aria-hidden>
              +
            </span>
            <span className="profile-picker-name">Add new</span>
            <span className="profile-picker-tag">Sign up</span>
          </button>
        </div>
      </div>

      <footer className="console-hints profile-picker-hints">
        <div className="console-hint-row">
          <span className="inline-flex items-center gap-1.5">
            <kbd className="console-hint-key">{hints.confirm}</kbd>
            <span>Select</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <kbd className="console-hint-key">{hints.back}</kbd>
            <span>Back</span>
          </span>
        </div>
      </footer>
    </div>
  );
}
