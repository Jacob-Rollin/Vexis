import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { AuthSession, GamepadFocusTarget } from "@retro-gaming/shared";
import {
  canonicalPoolAvatarSrc,
  ControllerTester,
  padHintLabels,
  updateProfile,
  useGamepadNavigation,
  VexisLogo,
} from "@retro-gaming/shared";
import AvatarPicker from "../components/AvatarPicker";
import {
  getSavedAvatarId,
  saveAvatarId,
  syncLocalPoolFromAvatarUrl,
  type AvatarOption,
} from "../lib/avatars";
import { VEXIS_BRAND_BASE } from "../lib/assets";
import { getAppwrite } from "../lib/appwrite";
import {
  isConsoleFocusCandidate,
  toConsoleFocusTargets,
} from "../lib/consoleFocus";

/** Same public controllers pack as Settings → Controllers. */
const CONTROLLER_BASE = "./controllers";
const CONTROLLER_PREVIEW = "./controllers/controller-standard.png";
/** Hold B this long (ms) to leave live pad test without trapping chrome. */
const PAD_TEST_EXIT_HOLD_MS = 650;

type DesktopSettings = {
  fullscreenOnLaunch: boolean;
  zoomFactor: number;
  emulatorPath: string;
  emulatorArgs: string;
  libraryFolders: string[];
  setupComplete: boolean;
};

type DetectedEmulator = {
  path: string;
  label: string;
  exists: boolean;
};

/** Slim day-one wizard: avatar → paths → optional pad test. */
type Step = "avatar" | "paths" | "pad";

type Props = {
  open: boolean;
  session: AuthSession;
  onSessionChange: (session: AuthSession) => void;
  onComplete: (settings: DesktopSettings) => void;
  onLibraryChange: () => void;
  onMedalUnlock?: (medalId: string) => void;
};

const STEPS: Step[] = ["avatar", "paths", "pad"];

