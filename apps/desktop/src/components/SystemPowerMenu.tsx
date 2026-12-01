import { useEffect, useRef, useState } from "react";
import { setUiSfxMuted } from "@retro-gaming/shared";

type Props = {
  open: boolean;
  gameTitle?: string | null;
  canCloseGame?: boolean;
  /** When hosting an allowlisted netplay session — open invite-to-session picker. */
  canInviteToSession?: boolean;
  /** Active RetroArch netplay — party turn-taking (play ↔ spectate). */
  canPassController?: boolean;
  uiMuted: boolean;
  onUiMutedChange: (muted: boolean) => void;
  onClose: () => void;
  onCloseGame: () => void;
  onInviteFriends?: () => void;
  onPassController?: () => void;
  /** Secondary: rescan watched library folders (primary is Library header). */
  onRefreshGames?: () => void;
  onSwitchProfile: () => void;
  onQuitApp: () => void;
};

type AboutStatus =
  | { kind: "idle"; detail: string }
  | { kind: "checking"; detail: string }
  | { kind: "current"; detail: string }
  | { kind: "available"; detail: string; version: string }
  | { kind: "downloading"; detail: string; version: string; percent: number }
  | { kind: "ready"; detail: string; version: string }
  | { kind: "error"; detail: string };

/**
 * BPM-style centered System / Power menu.
 * Close game (when playing), Invite friends / Pass controller (netplay),
 * UI mute, Switch profile, About, Quit app, Cancel.
 * About → Check for updates uses electron-updater.
 */
