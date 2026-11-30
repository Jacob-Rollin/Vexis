"use client";

import { useState, type FormEvent } from "react";
import {
  signIn,
  signUp,
  type AuthSession,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";

export type AuthMode = "sign-in" | "sign-up";

type Props = {
  onAuthed: (session: AuthSession) => void;
  initialMode?: AuthMode;
};

function formatError(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) {
    return String((err as { message: string }).message);
  }
  return "Something went wrong. Try again.";
}

export default function AuthPanel({ onAuthed, initialMode = "sign-in" }: Props) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSignup = mode === "sign-up";
  const passwordsMatch =
    !isSignup ||
    (password.length > 0 &&
      confirmPassword.length > 0 &&
      password === confirmPassword);
  const showConfirmHint = isSignup && confirmPassword.length > 0;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (isSignup && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    const clients = getAppwrite();
    if (!clients) {
      setError("Sign-in is not configured. Check NEXT_PUBLIC_APPWRITE_* env.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const session = isSignup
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
    <section className="w-full max-w-md">
      <div className="mb-5 flex gap-2">
        <button
          type="button"
          className={`vx-tab ${mode === "sign-in" ? "is-active" : ""}`}
          onClick={() => setMode("sign-in")}
        >
          Sign in
        </button>
        <button
          type="button"
          className={`vx-tab ${mode === "sign-up" ? "is-active" : ""}`}
          onClick={() => setMode("sign-up")}
        >
          Sign up
        </button>
      </div>

      <form className="flex flex-col gap-4" onSubmit={onSubmit}>
        {mode === "sign-up" && (
          <>
            <label className="vx-field">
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
            <label className="vx-field">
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
        <label className="vx-field">
          <span>Email</span>
          <input
            required
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="vx-field">
          <span>Password</span>
          <input
            required
            type="password"
            autoComplete={isSignup ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
          />
        </label>
        {isSignup && (
          <label className="vx-field">
            <span>Confirm password</span>
            <input
              required
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              minLength={8}
              aria-invalid={showConfirmHint && !passwordsMatch}
              aria-describedby={
                showConfirmHint ? "auth-panel-password-match" : undefined
              }
            />
            {showConfirmHint && (
              <span
                id="auth-panel-password-match"
                className={`auth-password-match${
                  passwordsMatch ? " is-match" : " is-mismatch"
                }`}
                role="status"
                aria-live="polite"
              >
                {passwordsMatch ? "Passwords match" : "Passwords do not match"}
              </span>
            )}
          </label>
        )}

        {error && (
          <p
            className="rounded-[10px] border border-[rgba(217,45,32,0.35)] bg-[rgba(217,45,32,0.06)] px-3 py-2 text-sm text-[var(--danger)]"
            role="alert"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          className="vx-cta w-full"
          disabled={busy || (isSignup && !passwordsMatch)}
        >
          {busy ? "Working…" : isSignup ? "Create account" : "Sign in"}
        </button>
      </form>
    </section>
  );
}
