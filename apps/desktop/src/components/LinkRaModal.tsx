import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Ref,
} from "react";
import { createPortal } from "react-dom";
import {
  playUiSfx,
  useGamepadNavigation,
  type GamepadFocusTarget,
} from "@retro-gaming/shared";
import {
  isConsoleFocusCandidate,
  toConsoleFocusTargets,
} from "../lib/consoleFocus";
import { useUpdatePromptBlocksPad } from "../lib/updatePromptPad";
import { isOskField } from "./OnScreenKeyboard";

/** Same event ConsoleShell listens for (brand-prefixed). */
const OPEN_OSK_EVENT = "vexis:open-osk"; // pragma: allowlist secret

type Props = {
  open: boolean;
  busy?: boolean;
  /** Cloud RA username when already linked. */
  raUsername: string | null;
  /** Local RetroArch token ready for hardcore. */
  readyForInGame: boolean;
  statusLabel?: string | null;
  draftUsername: string;
  password: string;
  inlineError?: string | null;
  inlineNotice?: string | null;
  passwordRef?: Ref<HTMLInputElement>;
  onDraftUsernameChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  /** Cloud + local link from the unlinked form (Enable in-game). */
  onLink: () => void;
  /** Cloud already linked — store local RetroArch token only. */
  onEnableInGame: () => void;
  onUnlink: () => void;
  onClose: () => void;
};

/**
 * Focused RetroAchievements link popup — three states (same chrome):
 * - Not linked: Username + Password + Enable in-game + Cancel
 * - Cloud username, no local token: Password + Enable in-game + Cancel
 *   ("Linked" is reserved for hardcore-ready — never claim Linked early)
 * - Linked / hardcore ready: Unlink + Cancel
 */
