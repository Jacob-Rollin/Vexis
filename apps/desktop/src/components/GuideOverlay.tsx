import { useEffect, useMemo, useState } from "react";
import {
  MedalBadge,
  SYSTEM_MEDALS_SEED,
  medalById,
  setUiSfxMuted,
  setUiVolume,
  type AuthSession,
} from "@retro-gaming/shared";
import FriendsRail from "./FriendsRail";

export type GuideTab = "system" | "friends" | "medals";

type Props = {
  open: boolean;
  session: AuthSession;
  /** Title of the active / last game when a session is in play. */
  gameTitle?: string | null;
  /** True while RetroArch (or emulator) process is still alive. */
  emulatorRunning?: boolean;
  /** Presence / now-playing row is set (may outlive the process briefly). */
  hasNowPlaying?: boolean;
  /** Host Co-Op lobby active — Invite friends jumps to session invite. */
  canInviteToSession?: boolean;
  hotkeyHint?: string;
  /** 0–1 UI volume (SFX + ambient). */
  uiVolume?: number;
  /** Shared mute with boot / Audio settings. */
  uiMuted?: boolean;
  activeTab?: GuideTab;
  onTabChange?: (tab: GuideTab) => void;
  onUiVolumeChange?: (volume: number) => void;
  onUiMutedChange?: (muted: boolean) => void;
  onClose: () => void;
  onCloseGame: () => void;
  onInviteFriends: () => void;
  /** Return to Who's Playing without deleting the Appwrite session. */
  onSwitchProfile: () => void;
  onQuitApp: () => void;
  onOpenChat: (peerUserId: string, label: string) => void;
  onFriendsCount?: (count: number) => void;
  onMedalUnlock?: (medalId: string) => void;
};

const TABS: { id: GuideTab; label: string; icon: string }[] = [
  { id: "system", label: "System", icon: "⏻" },
  { id: "friends", label: "Friends", icon: "👥" },
  { id: "medals", label: "Medals", icon: "🏅" },
];

/**
 * Steam BPM–style Quick Access — slides in from the left.
 * Icon tabs: System | Friends | Medals (no duplicated Console menu above Friends).
 * Pad: Guide / PS (primary) · Start+Select fallback · Y. Keyboard: Ctrl+Shift+G.
 */
