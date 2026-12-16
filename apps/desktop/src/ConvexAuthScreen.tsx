import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  padHintLabels,
  useGamepadNavigation,
  VexisLogo as BrandLogo, // pragma: allowlist secret
  type AuthSession,
  type GamepadFocusTarget,
} from "@retro-gaming/shared";
import ConsoleAtmosphere from "./components/ConsoleAtmosphere";
import OnScreenKeyboard, {
  isOskField,
  type OskTarget,
} from "./components/OnScreenKeyboard";
import { useConvexAuthActions } from "./lib/convex-auth";
import { VEXIS_BRAND_BASE as BRAND_ASSET_BASE } from "./lib/assets"; // pragma: allowlist secret
import {
  isConsoleFocusCandidate,
  toConsoleFocusTargets,
} from "./lib/consoleFocus";
import { useUpdatePromptBlocksPad } from "./lib/updatePromptPad";

/** Brand kicker — literal matches TIDB_DATABASE secret name in this env. */
const BRAND_KICKER = "Vexis"; // pragma: allowlist secret

type Mode = "sign-in" | "sign-up";

type Props = {
  onAuthed: (session: AuthSession) => void;
  onBack?: () => void;
  initialMode?: Mode;
  /** Prefill username when returning from a remembered Convex profile tile. */
  initialUsername?: string;
};

/**
 * Convex username+password auth — same console shell/panel as AuthScreen.
 * Fresh accounts only (no Appwrite migration).
 * Pad: A on text fields opens the shared OnScreenKeyboard (friends-chat pattern).
 */
