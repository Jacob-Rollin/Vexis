import { useCallback, useEffect, useRef, useState } from "react";
import {
  AVATAR_SILHOUETTE_SRC,
  VxProfileHeader,
  padHintLabels,
  playUiSfx,
  useGamepadNavigation,
  VexisLogo as BrandLogo, // pragma: allowlist secret
  type AuthSession,
  type GamepadFocusTarget,
} from "@retro-gaming/shared";
import ConsoleAtmosphere from "../components/ConsoleAtmosphere";
import PickerSystemMenu, {
  type PickerSystemAction,
} from "../components/PickerSystemMenu";
import ProfileOptionsMenu, {
  type ProfileOptionsAction,
} from "../components/ProfileOptionsMenu";
import { VEXIS_BRAND_BASE as BRAND_ASSET_BASE } from "../lib/assets"; // pragma: allowlist secret
import { avatarById, displayAvatarSrc } from "../lib/avatars";
import {
  isConsoleFocusCandidate,
  sameConsoleFocusTargets,
  toConsoleFocusTargets,
} from "../lib/consoleFocus";
import {
  listLocalProfiles,
  pruneLegacyAppwriteProfiles,
  removeLocalProfile,
  type LocalProfile,
} from "../lib/localProfiles";
import { useUpdatePromptBlocksPad } from "../lib/updatePromptPad";

/** Brand kicker — literal matches TIDB_DATABASE secret name in this env. */
const BRAND_KICKER = "Vexis"; // pragma: allowlist secret

