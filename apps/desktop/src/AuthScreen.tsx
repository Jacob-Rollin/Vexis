import { useState, type FormEvent } from "react";
import {
  signIn,
  signUp,
  type AuthSession,
} from "@retro-gaming/shared";
import { getAppwrite } from "./lib/appwrite";
import { VEXIS_MARK_SRC } from "./lib/assets";

type Mode = "sign-in" | "sign-up";

type Props = {
  onAuthed: (session: AuthSession) => void;
};

function formatError(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) {
    return String((err as { message: string }).message);
  }
  return "Something went wrong. Try again.";
}

export default function AuthScreen({ onAuthed }: Props) {
  const [mode, setMode] = useState<Mode>("sign-in");
  const [email, setEmail] = useState("");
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
    <section className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-8 py-10">
      <div className="mb-8 flex items-center gap-4">
        <img
          src={VEXIS_MARK_SRC}
          alt=""
          width={56}
          height={56}
          className="h-14 w-14 object-contain"
        />
        <div>
          <p className="mb-1 font-mono text-xs uppercase tracking-[0.28em] text-console-accent">
            Desktop console
          </p>
          <h1
            className="font-display text-5xl font-bold tracking-wide"
            style={{ color: "#B84DFF" }}
          >
            Vexis
          </h1>
        </div>
      </div>

      <div className="mb-6 flex gap-2">
        <button
          type="button"
          className={`console-tab ${mode === "sign-in" ? "is-active" : ""}`}
          onClick={() => setMode("sign-in")}
        >
          Sign in
        </button>
        <button
          type="button"
          className={`console-tab ${mode === "sign-up" ? "is-active" : ""}`}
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
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="console-field">
          <span>Password</span>
          <input
            required
            type="password"
            autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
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

        <button type="submit" className="console-cta self-start" disabled={busy}>
          {busy ? "Working…" : mode === "sign-up" ? "Create account" : "Sign in"}
        </button>
      </form>
    </section>
  );
}
