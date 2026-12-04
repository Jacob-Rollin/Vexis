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

type Snapshot = {
  phase: Phase;
  version: string;
  percent: number;
  error: string;
  force: boolean;
  dogfoodMin: string;
};

const DEFAULT_SNAPSHOT: Snapshot = {
  phase: "hidden",
  version: "",
  percent: 0,
  error: "",
  force: false,
  dogfoodMin: "0.2.47",
};

/**
 * Survive React remounts (boot → Who's Playing used to remount this tree and
 * drop phase after `updater:available` already fired).
 */
let lastSnapshot: Snapshot = { ...DEFAULT_SNAPSHOT };

function writeSnapshot(partial: Partial<Snapshot>): Snapshot {
  lastSnapshot = { ...lastSnapshot, ...partial };
  return lastSnapshot;
}

/** @deprecated Prefer importing from `./lib/updatePromptPad`. */
export { UPDATE_PROMPT_EVENT };

/**
 * Centered modal for electron-updater at launch / quiet check.
 * While interactive (available / ready / error), owns pad exclusively via
 * update-prompt blocking — shell / Who's Playing / auth must disable spatial nav.
 * A confirms the focused action. Non-force: B / Esc = Later / Dismiss.
 * Force updates stay locked (B no-op) until Update / Restart & install.
 *
 * System → About remains the manual check / download path (prior polish).
 * Do not reintroduce a bottom-right toast.
 */
export default function UpdatePrompt() {
  const [phase, setPhase] = useState<Phase>(lastSnapshot.phase);
  const [version, setVersion] = useState<string>(lastSnapshot.version);
  const [percent, setPercent] = useState(lastSnapshot.percent);
  const [error, setError] = useState<string>(lastSnapshot.error);
  const [force, setForce] = useState(lastSnapshot.force);
  const [dogfoodMin, setDogfoodMin] = useState<string>(lastSnapshot.dogfoodMin);
  const [focusTargets, setFocusTargets] = useState<GamepadFocusTarget[]>([]);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const confirmArmedRef = useRef(false);
  const backArmedRef = useRef(false);

  useEffect(() => {
    const api = window.retroConsole?.updater;
    if (!api) return;

    const applyAvailable = (payload: {
      version: string;
      force?: boolean;
      dogfoodMinVersion?: string;
    }) => {
      const next = writeSnapshot({
        phase: "available",
        version: payload.version,
        force: Boolean(payload.force),
        dogfoodMin: payload.dogfoodMinVersion || lastSnapshot.dogfoodMin,
        error: "",
        percent: 0,
      });
      setVersion(next.version);
      setForce(next.force);
      setDogfoodMin(next.dogfoodMin);
      setPhase(next.phase);
    };

    const applyReady = (payload: {
      version: string;
      force?: boolean;
      dogfoodMinVersion?: string;
    }) => {
      const next = writeSnapshot({
        phase: "ready",
        version: payload.version,
        force: Boolean(payload.force),
        dogfoodMin: payload.dogfoodMinVersion || lastSnapshot.dogfoodMin,
        error: "",
        percent: 100,
      });
      setVersion(next.version);
      setForce(next.force);
      setDogfoodMin(next.dogfoodMin);
      setPhase(next.phase);
    };

    const offAvailable = api.onAvailable(applyAvailable);
    const offProgress = api.onProgress((payload) => {
      const next = writeSnapshot({
        phase: "downloading",
        percent: Math.round(payload.percent),
      });
      setPercent(next.percent);
      setPhase(next.phase);
    });
    const offDownloaded = api.onDownloaded(applyReady);
    const offError = api.onError((payload) => {
      setPhase((current) => {
        if (current === "hidden" || current === "available") return current;
        writeSnapshot({ phase: "error", error: payload.message });
        setError(payload.message);
        return "error";
      });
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
      // Only clear if this instance was the blocker — remounts re-adopt
      // lastSnapshot and re-dispatch on the next paint.
      dispatchUpdatePromptBlocking(false);
    };
  }, [interactive]);

  useEffect(() => {
    if (!interactive) {
      confirmArmedRef.current = false;
      backArmedRef.current = false;
      return;
    }
    confirmArmedRef.current = false;
    backArmedRef.current = false;
    const t = window.setTimeout(() => {
      confirmArmedRef.current = true;
      backArmedRef.current = true;
    }, 450);
    return () => window.clearTimeout(t);
  }, [interactive, phase]);

  // Prefer the stable App `<main class="console-shell">` so inert survives
  // boot → Who's Playing → ConsoleShell swaps (xbox-shell remounts).
  useEffect(() => {
    if (!interactive) return;
    const shell =
      document.querySelector("main.console-shell") ??
      document.querySelector(".console-shell") ??
      document.querySelector(".xbox-shell");
    if (!(shell instanceof HTMLElement)) return;
    const prev = shell.inert;
    shell.inert = true;
    return () => {
      shell.inert = prev;
    };
  }, [interactive]);

  // Post-paint harvest (shell posture) — layout alone can miss zero-size first
  // frames under console-fade-up; trailing pass covers CRT / claim-focus settle.
  useLayoutEffect(() => {
    if (!interactive) {
      setFocusTargets([]);
      return;
    }
    let cancelled = false;
    const harvest = () => {
      if (cancelled) return;
      const root = rootRef.current;
      if (!root) {
        setFocusTargets([]);
        return;
      }
      const nodes = Array.from(
        root.querySelectorAll<HTMLElement>("[data-console-focus]"),
      ).filter(isConsoleFocusCandidate);
      const next = toConsoleFocusTargets(
        nodes,
        (el, i) => el.getAttribute("data-console-focus") || `update-${i}`,
      );
      setFocusTargets((prev) =>
        prev.length === next.length &&
        prev.every((t, i) => t.id === next[i]?.id && t.element === next[i]?.element)
          ? prev
          : next,
      );
    };
    harvest();
    const raf = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(harvest);
    });
    const trail = window.setTimeout(harvest, 160);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
      window.clearTimeout(trail);
    };
  }, [interactive, phase, force]);

  const onLater = async () => {
    if (force) return;
    const ok = await window.retroConsole?.updater?.dismiss();
    if (ok === false) return;
    writeSnapshot({ ...DEFAULT_SNAPSHOT });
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
      if (!backArmedRef.current) return false;
      // Non-force: B = Later / Dismiss (same as explicit secondary). Force stays locked.
      if (force) return false;
      void onLater();
      return false;
    },
  });

  useEffect(() => {
    if (!interactive || force) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.preventDefault();
      if (!backArmedRef.current) return;
      void onLater();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [interactive, force, phase]);

  if (phase === "hidden") return null;

  const hints = padHintLabels(gamepad.padFamily);

  const onUpdate = async () => {
    try {
      writeSnapshot({ phase: "downloading", percent: 0 });
      setPhase("downloading");
      await window.retroConsole?.updater?.download();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      writeSnapshot({ phase: "error", error: message });
      setError(message);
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
                : `${hints.confirm} confirm · ${hints.back} Later`}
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
                : `${hints.confirm} confirm · ${hints.back} Later`}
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