export default function SystemPowerMenu({
  open,
  gameTitle = null,
  canCloseGame = false,
  canInviteToSession = false,
  canPassController = false,
  uiMuted,
  onUiMutedChange,
  onClose,
  onCloseGame,
  onInviteFriends,
  onPassController,
  onRefreshGames,
  onSwitchProfile,
  onQuitApp,
}: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<"menu" | "about">("menu");
  const [appVersion, setAppVersion] = useState<string>("…");
  const [aboutStatus, setAboutStatus] = useState<AboutStatus>({
    kind: "idle",
    detail: "Check GitHub Releases for a newer build.",
  });
  const [confirmInstall, setConfirmInstall] = useState(false);

  // Reset to the System list whenever the overlay opens/closes — never resume About.
  useEffect(() => {
    if (!open) {
      setView("menu");
      setConfirmInstall(false);
      setAboutStatus({
        kind: "idle",
        detail: "Check GitHub Releases for a newer build.",
      });
      return;
    }
    setView("menu");
    setConfirmInstall(false);
    const id = window.requestAnimationFrame(() => {
      panelRef.current
        ?.querySelector<HTMLElement>("[data-console-focus]")
        ?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        if (confirmInstall) {
          setConfirmInstall(false);
          return;
        }
        if (view === "about") {
          setView("menu");
          return;
        }
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, view, confirmInstall]);

  useEffect(() => {
    if (!open || view !== "about") return;
    let cancelled = false;
    void (async () => {
      const version = await window.retroConsole?.shell?.getVersion?.();
      if (!cancelled && version) setAppVersion(version);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, view]);

  useEffect(() => {
    if (!open || view !== "about") return;
    const api = window.retroConsole?.updater;
    if (!api) {
      setAboutStatus({
        kind: "idle",
        detail: "Updater unavailable in this session.",
      });
      return;
    }

    const offAvailable = api.onAvailable((payload) => {
      setConfirmInstall(false);
      setAboutStatus({
        kind: "available",
        version: payload.version,
        detail: `Vexis ${payload.version} is ready to download.`,
      });
    });
    const offNotAvailable = api.onNotAvailable?.((payload) => {
      setAboutStatus({
        kind: "current",
        detail: payload?.version
          ? `You're on the latest release (${payload.version}).`
          : "You're on the latest release.",
      });
    });
    const offProgress = api.onProgress((payload) => {
      setAboutStatus((current) => {
        const version =
          current.kind === "available" ||
          current.kind === "downloading" ||
          current.kind === "ready"
            ? current.version
            : "";
        return {
          kind: "downloading",
          version,
          percent: Math.round(payload.percent),
          detail: `Downloading… ${Math.round(payload.percent)}%`,
        };
      });
    });
    const offDownloaded = api.onDownloaded((payload) => {
      setConfirmInstall(false);
      setAboutStatus({
        kind: "ready",
        version: payload.version,
        detail: `Vexis ${payload.version} downloaded — restart to install.`,
      });
    });
    const offError = api.onError((payload) => {
      setAboutStatus({
        kind: "error",
        detail: payload.message || "Update check failed.",
      });
    });

    return () => {
      offAvailable();
      offNotAvailable?.();
      offProgress();
      offDownloaded();
      offError();
    };
  }, [open, view]);

  async function checkForUpdates() {
    const api = window.retroConsole?.updater;
    if (!api?.check) {
      setAboutStatus({
        kind: "error",
        detail: "Update checks only run in packaged NSIS installs.",
      });
      return;
    }
    setConfirmInstall(false);
    setAboutStatus({ kind: "checking", detail: "Checking GitHub Releases…" });
    try {
      await api.check();
    } catch (err) {
      setAboutStatus({
        kind: "error",
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  async function downloadUpdate() {
    const api = window.retroConsole?.updater;
    if (!api?.download) {
      setAboutStatus({
        kind: "error",
        detail: "Download unavailable in this session.",
      });
      return;
    }
    const version =
      aboutStatus.kind === "available" ? aboutStatus.version : "";
    setAboutStatus({
      kind: "downloading",
      version,
      percent: 0,
      detail: "Downloading… 0%",
    });
    try {
      await api.download();
    } catch (err) {
      setAboutStatus({
        kind: "error",
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  async function installUpdate() {
    if (!confirmInstall) {
      setConfirmInstall(true);
      return;
    }
    await window.retroConsole?.updater?.install();
  }

  if (!open) return null;

  return (
    <div
      className="system-power-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={view === "about" ? "About Vexis" : "System"}
      data-system-power="true"
    >
      <button
        type="button"
        className="system-power-backdrop"
        aria-label="Cancel"
        onClick={onClose}
      />
      <div className="system-power-panel" ref={panelRef}>
        {view === "menu" ? (
          <>
            <h2 className="system-power-title">System</h2>
            <nav className="system-power-list" aria-label="System actions">
              {canCloseGame ? (
                <button
                  type="button"
                  className="system-power-item"
                  data-console-focus="system-close-game"
                  onClick={onCloseGame}
                >
                  <span className="system-power-item-label">Close game</span>
                  {gameTitle ? (
                    <span className="system-power-item-meta">{gameTitle}</span>
                  ) : null}
                </button>
              ) : null}

              {canInviteToSession && onInviteFriends ? (
                <button
                  type="button"
                  className="system-power-item console-focusable"
                  data-console-focus="system-invite-friends"
                  tabIndex={0}
                  onClick={onInviteFriends}
                >
                  <span className="system-power-item-label">Invite friends</span>
                  <span className="system-power-item-meta">
                    Party invite to this relay lobby (N64 uses a locked preset; still flakier than 8/16-bit)
                  </span>
                </button>
              ) : null}

              {canPassController && onPassController ? (
                <button
                  type="button"
                  className="system-power-item"
                  data-console-focus="system-pass-controller"
                  onClick={onPassController}
                >
                  <span className="system-power-item-label">
                    Pass controller
                  </span>
                  <span className="system-power-item-meta">
                    Toggle play ↔ spectate (friend Pass controller to take over)
                  </span>
                </button>
              ) : null}

              <button
                type="button"
                className="system-power-item"
                data-console-focus="system-mute"
                onClick={() => {
                  const next = !uiMuted;
                  setUiSfxMuted(next);
                  onUiMutedChange(next);
                }}
              >
                <span className="system-power-item-label">
                  {uiMuted ? "Unmute UI sounds" : "Mute UI sounds"}
                </span>
                <span className="system-power-item-meta">
                  {uiMuted ? "Sounds are muted" : "SFX + ambient pad"}
                </span>
              </button>

              {onRefreshGames ? (
                <button
                  type="button"
                  className="system-power-item console-focusable"
                  data-console-focus="system-refresh-games"
                  tabIndex={0}
                  onClick={onRefreshGames}
                >
                  <span className="system-power-item-label">Refresh games</span>
                  <span className="system-power-item-meta">
                    Rescan watched folders · no Explorer
                  </span>
                </button>
              ) : null}

              <div className="system-power-rule" aria-hidden />

              <button
                type="button"
                className="system-power-item"
                data-console-focus="system-switch-profile"
                onClick={onSwitchProfile}
              >
                <span className="system-power-item-label">Switch profile</span>
                <span className="system-power-item-meta">
                  Who&apos;s playing — keep this session warm
                </span>
              </button>

              <button
                type="button"
                className="system-power-item"
                data-console-focus="system-about"
                onClick={() => {
                  setConfirmInstall(false);
                  setAboutStatus({
                    kind: "idle",
                    detail: "Check GitHub Releases for a newer build.",
                  });
                  setView("about");
                }}
              >
                <span className="system-power-item-label">About</span>
                <span className="system-power-item-meta">
                  Version · Check for updates
                </span>
              </button>

              <button
                type="button"
                className="system-power-item is-danger"
                data-console-focus="system-quit"
                onClick={onQuitApp}
              >
                <span className="system-power-item-label">Quit app</span>
                <span className="system-power-item-meta">Close Vexis</span>
              </button>

              <div className="system-power-rule" aria-hidden />

              <button
                type="button"
                className="system-power-item"
                data-console-focus="system-cancel"
                onClick={onClose}
              >
                <span className="system-power-item-label">Cancel</span>
              </button>
            </nav>
          </>
        ) : (
          <>
            <h2 className="system-power-title">About Vexis</h2>
            <div className="system-power-about">
              <p className="system-power-about-version">
                Installed version{" "}
                <span className="system-power-about-ver">{appVersion}</span>
              </p>
              <p
                className={`system-power-about-status is-${aboutStatus.kind}`}
                role="status"
                aria-live="polite"
              >
                {confirmInstall
                  ? "Quit and install now? Unsaved emulator progress may be lost."
                  : aboutStatus.detail}
              </p>
            </div>
            <nav className="system-power-list" aria-label="About actions">
              {aboutStatus.kind === "available" ? (
                <button
                  type="button"
                  className="system-power-item"
                  data-console-focus="system-download-update"
                  onClick={() => void downloadUpdate()}
                >
                  <span className="system-power-item-label">
                    Download update
                  </span>
                  <span className="system-power-item-meta">
                    Vexis {aboutStatus.version}
                  </span>
                </button>
              ) : null}

              {aboutStatus.kind === "ready" ? (
                <button
                  type="button"
                  className="system-power-item"
                  data-console-focus="system-install-update"
                  onClick={() => void installUpdate()}
                >
                  <span className="system-power-item-label">
                    {confirmInstall ? "Quit & install" : "Restart & install"}
                  </span>
                  <span className="system-power-item-meta">
                    {confirmInstall
                      ? "Confirm — Vexis will close"
                      : `Install ${aboutStatus.version}`}
                  </span>
                </button>
              ) : null}

              {aboutStatus.kind !== "downloading" &&
              aboutStatus.kind !== "ready" ? (
                <button
                  type="button"
                  className="system-power-item"
                  data-console-focus="system-check-updates"
                  onClick={() => void checkForUpdates()}
                  disabled={aboutStatus.kind === "checking"}
                >
                  <span className="system-power-item-label">
                    Check for updates
                  </span>
                  <span className="system-power-item-meta">
                    electron-updater · GitHub latest
                  </span>
                </button>
              ) : null}

              <div className="system-power-rule" aria-hidden />
              <button
                type="button"
                className="system-power-item"
                data-console-focus="system-about-back"
                onClick={() => {
                  if (confirmInstall) {
                    setConfirmInstall(false);
                    return;
                  }
                  setView("menu");
                }}
              >
                <span className="system-power-item-label">
                  {confirmInstall ? "Cancel" : "Back"}
                </span>
              </button>
            </nav>
          </>
        )}
      </div>
    </div>
  );
}
