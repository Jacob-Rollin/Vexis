import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
 * Living-room toast for electron-updater.
 * While interactive (available / ready / error), owns pad exclusively via
 * `vexis:update-prompt` — shell / Who's Playing / auth must disable spatial nav.
 * Controller: D-pad between actions; A confirms; B dismisses / cancels.
 * "Restart & install" calls quitAndInstall immediately (silent NSIS + relaunch).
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

  const gamepad = useGamepadNavigation({
    targets: focusTargets,
    enabled: interactive,
    mode: "spatial",
    onConfirm: () => {
      /* button onClick */
    },
    onBack: () => {
      if (force) return;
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
            {force ? "Required update" : "Update available"}
          </p>
          <p className="mt-1 text-sm text-console-muted">
            Vexis {version} is ready to download.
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
              : `${hints.confirm} update · ${hints.back} later`}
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
            Restart to install Vexis {version}.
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
              : `${hints.confirm} restart · ${hints.back} later`}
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