export default function SetupWizard({
  open,
  session,
  onSessionChange,
  onMedalUnlock,
  onComplete,
  onLibraryChange,
}: Props) {
  const [step, setStep] = useState<Step>("avatar");
  const [settings, setSettings] = useState<DesktopSettings | null>(null);
  const [detected, setDetected] = useState<DetectedEmulator[]>([]);
  const [busy, setBusy] = useState(false);
  /** Only true while writing setupComplete — never tied to path/avatar busy. */
  const [finishing, setFinishing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [romCount, setRomCount] = useState(0);
  const [poolId, setPoolId] = useState<string | null>(getSavedAvatarId());
  /** Live ControllerTester mode — pad chrome nav is paused so Finish stays reachable. */
  const [padTesting, setPadTesting] = useState(false);
  const [focusTargets, setFocusTargets] = useState<GamepadFocusTarget[]>([]);
  const rootRef = useRef<HTMLDivElement | null>(null);

  function goToStep(next: Step) {
    setNotice(null);
    setPadTesting(false);
    // Drop path/avatar busy when leaving a step so Finish/Skip never stay stuck
    // disabled after a cancelled RetroArch auto-apply (cleanup used to skip clear).
    setBusy(false);
    setStep(next);
  }

  useEffect(() => {
    if (!open) return;
    setStep("avatar");
    setNotice(null);
    setError(null);
    setRomCount(0);
    setBusy(false);
    setFinishing(false);
    setPadTesting(false);
    // Keep pool selection aligned with the avatar already chosen on the website.
    setPoolId(
      syncLocalPoolFromAvatarUrl(session.profile?.avatar_url) ??
        getSavedAvatarId(),
    );
    void window.retroConsole?.settings?.get().then(setSettings);
    void window.retroConsole?.emulator?.detect().then(setDetected);
  }, [open, session.profile?.avatar_url]);

  // First detected RetroArch becomes the default when nothing is set yet.
  useEffect(() => {
    if (!open || step !== "paths" || busy) return;
    if (!settings || settings.emulatorPath?.trim()) return;
    const first = detected.find((d) => d.exists)?.path;
    if (!first) return;
    let cancelled = false;
    setBusy(true);
    setError(null);
    void (async () => {
      try {
        const next = await window.retroConsole?.settings?.set({
          emulatorPath: first,
          emulatorArgs: '"{rom}"',
        });
        if (cancelled || !next) return;
        setSettings(next);
        setNotice(`Using ${first}`);
        try {
          onMedalUnlock?.("sys_emulator_path");
        } catch {
          // optional
        }
      } finally {
        // Always clear — gating on !cancelled left busy stuck when Next/Skip
        // unmounted this effect mid-flight, which disabled pad Finish buttons.
        setBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, step, busy, settings, detected, onMedalUnlock]);

  // Exit live pad test: Guide, View+B, or hold B — never trap Finish / Skip.
  useEffect(() => {
    if (!open || step !== "pad" || !padTesting) return;
    let raf = 0;
    let bHeldSince: number | null = null;
    const tick = () => {
      const pads = navigator.getGamepads?.() ?? [];
      let guide = false;
      let b = false;
      let view = false;
      for (const pad of pads) {
        if (!pad) continue;
        guide = Boolean(pad.buttons[16]?.pressed);
        b = Boolean(pad.buttons[1]?.pressed);
        view = Boolean(pad.buttons[8]?.pressed);
        break;
      }
      if (guide || (view && b)) {
        setPadTesting(false);
        return;
      }
      if (b) {
        if (bHeldSince == null) bHeldSince = performance.now();
        else if (performance.now() - bHeldSince >= PAD_TEST_EXIT_HOLD_MS) {
          setPadTesting(false);
          return;
        }
      } else {
        bHeldSince = null;
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [open, step, padTesting]);

  useLayoutEffect(() => {
    if (!open) {
      setFocusTargets([]);
      return;
    }
    const root = rootRef.current;
    if (!root) return;
    // During live test, ignore tester chrome focus ids — only Done / Finish / Skip.
    const nodes = Array.from(
      root.querySelectorAll<HTMLElement>("[data-console-focus]"),
    ).filter((el) => {
      if (!isConsoleFocusCandidate(el)) return false;
      if (!padTesting) return true;
      const id = el.getAttribute("data-console-focus") || "";
      return (
        id === "setup-pad-done" ||
        id === "setup-pad-skip" ||
        id === "setup-pad-finish" ||
        id === "setup-pad-back"
      );
    });
    setFocusTargets(
      toConsoleFocusTargets(
        nodes,
        (el, i) => el.getAttribute("data-console-focus") || `setup-${i}`,
      ),
    );
  }, [open, step, settings, detected, busy, finishing, poolId, romCount, padTesting]);

  const gamepad = useGamepadNavigation({
    targets: focusTargets,
    // Pause spatial nav while live-testing so A/B/D-pad light the tester, not chrome.
    // Hold B / Guide / Done testing re-enables Finish & Skip.
    enabled: open && !(step === "pad" && padTesting),
    // Spatial snap across wizard steps (lists + avatar grid).
    mode: "spatial",
    focusResetKey: open ? `${step}-${padTesting ? "test" : "chrome"}` : null,
    initialFocusId:
      step === "pad" && !padTesting ? "setup-pad-test" : null,
    onConfirm: () => {
      /* button click */
    },
    onBack: () => {
      if (step === "paths") goToStep("avatar");
      else if (step === "pad") goToStep("paths");
    },
  });

  if (!open) return null;

  const stepIndex = STEPS.indexOf(step);
  const hints = padHintLabels(gamepad.padFamily);

  async function patch(partial: Partial<DesktopSettings>) {
    const next = await window.retroConsole?.settings?.set(partial);
    if (next) setSettings(next);
    return next;
  }

  async function useDetected(path: string) {
    setBusy(true);
    setError(null);
    try {
      const next = await patch({ emulatorPath: path, emulatorArgs: '"{rom}"' });
      if (next) {
        setNotice(`Using ${path}`);
        try {
          onMedalUnlock?.("sys_emulator_path");
        } catch {
          // Medals are optional — never block setup.
        }
      }
    } finally {
      setBusy(false);
    }
  }

  async function browseEmulator() {
    setBusy(true);
    setError(null);
    try {
      const result = await window.retroConsole?.dialog?.pickEmulator();
      if (result && !result.cancelled) {
        setSettings(result.settings);
        setNotice(`Emulator set: ${result.emulatorPath}`);
        try {
          onMedalUnlock?.("sys_emulator_path");
        } catch {
          // optional
        }
      }
    } finally {
      setBusy(false);
    }
  }

  async function openRetroArchDownload() {
    await window.retroConsole?.shell?.openRetroArchDownload();
    setNotice("Opened RetroArch download page in your browser.");
  }

  async function pickRomFolder() {
    setBusy(true);
    setError(null);
    try {
      const result = await window.retroConsole?.library?.pickFolder();
      if (result && !result.cancelled) {
        // Keep count on the paths step only — never a sticky wizard footer.
        setRomCount(result.added);
        setNotice(null);
        onLibraryChange();
        const next = await window.retroConsole?.settings?.get();
        if (next) setSettings(next);
      }
    } finally {
      setBusy(false);
    }
  }

  async function selectAvatar(avatar: AvatarOption) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      saveAvatarId(avatar.id);
      setPoolId(avatar.id);
      const clients = getAppwrite();
      if (clients && session.profile) {
        const next = await updateProfile(clients, session.profile.id, {
          avatar_url: canonicalPoolAvatarSrc(avatar.id),
        });
        onSessionChange({ user: session.user, profile: next });
      }
      try {
        onMedalUnlock?.("sys_set_avatar");
      } catch {
        // optional
      }
      // Selection is the confirm — advance without a separate Next press.
      goToStep("paths");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save avatar.");
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    if (finishing) return;
    setFinishing(true);
    setError(null);
    try {
      const next = await patch({ setupComplete: true });
      if (next) onComplete(next);
    } finally {
      setFinishing(false);
    }
  }

  const pathsReady = Boolean(
    settings?.emulatorPath?.trim() || settings?.libraryFolders?.length,
  );

  return (
    <div className="setup-overlay" role="presentation">
      <div
        ref={rootRef}
        className="setup-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="setup-title"
      >
        <header className="setup-header">
          <div className="flex items-start gap-3">
            <VexisLogo
              variant="dark"
              layout="mark"
              size="sm"
              basePath={VEXIS_BRAND_BASE}
            />
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-console-muted">
                First-run setup · {stepIndex + 1}/{STEPS.length}
              </p>
              <h1
                id="setup-title"
                className="font-display text-2xl font-semibold"
              >
                Get Vexis ready
              </h1>
            </div>
          </div>
          <div className="setup-progress" aria-hidden>
            {STEPS.map((s, i) => (
              <span
                key={s}
                className={`setup-dot ${i <= stepIndex ? "is-on" : ""}`}
              />
            ))}
          </div>
        </header>

        <div className="setup-body">
          {step === "avatar" && (
            <section className="setup-step">
              <h2>1 · Avatar</h2>
              <p className="mb-4 text-sm text-console-muted">
                Pick a mark from the neon pool (37). You can change it later
                under Account.
              </p>
              <AvatarPicker
                selectedId={poolId}
                onSelect={(a) => void selectAvatar(a)}
                disabled={busy}
              />
              <div className="setup-nav mt-6">
                <button
                  type="button"
                  className="console-ghost-btn console-focusable"
                  data-console-focus="setup-avatar-skip"
                  disabled={busy}
                  onClick={() => goToStep("paths")}
                >
                  Skip
                </button>
              </div>
            </section>
          )}

          {step === "paths" && (
            <section className="setup-step">
              <h2>2 · Emulator &amp; library</h2>
              <p className="mb-4 text-sm text-console-muted">
                Point Vexis at RetroArch (or another emulator) and a folder of
                ROMs you already own. Matching cores download automatically on
                Play — nothing copyrighted is uploaded or bundled.
              </p>

              {detected.length > 0 ? (
                <div className="setup-detect-list mb-3">
                  <p className="mb-2 font-mono text-xs uppercase tracking-[0.16em] text-console-brand-bright">
                    Detected
                  </p>
                  {detected.map((d) => (
                    <button
                      key={d.path}
                      type="button"
                      className="setup-detect-item console-focusable"
                      data-console-focus={`setup-detect-${d.path}`}
                      disabled={busy}
                      onClick={() => void useDetected(d.path)}
                    >
                      <span>{d.label}</span>
                      <span className="setup-detect-path">{d.path}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mb-3 text-sm text-console-dim">
                  No RetroArch found in common folders. Browse or download it
                  first.
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="console-cta console-focusable"
                  data-console-focus="setup-browse-emu"
                  disabled={busy}
                  onClick={() => void browseEmulator()}
                >
                  Browse emulator…
                </button>
                <button
                  type="button"
                  className="console-ghost-btn console-focusable"
                  data-console-focus="setup-download-ra"
                  disabled={busy}
                  onClick={() => void openRetroArchDownload()}
                >
                  Download RetroArch
                </button>
                <button
                  type="button"
                  className="console-cta console-focusable"
                  data-console-focus="setup-pick-roms"
                  disabled={busy}
                  onClick={() => void pickRomFolder()}
                >
                  Choose ROM folder…
                </button>
              </div>

              {settings?.emulatorPath ? (
                <p className="mt-4 break-all font-mono text-xs text-console-brand-bright">
                  Emulator: {settings.emulatorPath}
                </p>
              ) : null}
              {romCount > 0 && (
                <p className="mt-2 text-sm text-console-brand-bright">
                  {romCount} titles added this scan.
                </p>
              )}
              {settings?.libraryFolders?.length ? (
                <ul className="mt-2 space-y-1 font-mono text-xs text-console-dim">
                  {settings.libraryFolders.map((f) => (
                    <li key={f} className="break-all">
                      {f}
                    </li>
                  ))}
                </ul>
              ) : null}

              <div className="setup-nav mt-6">
                <button
                  type="button"
                  className="console-ghost-btn console-focusable"
                  data-console-focus="setup-paths-back"
                  onClick={() => goToStep("avatar")}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="console-ghost-btn console-focusable"
                  data-console-focus="setup-paths-skip"
                  onClick={() => goToStep("pad")}
                >
                  Skip for now
                </button>
                <button
                  type="button"
                  className="console-cta console-focusable"
                  data-console-focus="setup-paths-next"
                  disabled={!pathsReady}
                  onClick={() => goToStep("pad")}
                >
                  Next
                </button>
              </div>
            </section>
          )}

          {step === "pad" && (
            <section className="setup-step">
              <h2>3 · Controller test (optional)</h2>
              <p className="mb-4 text-sm text-console-muted">
                Focus the pad and press {hints.confirm} for a live input test.
                Hold {hints.back} or Guide to leave the tester. Skip anytime —
                you can finish without a controller.
              </p>

              {!padTesting ? (
                <button
                  type="button"
                  className="setup-pad-card console-focusable"
                  data-console-focus="setup-pad-test"
                  onClick={() => setPadTesting(true)}
                >
                  <img
                    src={CONTROLLER_PREVIEW}
                    alt=""
                    draggable={false}
                  />
                  <span className="setup-pad-card-copy">
                    <span className="setup-pad-card-title">Test controller</span>
                    <span className="setup-pad-card-hint">
                      {hints.confirm} select · optional
                      {gamepad.connected ? " · pad connected" : " · no pad yet"}
                    </span>
                  </span>
                </button>
              ) : (
                <div className="setup-pad-live" aria-live="polite">
                  <ControllerTester compact basePath={CONTROLLER_BASE} />
                  <p className="mt-2 font-mono text-[0.65rem] uppercase tracking-[0.14em] text-console-dim">
                    Hold {hints.back} or Guide to exit · or Done testing
                  </p>
                  <button
                    type="button"
                    className="console-ghost-btn console-focusable mt-3"
                    data-console-focus="setup-pad-done"
                    onClick={() => setPadTesting(false)}
                  >
                    Done testing
                  </button>
                </div>
              )}

              <div className="setup-nav mt-6">
                <button
                  type="button"
                  className="console-ghost-btn console-focusable"
                  data-console-focus="setup-pad-back"
                  disabled={finishing}
                  onClick={() => goToStep("paths")}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="console-ghost-btn console-focusable"
                  data-console-focus="setup-pad-skip"
                  // Never gate on path/avatar `busy` — optional pad test must
                  // not block finish (mouse + pad) when auto-detect was cancelled.
                  disabled={finishing}
                  onClick={() => void finish()}
                >
                  Skip &amp; finish
                </button>
                <button
                  type="button"
                  className="console-cta console-focusable"
                  data-console-focus="setup-pad-finish"
                  disabled={finishing}
                  onClick={() => void finish()}
                >
                  Finish setup
                </button>
              </div>
            </section>
          )}

          {notice && step !== "pad" ? (
            <p className="mt-4 text-sm text-console-brand-bright" role="status">
              {notice}
            </p>
          ) : null}
          {error && (
            <p className="mt-2 text-sm text-red-400" role="alert">
              {error}
            </p>
          )}

          {step !== "pad" && (
            <p className="mt-4 font-mono text-[0.65rem] uppercase tracking-[0.14em] text-console-dim">
              {hints.confirm} select · {hints.back} back · D-pad move
            </p>
          )}
          {step === "pad" && !padTesting ? (
            <p className="mt-4 font-mono text-[0.65rem] uppercase tracking-[0.14em] text-console-dim">
              {hints.confirm} test pad · {hints.back} back · or finish
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
