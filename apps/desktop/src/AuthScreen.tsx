import { useState, type FormEvent } from "react";
import {
  signIn,
  signUp,
  VexisLogo,
  type AuthSession,
} from "@retro-gaming/shared";
import ConsoleAtmosphere from "./components/ConsoleAtmosphere";
import { getAppwrite } from "./lib/appwrite";
import { VEXIS_BRAND_BASE } from "./lib/assets";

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
    <div className="profile-picker xbox-shell auth-overlay-shell">
      <ConsoleAtmosphere />
      <section className="auth-panel animate-fade-up">
        {onBack && (
          <button
            type="button"
            className="console-ghost-btn mb-5"
            data-console-focus="auth-back"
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
            className={`console-tab ${mode === "sign-in" ? "is-active" : ""}`}
            data-console-focus="auth-tab-in"
            onClick={() => setMode("sign-in")}
          >
            Sign in
          </button>
          <button
            type="button"
            className={`console-tab ${mode === "sign-up" ? "is-active" : ""}`}
            data-console-focus="auth-tab-up"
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
            className="console-cta self-start"
            data-console-focus="auth-submit"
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
    </div>
  );
}
