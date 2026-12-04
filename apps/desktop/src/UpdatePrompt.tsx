import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  padHintLabels,
  useGamepadNavigation,
  type GamepadFocusTarget,
} from "@retro-gaming/shared";
import {
  isConsoleFocusCandidate,
  toConsoleFocusTargets,
} from "./lib/consoleFocus";
import {
  dispatchUpdatePromptBlocking,
  UPDATE_PROMPT_EVENT,
} from "./lib/updatePromptPad";

type Phase = "hidden" | "available" | "downloading" | "ready" | "error";

/** @deprecated Prefer importing from `./lib/updatePromptPad`. */
export { UPDATE_PROMPT_EVENT };

/**
 * Centered modal for electron-updater.
 * While interactive (available / ready / error), owns pad exclusively via
 * `[REDACTED]:update-prompt` — shell / Who's Playing / auth must disable spatial nav.
 * Modal-locked: A confirms the focused action only; B / Esc / backdrop do not
 * dismiss — only explicit Update / Restart & install / Later / Dismiss.
 */
export default function UpdatePrompt() {
  const [phase, setPhase] = useState<Phase>("hidden");
  const [version, setVersion] = useState<string>("");
  const [percent, setPercent] = useState(0);
  const [error, setError] = useState<string>("");
  const [force, setForce] = useState(false);
  const [dogfoodMin, setDogfoodMin] = useState<string>("0.2.47");
  const [focusTargets, setFocusTargets] = useState<GamepadFocusTarget[]>([]);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const confirmArmedRef = useRef(false);

  useEffect(() => {
    const api = window.retroConsole?.updater;
    if (!api) return;

    const offAvailable = api.onAvailable((payload) => {
      setVersion(payload.version);
      setForce(Boolean(payload.force));
      if (payload.dogfoodMinVersion) setDogfoodMin(payload.dogfoodMinVersion);
      setPhase("available");
    });
    const offProgress = api.onProgress((payload) => {
      setPercent(Math.round(payload.percent));
      setPhase("downloading");
    });
    const offDownloaded = api.onDownloaded((payload) => {
      setVersion(payload.version);
      setForce(Boolean(payload.force));
      if (payload.dogfoodMinVersion) setDogfoodMin(payload.dogfoodMinVersion);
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
    phase === "available" || phase === "ready" || phase === "error";

  useEffect(() => {
    dispatchUpdatePromptBlocking(interactive);
    return () => {
      dispatchUpdatePromptBlocking(false);
    };
  }, [interactive]);

  useEffect(() => {
    if (!interactive) {
      confirmArmedRef.current = false;
      return;
    }
    confirmArmedRef.current = false;
    const t = window.setTimeout(() => {
      confirmArmedRef.current = true;
    }, 450);
    return () => window.clearTimeout(t);
  }, [interactive, phase]);

  useEffect(() => {
    if (!interactive) return;
    const shell =
      document.querySelector(".xbox-shell") ??
      document.querySelector(".console-shell");
    if (!(shell instanceof HTMLElement)) return;
    const prev = shell.inert;
    shell.inert = true;
    return () => {
      shell.inert = prev;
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
    ).filter(isConsoleFocusCandidate);
    setFocusTargets(
      toConsoleFocusTargets(
        nodes,
        (el, i) => el.getAttribute("data-console-focus") || `update-${i}`,
      ),
    );
  }, [interactive, phase, force]);

  const onLater = async () => {
    if (force) return;
    const ok = await window.retroConsole?.updater?.dismiss();
    if (ok === false) return;
    setPhase("hidden");
  };

  const primaryFocusId =
    phase === "available"
      ? "update-download"
      : phase === "ready"
        ? "update-install"
        : phase === "error"
          ? "update-dismiss-error"
          : null;

  const gamepad = useGamepadNavigation({
    targets: focusTargets,
    enabled: interactive && focusTargets.length > 0,
    mode: "spatial",
    focusResetKey: interactive ? `update-${phase}` : null,
    initialFocusId: primaryFocusId,
    onConfirm: () => {
      if (!confirmArmedRef.current) return false;
    },
    onBack: () => {
      // Modal-locked — B must not soft-dismiss; user picks Later / Dismiss.
      return false;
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
    await window.retroConsole?.updater?.install();
  };

  const panel = (
    <div
      className="update-prompt-overlay"
      role="presentation"
      data-update-prompt="true"
    >
      <div className="update-prompt-backdrop" aria-hidden="true" />
      <div
        ref={rootRef}
        role="dialog"
        aria-modal="true"
        aria-label="App update"
        className="update-prompt-panel"
      >
        {phase === "available" && (
          <>
            <p className="font-display text-sm font-semibold text-console-text">
              {force ? "Required update" : "Update available"}
            </p>
            <p className="mt-1 text-sm text-console-muted">
              Version {version} is ready to download.
              {force
                ? ` Dogfood needs ≥${dogfoodMin} (Appwrite read cuts) — install now.`
                : null}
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
              {!force ? (
                <button
                  type="button"
                  className="console-focusable rounded-[var(--console-radius-md)] border border-white/10 px-3 py-2 font-display text-sm text-console-muted"
                  data-console-focus="update-later"
                  onClick={() => void onLater()}
                >
                  Later
                </button>
              ) : null}
            </div>
            <p className="mt-3 font-mono text-[0.65rem] uppercase tracking-[0.14em] text-console-dim">
              {force
                ? `${hints.confirm} update · required`
                : `${hints.confirm} confirm · D-pad Later`}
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

        {phase === "ready" && (
          <>
            <p className="font-display text-sm font-semibold text-console-text">
              {force ? "Required update ready" : "Update ready"}
            </p>
            <p className="mt-1 text-sm text-console-muted">
              Restart to install version {version}.
              {force
                ? ` Below ${dogfoodMin} keeps burning Appwrite reads.`
                : null}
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
              {!force ? (
                <button
                  type="button"
                  className="console-focusable rounded-[var(--console-radius-md)] border border-white/10 px-3 py-2 font-display text-sm text-console-muted"
                  data-console-focus="update-later-ready"
                  onClick={() => void onLater()}
                >
                  Later
                </button>
              ) : null}
            </div>
            <p className="mt-3 font-mono text-[0.65rem] uppercase tracking-[0.14em] text-console-dim">
              {force
                ? `${hints.confirm} restart · required`
                : `${hints.confirm} confirm · D-pad Later`}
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
            <p className="mt-3 font-mono text-[0.65rem] uppercase tracking-[0.14em] text-console-dim">
              {hints.confirm} dismiss
            </p>
          </>
        )}
      </div>
    </div>
  );

  if (typeof document === "undefined") return panel;
  return createPortal(panel, document.body);
}