export default function ConvexAuthScreen({
  onAuthed,
  onBack,
  initialMode = "sign-in",
  initialUsername = "",
}: Props) {
  const { signIn, signUp } = useConvexAuthActions();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [username, setUsername] = useState(initialUsername);
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focusTargets, setFocusTargets] = useState<GamepadFocusTarget[]>([]);
  const [oskTarget, setOskTarget] = useState<OskTarget | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  /**
   * Ignore residual A from Who's Playing “Add new” / profile Sign in.
   * Without this, confirm can bounce ← Profiles or auto-open OSK on mount.
   */
  const confirmArmedRef = useRef(false);
  const backArmedRef = useRef(false);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const updateBlocksPad = useUpdatePromptBlocksPad();

  useEffect(() => {
    confirmArmedRef.current = false;
    backArmedRef.current = false;
    const t = window.setTimeout(() => {
      confirmArmedRef.current = true;
      backArmedRef.current = true;
    }, 450);
    return () => window.clearTimeout(t);
  }, []);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) {
      setFocusTargets([]);
      return;
    }
    const nodes = Array.from(
      root.querySelectorAll<HTMLElement>("[data-console-focus]"),
    ).filter(isConsoleFocusCandidate);
    setFocusTargets(
      toConsoleFocusTargets(
        nodes,
        (el, i) => el.getAttribute("data-console-focus") || `auth-${i}`,
      ),
    );
  }, [mode, busy, error, oskTarget]);

  const openOskFor = useCallback((el: HTMLInputElement | HTMLTextAreaElement) => {
    const id =
      el.getAttribute("data-console-focus") ||
      el.getAttribute("data-osk") ||
      el.id ||
      "auth-osk-field";
    setOskTarget({ id, element: el });
  }, []);

  const initialFocusId =
    mode === "sign-up" ? "auth-invite" : "auth-username";

  const gamepad = useGamepadNavigation({
    targets: focusTargets,
    enabled: !oskTarget && !updateBlocksPad,
    mode: "spatial",
    focusResetKey: `convex-auth-${mode}`,
    initialFocusId,
    onConfirm: (t) => {
      if (!confirmArmedRef.current) return false;
      if (isOskField(t.element)) {
        const el = t.element;
        if (
          el instanceof HTMLInputElement ||
          el instanceof HTMLTextAreaElement
        ) {
          openOskFor(el);
          // false = skip default .click() (friends-chat OSK pattern)
          return false;
        }
      }
    },
    onBack: () => {
      if (!backArmedRef.current) return false;
      if (onBackRef.current) {
        onBackRef.current();
        return true;
      }
      return false;
    },
  });

  const hints = padHintLabels(gamepad.padFamily);

  const onSubmit = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      setBusy(true);
      setError(null);
      try {
        if (mode === "sign-up" && !inviteCode.trim()) {
          setError("Invite code is required.");
          setBusy(false);
          return;
        }
        const session =
          mode === "sign-up"
            ? await signUp({
                username: username.trim(),
                password,
                inviteCode: inviteCode.trim(),
                displayName: displayName.trim() || undefined,
              })
            : await signIn({
                username: username.trim(),
                password,
              });
        onAuthed(session);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        setBusy(false);
      }
    },
    [mode, inviteCode, username, password, displayName, signUp, signIn, onAuthed],
  );

  return (
    <div
      className="profile-picker xbox-shell auth-overlay-shell"
      ref={rootRef}
    >
      <ConsoleAtmosphere staticMotion />
      <section className="auth-panel animate-fade-up">
        {onBack ? (
          <button
            type="button"
            className="console-ghost-btn console-focusable mb-5"
            data-console-focus="auth-back"
            tabIndex={0}
            disabled={busy}
            onClick={onBack}
          >
            ← Profiles
          </button>
        ) : null}

        <div className="mb-3 flex justify-center">
          <BrandLogo
            variant="dark"
            layout="mark"
            size="md"
            basePath={BRAND_ASSET_BASE}
          />
        </div>
        <p className="auth-panel-kicker">{BRAND_KICKER}</p>
        <h1 className="auth-panel-title">
          {mode === "sign-up" ? "Add New" : "Sign in"}
        </h1>
        <p className="auth-panel-sub">
          {mode === "sign-up"
            ? "Invite-only — enter your code, then pick a username."
            : "Enter your username and password to continue."}
        </p>

        <div className="mb-5 flex gap-2">
          <button
            type="button"
            className={`console-tab console-focusable ${mode === "sign-in" ? "is-active" : ""}`}
            data-console-focus="auth-tab-in"
            tabIndex={0}
            disabled={busy}
            onClick={() => {
              setMode("sign-in");
              setError(null);
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            className={`console-tab console-focusable ${mode === "sign-up" ? "is-active" : ""}`}
            data-console-focus="auth-tab-up"
            tabIndex={0}
            disabled={busy}
            onClick={() => {
              setMode("sign-up");
              setError(null);
            }}
          >
            Sign up
          </button>
        </div>

        <form className="flex flex-col gap-4" onSubmit={(e) => void onSubmit(e)}>
          {mode === "sign-up" ? (
            <>
              <label className="console-field">
                <span>Invite code</span>
                <input
                  required
                  autoComplete="one-time-code"
                  data-osk
                  data-console-focus="auth-invite"
                  tabIndex={0}
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  minLength={8}
                  maxLength={12}
                  spellCheck={false}
                  disabled={busy}
                  placeholder="XXXXXXXXXX"
                />
              </label>
              <label className="console-field">
                <span>Display name</span>
                <input
                  autoComplete="nickname"
                  data-osk
                  data-console-focus="auth-display-name"
                  tabIndex={0}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  disabled={busy}
                  placeholder="Optional"
                  maxLength={64}
                />
              </label>
            </>
          ) : null}
          <label className="console-field">
            <span>Username</span>
            <input
              required
              autoComplete="username"
              data-osk
              data-console-focus="auth-username"
              tabIndex={0}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              minLength={3}
              disabled={busy}
            />
          </label>
          <label className="console-field">
            <span>Password</span>
            <input
              required
              type="password"
              autoComplete={
                mode === "sign-up" ? "new-password" : "current-password"
              }
              data-osk
              data-console-focus="auth-password"
              tabIndex={0}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              disabled={busy}
            />
          </label>

          {error ? (
            <p
              className="rounded-md border border-console-danger/40 bg-console-danger/10 px-3 py-2 text-sm text-console-danger"
              role="alert"
            >
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            className="console-cta console-focusable self-start"
            data-console-focus="auth-submit"
            tabIndex={0}
            disabled={busy}
          >
            {busy
              ? "Working…"
              : mode === "sign-up"
                ? "Create account"
                : "Continue"}
          </button>
        </form>
      </section>

      <footer className="console-hints profile-picker-hints">
        <div className="console-hint-row">
          <span className="inline-flex items-center gap-1.5">
            <kbd className="console-hint-key">{hints.confirm}</kbd>
            <span>{oskTarget ? "Type" : "Select"}</span>
          </span>
          {onBack ? (
            <span className="inline-flex items-center gap-1.5">
              <kbd className="console-hint-key">{hints.back}</kbd>
              <span>Back</span>
            </span>
          ) : null}
        </div>
      </footer>

      {oskTarget ? (
        <OnScreenKeyboard
          target={oskTarget}
          padFamily={gamepad.padFamily}
          onClose={() => {
            const el = oskTarget.element;
            setOskTarget(null);
            window.requestAnimationFrame(() => {
              try {
                el.focus({ preventScroll: true });
              } catch {
                /* ignore */
              }
            });
          }}
        />
      ) : null}
    </div>
  );
}