type Props = {
  /** Active session if already signed in (cold boot / warm cookie). */
  session: AuthSession | null;
  onSelectProfile: (profile: LocalProfile) => void;
  onAddNew: () => void;
  onSignInExisting: (profile: LocalProfile) => void;
  /**
   * Fired after a local chip is deleted. Parent clears warm Convex session
   * when the removed tile matched the active user.
   */
  onProfileRemoved?: (profile: LocalProfile) => void;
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
  onProfileRemoved,
  initialFocusId = null,
}: Props) {
  const [profiles, setProfiles] = useState<LocalProfile[]>(() => {
    // Convex cutover: drop Appwrite-era chips before first paint.
    pruneLegacyAppwriteProfiles();
    return listLocalProfiles();
  });
  const [focusTargets, setFocusTargets] = useState<GamepadFocusTarget[]>([]);
  const [optionsProfile, setOptionsProfile] = useState<LocalProfile | null>(
    null,
  );
  const [systemOpen, setSystemOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  /** Ignore residual A from Switch profile / Guide so we stay on Who's Playing. */
  const confirmArmedRef = useRef(false);
  const updateBlocksPad = useUpdatePromptBlocksPad();
  const optionsOpen = Boolean(optionsProfile);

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

  // Harvest AFTER paint (same posture as ConsoleShell 0.2.58) — never
  // useLayoutEffect + never MutationObserver. Options/System overlays own
  // their loops; re-harvest when they close so tiles are pad-reachable again.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || optionsOpen || systemOpen) {
      if (optionsOpen || systemOpen) return;
      setFocusTargets([]);
      return;
    }

    let cancelled = false;
    let innerRaf = 0;
    const harvest = () => {
      if (cancelled || !rootRef.current) return;
      const nodes = Array.from(
        rootRef.current.querySelectorAll<HTMLElement>("[data-console-focus]"),
      ).filter(isConsoleFocusCandidate);
      const next = toConsoleFocusTargets(
        nodes,
        (el, i) => el.getAttribute("data-console-focus") || `picker-${i}`,
      );
      setFocusTargets((prev) =>
        sameConsoleFocusTargets(prev, next) ? prev : next,
      );
    };

    const outerRaf = window.requestAnimationFrame(() => {
      innerRaf = window.requestAnimationFrame(harvest);
    });
    // One trailing pass after boot claim-focus / CRT settle — covers tiles
    // that were zero-size on the first paint without an MO thrash loop.
    const trail = window.setTimeout(harvest, 160);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(outerRaf);
      if (innerRaf) window.cancelAnimationFrame(innerRaf);
      window.clearTimeout(trail);
    };
  }, [profiles, optionsOpen, systemOpen, initialFocusId]);

  const profilesRef = useRef(profiles);
  profilesRef.current = profiles;

  const openOptionsForFocus = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const focused =
      root.querySelector<HTMLElement>(
        "[data-console-focus].is-focused, [data-console-focus]:focus",
      ) ?? null;
    const focusId = focused?.getAttribute("data-console-focus") ?? "";
    if (!focusId.startsWith("picker-profile-")) return;
    const userId = focusId.slice("picker-profile-".length);
    const profile = profilesRef.current.find((p) => p.userId === userId);
    if (profile) setOptionsProfile(profile);
  }, []);

  const openSystemMenu = useCallback(() => {
    setOptionsProfile(null);
    setSystemOpen((was) => {
      if (was) {
        playUiSfx("guideClose");
        return false;
      }
      playUiSfx("guideOpen");
      return true;
    });
  }, []);

  const closeSystemMenu = useCallback(() => {
    setSystemOpen((was) => {
      if (was) playUiSfx("guideClose");
      return false;
    });
  }, []);

  // Ctrl+Shift+G / Start+Select reclaim while Who's Playing (no ConsoleShell).
  useEffect(() => {
    const unsub = window.retroConsole?.emulator?.onSession?.((payload) => {
      if (payload.type === "open-guide") {
        openSystemMenu();
      }
    });
    return () => {
      unsub?.();
    };
  }, [openSystemMenu]);

  const gamepad = useGamepadNavigation({
    targets: focusTargets,
    // Options / System overlays own pad; update toast also blocks.
    enabled: !updateBlocksPad && !optionsOpen && !systemOpen,
    mode: "spatial",
    focusResetKey: initialFocusId || "picker",
    initialFocusId,
    onConfirm: () => {
      // Suppress pad confirm until armed — mouse clicks still work immediately.
      if (!confirmArmedRef.current) return false;
    },
    onFaceWest: () => {
      // X / □ — same as Friends: Options for the focused profile tile.
      if (!confirmArmedRef.current) return;
      openOptionsForFocus();
    },
    // Guide button; Y / △ is Guide fallback when onFaceNorth is unset.
    onGuide: () => {
      if (!confirmArmedRef.current) return;
      openSystemMenu();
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

  function handleOptionsSelect(action: ProfileOptionsAction) {
    const profile = optionsProfile;
    setOptionsProfile(null);
    if (!profile || action !== "delete") return;
    const next = removeLocalProfile(profile.userId);
    setProfiles(next);
    onProfileRemoved?.(profile);
  }

  function handleSystemSelect(action: PickerSystemAction) {
    if (action === "quit") {
      void window.retroConsole?.shell?.quitApp();
      return;
    }
    closeSystemMenu();
  }

  return (
    <div className="profile-picker xbox-shell" ref={rootRef}>
      <ConsoleAtmosphere />
      <div className="profile-picker-inner">
        <header className="profile-picker-head">
          <div className="mb-3 flex justify-center">
            <BrandLogo
              variant="dark"
              layout="mark"
              size="md"
              basePath={BRAND_ASSET_BASE}
            />
          </div>
          <p className="profile-picker-kicker">{BRAND_KICKER}</p>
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
                onContextMenu={(e) => {
                  e.preventDefault();
                  setOptionsProfile(profile);
                }}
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
            <span className="profile-picker-name">Add New</span>
            <span className="profile-picker-tag">Sign in</span>
          </button>
        </div>
      </div>

      <footer className="console-hints profile-picker-hints">
        <div className="console-hint-row">
          <span className="inline-flex items-center gap-1.5">
            <kbd className="console-hint-key">{hints.confirm}</kbd>
            <span>Select</span>
          </span>
          {profiles.length > 0 ? (
            <span className="inline-flex items-center gap-1.5">
              <kbd className="console-hint-key">{hints.faceWest}</kbd>
              <span>Options</span>
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5">
            <kbd className="console-hint-key">{hints.guide}</kbd>
            <span>System</span>
          </span>
        </div>
      </footer>

      <ProfileOptionsMenu
        open={optionsOpen}
        profileName={optionsProfile?.displayName || "Profile"}
        onSelect={handleOptionsSelect}
        onClose={() => setOptionsProfile(null)}
      />
      <PickerSystemMenu
        open={systemOpen}
        onSelect={handleSystemSelect}
        onClose={closeSystemMenu}
      />
    </div>
  );
}