export default function GuideOverlay({
  open,
  session,
  gameTitle = null,
  emulatorRunning = false,
  hasNowPlaying = false,
  canInviteToSession = false,
  hotkeyHint = "Guide / Start+Select · Ctrl+Shift+G",
  uiVolume = 1,
  uiMuted = false,
  activeTab = "system",
  onTabChange,
  onUiVolumeChange,
  onUiMutedChange,
  onClose,
  onCloseGame,
  onInviteFriends,
  onSwitchProfile,
  onQuitApp,
  onOpenChat,
  onFriendsCount,
  onMedalUnlock,
}: Props) {
  const [localVolume, setLocalVolume] = useState(uiVolume);
  const [tab, setTab] = useState<GuideTab>(activeTab);

  useEffect(() => {
    if (open) {
      setLocalVolume(uiVolume);
      setTab(activeTab);
    }
  }, [open, uiVolume, activeTab]);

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
  }, [session.user.$id, session.profile?.vx_score]);

  const pinned = session.profile?.pinned_medals ?? [];

  if (!open) return null;

  const canCloseGame = emulatorRunning || hasNowPlaying;
  const pct = Math.round(Math.min(1, Math.max(0, localVolume)) * 100);

  function commitVolume(next: number) {
    const clamped = Math.min(1, Math.max(0, next));
    setLocalVolume(clamped);
    setUiVolume(clamped);
    onUiVolumeChange?.(clamped);
  }

  function selectTab(next: GuideTab) {
    setTab(next);
    onTabChange?.(next);
  }

  return (
    <div
      className="friends-overlay guide-overlay is-quick-access"
      role="dialog"
      aria-modal="true"
      aria-label="Quick Access"
    >
      <button
        type="button"
        className="friends-overlay-backdrop"
        aria-label="Close Quick Access"
        onClick={onClose}
      />
      <div className="friends-overlay-panel guide-overlay-panel quick-access-panel">
        <nav className="quick-access-tabs" aria-label="Quick Access sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`quick-access-tab ${tab === t.id ? "is-active" : ""}`}
              data-console-focus={`guide-tab-${t.id}`}
              aria-current={tab === t.id ? "page" : undefined}
              title={t.label}
              onClick={() => selectTab(t.id)}
            >
              <span className="quick-access-tab-icon" aria-hidden>
                {t.icon}
              </span>
              <span className="quick-access-tab-label">{t.label}</span>
            </button>
          ))}
        </nav>

        <div className="quick-access-body">
          <div className="friends-overlay-top">
            <div>
              <p className="friends-overlay-kicker">Quick Access</p>
              <h2>
                {tab === "system"
                  ? "System"
                  : tab === "friends"
                    ? "Friends"
                    : "Medals"}
              </h2>
              {gameTitle && tab === "system" ? (
                <p className="guide-overlay-game">{gameTitle}</p>
              ) : null}
            </div>
            <button
              type="button"
              className="settings-close"
              data-console-focus="guide-close"
              aria-label="Close"
              onClick={onClose}
            >
              ×
            </button>
          </div>

          {tab === "system" ? (
            <nav className="guide-overlay-actions" aria-label="System actions">
              {canCloseGame ? (
                <button
                  type="button"
                  className="guide-action"
                  data-console-focus="guide-close-game"
                  onClick={onCloseGame}
                >
                  <span className="guide-action-label">Close game</span>
                  <span className="guide-action-meta">
                    {emulatorRunning
                      ? "Quit emulator · clear presence · restore Vexis"
                      : "Clear presence · return to Vexis"}
                  </span>
                </button>
              ) : null}

              <button
                type="button"
                className="guide-action console-focusable"
                data-console-focus="guide-invite"
                tabIndex={0}
                onClick={() => {
                  onInviteFriends();
                  selectTab("friends");
                }}
              >
                <span className="guide-action-label">Invite friends</span>
                <span className="guide-action-meta">
                  {canInviteToSession
                    ? "Open Friends · Invite to Co-Op on this lobby"
                    : hasNowPlaying
                      ? "Host Co-Op first to unlock party invites"
                      : "Open Friends & Chat"}
                </span>
              </button>

              <div
                className="guide-volume"
                data-console-focus="guide-volume"
                tabIndex={0}
              >
                <div className="guide-volume-head">
                  <span className="guide-action-label">UI volume</span>
                  <span className="guide-action-meta">{pct}%</span>
                </div>
                <input
                  type="range"
                  className="guide-volume-slider"
                  min={0}
                  max={100}
                  step={1}
                  value={pct}
                  aria-label="UI volume"
                  data-console-focus="guide-volume-slider"
                  onChange={(e) => {
                    commitVolume(Number(e.target.value) / 100);
                  }}
                />
                <label className="guide-volume-mute">
                  <input
                    type="checkbox"
                    checked={uiMuted}
                    data-console-focus="guide-mute"
                    onChange={(e) => {
                      const next = e.target.checked;
                      setUiSfxMuted(next);
                      onUiMutedChange?.(next);
                    }}
                  />
                  <span>Mute UI sounds</span>
                </label>
              </div>

              <button
                type="button"
                className="guide-action"
                data-console-focus="guide-switch-profile"
                onClick={onSwitchProfile}
              >
                <span className="guide-action-label">Switch profile</span>
                <span className="guide-action-meta">
                  Who&apos;s playing — keep this session warm
                </span>
              </button>

              <button
                type="button"
                className="guide-action guide-action-danger"
                data-console-focus="guide-quit"
                onClick={onQuitApp}
              >
                <span className="guide-action-label">Quit app</span>
                <span className="guide-action-meta">Close Vexis</span>
              </button>
            </nav>
          ) : null}

          {tab === "friends" ? (
            <FriendsRail
              session={session}
              onOpenChat={onOpenChat}
              onFriendsCount={onFriendsCount}
              onMedalUnlock={onMedalUnlock}
              overlay
            />
          ) : null}

          {tab === "medals" ? (
            <div className="guide-medals">
              {pinned.length > 0 ? (
                <div className="guide-medals-pinned">
                  <p className="guide-medals-label">Pinned</p>
                  <ul className="guide-medals-row">
                    {pinned.map((id) => {
                      const entry = medalById(id);
                      if (!entry) return null;
                      return (
                        <li key={id} className="guide-medals-item">
                          <MedalBadge
                            medalId={entry.id}
                            iconName={entry.icon_name}
                            tier={entry.tier}
                            size={20}
                          />
                          <span>{entry.title}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
              <ul className="guide-medals-list">
                {SYSTEM_MEDALS_SEED.slice(0, 12).map((medal) => {
                  const owned = unlockedIds.has(medal.id);
                  return (
                    <li key={medal.id}>
                      <button
                        type="button"
                        className={`guide-action guide-medal-row ${owned ? "is-owned" : ""}`}
                        data-console-focus={`guide-medal-${medal.id}`}
                        disabled
                        tabIndex={-1}
                      >
                        <MedalBadge
                          medalId={medal.id}
                          iconName={medal.icon_name}
                          tier={medal.tier}
                          size={18}
                          secretLocked={medal.is_secret && !owned}
                        />
                        <span className="guide-medal-text">
                          <span className="guide-action-label">
                            {medal.is_secret && !owned ? "Secret Medal" : medal.title}
                          </span>
                          <span className="guide-action-meta">
                            {owned ? `+${medal.vx_value} VX` : "Locked"}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          <p className="guide-overlay-hint">
            {hotkeyHint ||
              "Close game · Guide / Start+Select · Ctrl+Shift+G · B Back"}
          </p>
        </div>
      </div>
    </div>
  );
}
