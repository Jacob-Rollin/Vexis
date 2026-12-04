import { useState, type FormEvent } from "react";
import { VexisLogo, type AuthSession } from "@retro-gaming/shared";
import ConsoleAtmosphere from "./components/ConsoleAtmosphere";
import { useConvexAuthActions } from "./lib/convex-auth";
import { VEXIS_BRAND_BASE } from "./lib/assets";

type Mode = "sign-in" | "sign-up";

type Props = {
  onAuthed: (session: AuthSession) => void;
  onBack?: () => void;
  initialMode?: Mode;
};

/**
 * Convex username+password auth — same console atmosphere as Appwrite AuthScreen.
 * Fresh accounts only (no Appwrite migration).
 */
export default function ConvexAuthScreen({
  onAuthed,
  onBack,
  initialMode = "sign-in",
}: Props) {
  const { signIn, signUp } = useConvexAuthActions();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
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
  }

  return (
    <div className="auth-screen console-focus-root">
      <ConsoleAtmosphere />
      <div className="auth-card">
        <VexisLogo
          variant="dark"
          layout="full"
          size="md"
          basePath={VEXIS_BRAND_BASE}
        />
        <h1>{mode === "sign-in" ? "Sign in" : "Create account"}</h1>
        <p className="auth-sub">
          {mode === "sign-up"
            ? "Invite-only · username + password (Convex)"
            : "Username + password · Convex"}
        </p>
        <form onSubmit={(e) => void onSubmit(e)}>
          {mode === "sign-up" ? (
            <>
              <label>
                Invite code
                <input
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  autoComplete="one-time-code"
                  required
                  minLength={8}
                  maxLength={12}
                  spellCheck={false}
                  disabled={busy}
                  placeholder="XXXXXXXXXX"
                />
              </label>
              <label>
                Display name
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  autoComplete="nickname"
                  disabled={busy}
                />
              </label>
            </>
          ) : null}
          <label>
            Username
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              required
              minLength={3}
              disabled={busy}
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={
                mode === "sign-up" ? "new-password" : "current-password"
              }
              required
              minLength={8}
              disabled={busy}
            />
          </label>
          {error ? <p className="auth-error">{error}</p> : null}
          <button type="submit" disabled={busy}>
            {busy ? "…" : mode === "sign-in" ? "Sign in" : "Create account"}
          </button>
        </form>
        <button
          type="button"
          className="auth-switch"
          disabled={busy}
          onClick={() => {
            setMode((m) => (m === "sign-in" ? "sign-up" : "sign-in"));
            setError(null);
          }}
        >
          {mode === "sign-in"
            ? "Need an account? Sign up"
            : "Have an account? Sign in"}
        </button>
        {onBack ? (
          <button
            type="button"
            className="auth-back"
            disabled={busy}
            onClick={onBack}
          >
            ← Profiles
          </button>
        ) : null}
      </div>
    </div>
  );
}
