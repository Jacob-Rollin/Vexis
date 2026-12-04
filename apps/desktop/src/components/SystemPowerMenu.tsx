import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
  /**
   * Shell pad preferred focus (bumps focusResetKey). Used so About actions
   * snap off Back onto Download / Restart & install when status changes.
   */
  onPreferredFocus?: (focusId: string) => void;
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
 * Close game (when playing), Pass controller (netplay), UI mute,
 * Switch profile, About, Quit app, Cancel.
 * Party invites live under Friends & Chat / Guide overlay — not here.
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
  onPreferredFocus,
}: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<"menu" | "about">("menu");
  const [appVersion, setAppVersion] = useState<string>("…");
  const [installChannel, setInstallChannel] = useState<string>("");
  const [aboutStatus, setAboutStatus] = useState<AboutStatus>({
    kind: "idle",
    detail: "Check GitHub Releases for a newer build.",
  });
  const prevAboutKindRef = useRef<AboutStatus["kind"]>(aboutStatus.kind);
  // Reset to the System list whenever the overlay opens/closes — never resume About.
  useEffect(() => {
    if (!open) {
      setView("menu");
      setAboutStatus({
        kind: "idle",
        detail: "Check GitHub Releases for a newer build.",
      });
      prevAboutKindRef.current = "idle";
      return;
    }
    setView("menu");
    const id = window.requestAnimationFrame(() => {
      panelRef.current
        ?.querySelector<HTMLElement>("[data-console-focus]")
        ?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  // Entering About: land on Check for updates (not Back).
  useLayoutEffect(() => {
    if (!open || view !== "about") return;
    if (
      aboutStatus.kind === "downloading" ||
      aboutStatus.kind === "ready" ||
      aboutStatus.kind === "available"
    ) {
      return;
    }
    onPreferredFocus?.("system-check-updates");
  }, [open, view]); // eslint-disable-line react-hooks/exhaustive-deps -- enter-About only

  // After download finishes (or update becomes available): snap off Back.
  useLayoutEffect(() => {
    if (!open || view !== "about") {
      prevAboutKindRef.current = aboutStatus.kind;
      return;
    }
    const prev = prevAboutKindRef.current;
    prevAboutKindRef.current = aboutStatus.kind;
    if (aboutStatus.kind === "ready" && prev !== "ready") {
      onPreferredFocus?.("system-install-update");
      return;
    }
    if (aboutStatus.kind === "available" && prev !== "available") {
      onPreferredFocus?.("system-download-update");
    }
  }, [open, view, aboutStatus.kind, onPreferredFocus]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        if (view === "about") {
          setView("menu");
          return;
        }
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, view]);

  useEffect(() => {
    if (!open || view !== "about") return;
    let cancelled = false;
    void (async () => {
      const version = await window.retroConsole?.shell?.getVersion?.();
      if (!cancelled && version) setAppVersion(version);
      const info = await window.retroConsole?.updater?.getInfo?.();
      if (cancelled || !info) return;
      if (info.version) setAppVersion(info.version);
      if (info.portable) {
        setInstallChannel("Portable (no auto-update — use NSIS)");
        setAboutStatus({
          kind: "idle",
          detail:
            "Portable sideload detected. Install Vexis-*-win-x64.exe and quit this portable copy so only one build hits Appwrite.",
        });
      } else if (info.packaged) {
        setInstallChannel(`NSIS · channel ${info.channel}`);
      } else {
        setInstallChannel("Dev (unpackaged)");
      }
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

              {/* Invite friends lives under Friends & Chat / Guide overlay only. */}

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
              {installChannel ? (
                <p className="system-power-about-version">{installChannel}</p>
              ) : null}
              <p
                className={`system-power-about-status is-${aboutStatus.kind}`}
                role="status"
                aria-live="polite"
              >
                {aboutStatus.detail}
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
                    Restart &amp; install
                  </span>
                  <span className="system-power-item-meta">
                    Install {aboutStatus.version}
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
                onClick={() => setView("menu")}
              >
                <span className="system-power-item-label">Back</span>
              </button>
            </nav>
          </>
        )}
      </div>
    </div>
  );
}
