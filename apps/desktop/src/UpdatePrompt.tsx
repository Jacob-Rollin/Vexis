import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  padHintLabels,
  useGamepadNavigation,
  type GamepadFocusTarget,
} from "@retro-gaming/shared";

type Phase = "hidden" | "available" | "downloading" | "ready" | "error";

export const UPDATE_PROMPT_EVENT = "vexis:update-prompt";

/**
 * Non-blocking living-room toast for electron-updater.
 * Controller: D-pad moves between actions; A confirms; B dismisses / cancels.
 * Quit & install requires a second confirm so couch sessions don't drop mid-game.
 */
export default function UpdatePrompt() {
  const [phase, setPhase] = useState<Phase>("hidden");
  const [version, setVersion] = useState<string>("");
  const [percent, setPercent] = useState(0);
  const [error, setError] = useState<string>("");
  const [confirmInstall, setConfirmInstall] = useState(false);
  const [focusTargets, setFocusTargets] = useState<GamepadFocusTarget[]>([]);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const api = window.retroConsole?.updater;
    if (!api) return;

    const offAvailable = api.onAvailable((payload) => {
      setVersion(payload.version);
      setConfirmInstall(false);
      setPhase("available");
    });
    const offProgress = api.onProgress((payload) => {
      setPercent(Math.round(payload.percent));
      setPhase("downloading");
    });
    const offDownloaded = api.onDownloaded((payload) => {
      setVersion(payload.version);
      setConfirmInstall(false);
      setPhase("ready");
    });
    const offError = api.onError((payload) => {
      setError(payload.message);
      setPhase((current) =>
        current === "hidden" || current === "available" ? current : "error",
      );
    });

    return () => {
      offAvailable();
      offProgress();
      offDownloaded();
      offError();
    };
  }, []);

  const interactive =
    phase === "available" ||
    phase === "ready" ||
    phase === "error" ||
    confirmInstall;

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent(UPDATE_PROMPT_EVENT, {
        detail: { blocking: interactive },
      }),
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent(UPDATE_PROMPT_EVENT, { detail: { blocking: false } }),
      );
    };
  }, [interactive]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !interactive) {
      setFocusTargets([]);
      return;
    }
    const nodes = Array.from(
      root.querySelectorAll<HTMLElement>("[data-console-focus]"),
    ).filter((el) => {
      const style = window.getComputedStyle(el);
      return style.display !== "none" && style.visibility !== "hidden";
    });
    setFocusTargets(
      nodes.map((el, i) => ({
        id: el.getAttribute("data-console-focus") || `update-${i}`,
        element: el,
      })),
    );
  }, [interactive, phase, confirmInstall]);

  const onLater = async () => {
    setConfirmInstall(false);
    await window.retroConsole?.updater?.dismiss();
    setPhase("hidden");
  };

  const gamepad = useGamepadNavigation({
    targets: focusTargets,
    enabled: interactive,
    mode: "spatial",
    onConfirm: () => {
      /* button onClick */
    },
    onBack: () => {
      if (confirmInstall) {
        setConfirmInstall(false);
        return;
      }
      void onLater();
    },
  });

  if (phase === "hidden") return null;

  const hints = padHintLabels(gamepad.padFamily);

  const onUpdate = async () => {
    try {
      setPhase("downloading");
      await window.retroConsole?.updater?.download();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setPhase("error");
    }
  };

  const onInstall = async () => {
    if (!confirmInstall) {
      setConfirmInstall(true);
      return;
    }
    await window.retroConsole?.updater?.install();
  };

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label="App update"
      className="fixed bottom-6 right-6 z-[90] w-[min(22rem,calc(100vw-2rem))] rounded-[var(--console-radius-lg)] border border-console-brand/30 bg-console-elevated/95 p-4 shadow-panel backdrop-blur-sm"
    >
      {phase === "available" && (
        <>
          <p className="font-display text-sm font-semibold text-console-text">
            Update available
          </p>
          <p className="mt-1 text-sm text-console-muted">
            Vexis {version} is ready to download.
          </p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              className="console-cta console-focusable text-sm"
              data-console-focus="update-download"
              onClick={() => void onUpdate()}
            >
              Update
            </button>
            <button
              type="button"
              className="console-focusable rounded-[var(--console-radius-md)] border border-white/10 px-3 py-2 font-display text-sm text-console-muted"
              data-console-focus="update-later"
              onClick={() => void onLater()}
            >
              Later
            </button>
          </div>
          <p className="mt-3 font-mono text-[0.65rem] uppercase tracking-[0.14em] text-console-dim">
            {hints.confirm} update · {hints.back} later
          </p>
        </>
      )}

      {phase === "downloading" && (
        <>
          <p className="font-display text-sm font-semibold text-console-text">
            Downloading update…
          </p>
          <p className="mt-1 font-mono text-xs text-console-dim">{percent}%</p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-console-brand transition-[width] duration-200"
              style={{ width: `${percent}%` }}
            />
          </div>
        </>
      )}

      {phase === "ready" && !confirmInstall && (
        <>
          <p className="font-display text-sm font-semibold text-console-text">
            Update ready
          </p>
          <p className="mt-1 text-sm text-console-muted">
            Restart to install Vexis {version}.
          </p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              className="console-cta console-focusable text-sm"
              data-console-focus="update-install"
              onClick={() => void onInstall()}
            >
              Restart &amp; install
            </button>
            <button
              type="button"
              className="console-focusable rounded-[var(--console-radius-md)] border border-white/10 px-3 py-2 font-display text-sm text-console-muted"
              data-console-focus="update-later-ready"
              onClick={() => void onLater()}
            >
              Later
            </button>
          </div>
          <p className="mt-3 font-mono text-[0.65rem] uppercase tracking-[0.14em] text-console-dim">
            {hints.confirm} restart · {hints.back} later
          </p>
        </>
      )}

      {phase === "ready" && confirmInstall && (
        <>
          <p className="font-display text-sm font-semibold text-console-text">
            Quit and install?
          </p>
          <p className="mt-1 text-sm text-console-muted">
            Vexis will close, install {version}, then reopen. Unsaved emulator
            progress may be lost.
          </p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              className="console-cta console-focusable text-sm"
              data-console-focus="update-confirm-quit"
              onClick={() => void onInstall()}
            >
              Quit &amp; install
            </button>
            <button
              type="button"
              className="console-focusable rounded-[var(--console-radius-md)] border border-white/10 px-3 py-2 font-display text-sm text-console-muted"
              data-console-focus="update-cancel-quit"
              onClick={() => setConfirmInstall(false)}
            >
              Cancel
            </button>
          </div>
          <p className="mt-3 font-mono text-[0.65rem] uppercase tracking-[0.14em] text-console-dim">
            {hints.confirm} confirm · {hints.back} cancel
          </p>
        </>
      )}

      {phase === "error" && (
        <>
          <p className="font-display text-sm font-semibold text-console-text">
            Update failed
          </p>
          <p className="mt-1 text-sm text-console-muted">{error}</p>
          <button
            type="button"
            className="console-focusable mt-4 rounded-[var(--console-radius-md)] border border-white/10 px-3 py-2 font-display text-sm text-console-muted"
            data-console-focus="update-dismiss-error"
            onClick={() => void onLater()}
          >
            Dismiss
          </button>
        </>
      )}
    </div>
  );
}