export default function LinkRaModal({
  open,
  busy = false,
  raUsername,
  readyForInGame,
  statusLabel,
  draftUsername,
  password,
  inlineError,
  inlineNotice,
  passwordRef,
  onDraftUsernameChange,
  onPasswordChange,
  onLink,
  onEnableInGame,
  onUnlink,
  onClose,
}: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [targets, setTargets] = useState<GamepadFocusTarget[]>([]);
  const [oskOpen, setOskOpen] = useState(false);
  const updateBlocksPad = useUpdatePromptBlocksPad();
  const confirmArmedRef = useRef(false);
  const backArmedRef = useRef(false);
  const ignoreOverlayCloseUntilRef = useRef(0);
  const linked = Boolean(raUsername?.trim());

  useLayoutEffect(() => {
    if (!open) {
      setTargets([]);
      return;
    }
    const root = panelRef.current;
    if (!root) {
      setTargets([]);
      return;
    }
    const nodes = Array.from(
      root.querySelectorAll<HTMLElement>("[data-console-focus]"),
    ).filter(isConsoleFocusCandidate);
    setTargets(
      toConsoleFocusTargets(
        nodes,
        (el, i) => el.getAttribute("data-console-focus") || `link-ra-${i}`,
      ),
    );
  }, [open, linked, readyForInGame, busy, draftUsername, password]);

  useEffect(() => {
    if (!open) return;
    const check = () =>
      setOskOpen(Boolean(document.querySelector(".osk-overlay")));
    check();
    const mo = new MutationObserver(check);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [open]);

  useEffect(() => {
    if (!open) {
      confirmArmedRef.current = false;
      backArmedRef.current = false;
      return;
    }
    confirmArmedRef.current = false;
    backArmedRef.current = false;
    ignoreOverlayCloseUntilRef.current = Date.now() + 400;
    const t = window.setTimeout(() => {
      confirmArmedRef.current = true;
      backArmedRef.current = true;
    }, 450);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const shell =
      document.querySelector(".xbox-shell") ??
      document.querySelector(".console-shell");
    if (!(shell instanceof HTMLElement)) return;
    const prev = shell.inert;
    shell.inert = true;
    return () => {
      shell.inert = prev;
    };
  }, [open]);

  const needsLocalToken = linked && !readyForInGame;
  const initialFocusId = !linked
    ? "link-ra-username"
    : needsLocalToken
      ? "link-ra-password"
      : "link-ra-unlink";

  useGamepadNavigation({
    targets,
    enabled: open && targets.length > 0 && !updateBlocksPad && !oskOpen,
    mode: "spatial",
    wrap: true,
    focusResetKey: open ? `link-ra-${linked}-${readyForInGame}` : null,
    initialFocusId,
    onConfirm: (t) => {
      if (!confirmArmedRef.current) return false;
      if (isOskField(t.element)) {
        const el = t.element;
        if (
          el instanceof HTMLInputElement ||
          el instanceof HTMLTextAreaElement
        ) {
          window.dispatchEvent(
            new CustomEvent(OPEN_OSK_EVENT, { detail: el }),
          );
          return false;
        }
      }
    },
    onBack: () => {
      if (!backArmedRef.current) return false;
      playUiSfx("modalClose");
      onClose();
      return false;
    },
  });

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        if (!backArmedRef.current) return;
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="link-ra-overlay"
      role="presentation"
      data-link-ra="true"
      onClick={() => {
        if (Date.now() < ignoreOverlayCloseUntilRef.current) return;
        playUiSfx("modalClose");
        onClose();
      }}
    >
      <div
        className="link-ra-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="link-ra-title"
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="link-ra-top">
          <div>
            <h2 id="link-ra-title">
              {linked
                ? readyForInGame
                  ? "RetroAchievements"
                  : "Enable in-game hardcore"
                : "Link RetroAchievements"}
            </h2>
            <p className="link-ra-sub">
              {linked
                ? readyForInGame
                  ? `Linked as ${raUsername} — Play tracks unlocks on this PC.`
                  : `Finish setup for @${raUsername}. Enter your RA password once so Play tracks unlocks.`
                : "Same cloud username as the website. Password stays on this PC for RetroArch."}
            </p>
          </div>
          <button
            type="button"
            className="settings-close"
            data-console-focus="link-ra-close"
            aria-label="Close"
            onClick={() => {
              playUiSfx("modalClose");
              onClose();
            }}
          >
            ×
          </button>
        </header>

        <div className="link-ra-body">
          {(!linked || needsLocalToken) && statusLabel ? (
            <p className="link-ra-status" role="status">
              {statusLabel}
            </p>
          ) : null}

          {!linked ? (
            <>
              <label className="console-field">
                <span className="mb-1 block text-xs text-console-muted">
                  RA username
                </span>
                <input
                  value={draftUsername}
                  onChange={(e) => onDraftUsernameChange(e.target.value)}
                  maxLength={64}
                  disabled={busy}
                  placeholder="Your RA username"
                  autoComplete="off"
                  spellCheck={false}
                  data-console-focus="link-ra-username"
                  data-osk="link-ra-username"
                />
              </label>
              <label className="console-field mt-3">
                <span className="mb-1 block text-xs text-console-muted">
                  RA password
                </span>
                <input
                  ref={passwordRef}
                  type="password"
                  value={password}
                  onChange={(e) => onPasswordChange(e.target.value)}
                  onInput={(e) =>
                    onPasswordChange((e.target as HTMLInputElement).value)
                  }
                  disabled={busy}
                  placeholder="RA password"
                  autoComplete="off"
                  data-console-focus="link-ra-password"
                  data-osk="link-ra-password"
                />
              </label>
            </>
          ) : needsLocalToken ? (
            <label className="console-field">
              <span className="mb-1 block text-xs text-console-muted">
                RA password (once — enables in-game hardcore)
              </span>
              <input
                ref={passwordRef}
                type="password"
                value={password}
                onChange={(e) => onPasswordChange(e.target.value)}
                onInput={(e) =>
                  onPasswordChange((e.target as HTMLInputElement).value)
                }
                disabled={busy}
                placeholder="RA password"
                autoComplete="off"
                data-console-focus="link-ra-password"
                data-osk="link-ra-password"
              />
            </label>
          ) : (
            <p className="link-ra-linked-line">
              Linked
              <span className="account-ra-pill is-ready">Ready</span>
              {raUsername ? (
                <span className="account-ra-linked-user">
                  {" "}
                  · @{raUsername}
                </span>
              ) : null}
            </p>
          )}

          {inlineNotice ? (
            <p className="mt-2 text-xs text-console-brand-bright" role="status">
              {inlineNotice}
            </p>
          ) : null}
          {inlineError ? (
            <p className="mt-2 text-xs text-console-danger" role="alert">
              {inlineError}
            </p>
          ) : null}
        </div>

        <div className="link-ra-actions">
          {!linked ? (
            <button
              type="button"
              className="console-cta"
              data-console-focus="link-ra-enable"
              disabled={busy || !draftUsername.trim() || !password.trim()}
              onClick={onLink}
            >
              {busy ? "Enabling…" : "Enable in-game"}
            </button>
          ) : needsLocalToken ? (
            <button
              type="button"
              className="console-cta"
              data-console-focus="link-ra-enable"
              disabled={busy || !password.trim()}
              onClick={onEnableInGame}
            >
              {busy ? "Enabling…" : "Enable in-game"}
            </button>
          ) : (
            <button
              type="button"
              className="console-ghost-btn"
              data-console-focus="link-ra-unlink"
              disabled={busy}
              onClick={onUnlink}
            >
              Unlink
            </button>
          )}
          <button
            type="button"
            className="console-ghost-btn"
            data-console-focus="link-ra-cancel"
            disabled={busy}
            onClick={() => {
              playUiSfx("modalClose");
              onClose();
            }}
          >
            {readyForInGame && linked ? "Done" : "Cancel"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
