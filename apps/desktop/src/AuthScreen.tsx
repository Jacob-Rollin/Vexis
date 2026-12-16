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
  signIn,
  signUp,
  useGamepadNavigation,
  VexisLogo,
  type AuthSession,
  type GamepadFocusTarget,
} from "@retro-gaming/shared";
import ConsoleAtmosphere from "./components/ConsoleAtmosphere";
import OnScreenKeyboard, {
  isOskField,
  type OskTarget,
} from "./components/OnScreenKeyboard";
import { getAppwrite } from "./lib/appwrite";
import { VEXIS_BRAND_BASE } from "./lib/assets";
import {
  isConsoleFocusCandidate,
  toConsoleFocusTargets,
} from "./lib/consoleFocus";
import { useUpdatePromptBlocksPad } from "./lib/updatePromptPad";

type Mode = "sign-in" | "sign-up";

type Props = {
  onAuthed: (session: AuthSession) => void;
  onBack?: () => void;
  initialMode?: Mode;
  initialEmail?: string;
};

function formatError(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) {
    return String((err as { message: string }).message);
  }
  return "Something went wrong. Try again.";
}

export default function AuthScreen({
  onAuthed,
  onBack,
  initialMode = "sign-in",
  initialEmail = "",
}: Props) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focusTargets, setFocusTargets] = useState<GamepadFocusTarget[]>([]);
  const [oskTarget, setOskTarget] = useState<OskTarget | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  /**
   * Ignore residual A from Who's Playing “Add new” / profile Sign in.
   * Without this, confirm lands on ← Profiles and immediately bounces back.
   */
  const confirmArmedRef = useRef(false);
  const backArmedRef = useRef(false);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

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
    mode === "sign-up" ? "auth-username" : "auth-email";

  const updateBlocksPad = useUpdatePromptBlocksPad();

  const gamepad = useGamepadNavigation({
    targets: focusTargets,
    enabled: !oskTarget && !updateBlocksPad,
    mode: "spatial",
    focusResetKey: mode,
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
          return true;
        }
      }
    },
    onBack: () => {
      if (!backArmedRef.current) return false;
      if (!onBackRef.current) return false;
      onBackRef.current();
    },
  });

  const hints = padHintLabels(gamepad.padFamily);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const clients = getAppwrite();
    if (!clients) {
      setError("Appwrite is not configured. Check VITE_APPWRITE_* env.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const session =
        mode === "sign-up"
          ? await signUp(clients, {
              email,
              password,
              username,
              displayName: displayName || undefined,
            })
          : await signIn(clients, { email, password });
      onAuthed(session);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="profile-picker xbox-shell auth-overlay-shell"
      ref={rootRef}
    >
      <ConsoleAtmosphere staticMotion />
      <section className="auth-panel animate-fade-up">
        {onBack && (
          <button
            type="button"
            className="console-ghost-btn console-focusable mb-5"
            data-console-focus="auth-back"
            tabIndex={0}
            onClick={onBack}
          >
            ← Profiles
          </button>
        )}

        <div className="mb-3 flex justify-center">
          <VexisLogo
            variant="dark"
            layout="mark"
            size="md"
            basePath={VEXIS_BRAND_BASE}
          />
        </div>
        <p className="auth-panel-kicker">Vexis</p>
        <h1 className="auth-panel-title">
          {mode === "sign-up" ? "Add new" : "Sign in"}
        </h1>
        <p className="auth-panel-sub">
          {mode === "sign-up"
            ? "Create a profile for this console."
            : "Enter your account to continue."}
        </p>

        <div className="mb-5 flex gap-2">
          <button
            type="button"
            className={`console-tab console-focusable ${mode === "sign-in" ? "is-active" : ""}`}
            data-console-focus="auth-tab-in"
            tabIndex={0}
            onClick={() => setMode("sign-in")}
          >
            Sign in
          </button>
          <button
            type="button"
            className={`console-tab console-focusable ${mode === "sign-up" ? "is-active" : ""}`}
            data-console-focus="auth-tab-up"
            tabIndex={0}
            onClick={() => setMode("sign-up")}
          >
            Sign up
          </button>
        </div>

        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
          {mode === "sign-up" && (
            <>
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
                  placeholder="player_one"
                  minLength={3}
                  maxLength={32}
                  pattern="[a-zA-Z0-9_]{3,32}"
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
                  placeholder="Optional"
                  maxLength={64}
                />
              </label>
            </>
          )}
          <label className="console-field">
            <span>Email</span>
            <input
              required
              type="email"
              autoComplete="email"
              data-osk
              data-console-focus="auth-email"
              tabIndex={0}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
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
            />
          </label>

          {error && (
            <p
              className="rounded-md border border-console-danger/40 bg-console-danger/10 px-3 py-2 text-sm text-console-danger"
              role="alert"
            >
              {error}
            </p>
          )}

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

      {oskTarget && (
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
      )}
    </div>
  );
}
