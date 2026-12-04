"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  isConvexConfigured,
  requestPasswordRecovery,
  signIn,
  type AuthSession,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import ConvexAuthPanel from "./ConvexAuthPanel";

export type AuthMode = "sign-in" | "sign-up" | "forgot";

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

/**
 * Compact sign-in (drawer / modal). Sign-up always routes to full `/signup`
 * so starter avatar + First Light medals stay in parity with AuthPages.
 */
export default function AuthPanel({ onAuthed, initialMode = "sign-in" }: Props) {
  if (isConvexConfigured()) {
    return <ConvexAuthPanel onAuthed={onAuthed} />;
  }
  return (
    <AppwriteAuthPanel onAuthed={onAuthed} initialMode={initialMode} />
  );
}

function AppwriteAuthPanel({
  onAuthed,
  initialMode = "sign-in",
}: Props) {
  const [mode, setMode] = useState<AuthMode>(
    initialMode === "sign-up" ? "sign-up" : initialMode,
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recoverySent, setRecoverySent] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const clients = getAppwrite();
    if (!clients) {
      setError("Sign-in is not configured. Check NEXT_PUBLIC_APPWRITE_* env.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (mode === "forgot") {
        const redirectUrl = `${window.location.origin}/reset-password`;
        await requestPasswordRecovery(clients, email, redirectUrl);
        setRecoverySent(true);
        return;
      }
      const session = await signIn(clients, { email, password });
      onAuthed(session);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setBusy(false);
    }
  }

  if (mode === "sign-up") {
    return (
      <section className="w-full max-w-md text-center">
        <p className="text-sm leading-relaxed text-[var(--muted)]">
          Create your account on the full signup page — pick a starter avatar
          and unlock First Light medals.
        </p>
        <Link href="/signup" className="vx-cta mt-5 inline-flex w-full justify-center">
          Continue to sign up
        </Link>
        <button
          type="button"
          className="vx-ghost mt-3 w-full"
          onClick={() => setMode("sign-in")}
        >
          Already have an account? Sign in
        </button>
      </section>
    );
  }

  return (
    <section className="w-full max-w-md">
      <div className="mb-5 flex gap-2">
        <button
          type="button"
          className={`vx-tab ${mode === "sign-in" || mode === "forgot" ? "is-active" : ""}`}
          onClick={() => {
            setMode("sign-in");
            setRecoverySent(false);
            setError(null);
          }}
        >
          Sign in
        </button>
        <Link href="/signup" className="vx-tab">
          Sign up
        </Link>
      </div>

      {mode === "forgot" ? (
        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
          <p className="text-sm leading-relaxed text-[var(--muted)]">
            Enter your account email and we&apos;ll send a reset link.
          </p>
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
          {recoverySent && (
            <p
              className="rounded-[10px] border border-[rgba(34,197,94,0.35)] bg-[rgba(34,197,94,0.08)] px-3 py-2 text-sm text-[var(--text)]"
              role="status"
            >
              If that email is registered, a reset link is on the way. Check
              your inbox (and spam).
            </p>
          )}
          {error && (
            <p
              className="rounded-[10px] border border-[rgba(217,45,32,0.35)] bg-[rgba(217,45,32,0.06)] px-3 py-2 text-sm text-[var(--danger)]"
              role="alert"
            >
              {error}
            </p>
          )}
          <button type="submit" className="vx-cta w-full" disabled={busy}>
            {busy ? "Sending…" : "Send reset link"}
          </button>
          <button
            type="button"
            className="vx-ghost w-full"
            onClick={() => {
              setMode("sign-in");
              setRecoverySent(false);
              setError(null);
            }}
          >
            Back to sign in
          </button>
        </form>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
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
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
            />
          </label>

          {error && (
            <p
              className="rounded-[10px] border border-[rgba(217,45,32,0.35)] bg-[rgba(217,45,32,0.06)] px-3 py-2 text-sm text-[var(--danger)]"
              role="alert"
            >
              {error}
            </p>
          )}

          <button type="submit" className="vx-cta w-full" disabled={busy}>
            {busy ? "Working…" : "Sign in"}
          </button>
          <button
            type="button"
            className="text-left text-[0.82rem] text-[var(--vx)] underline"
            onClick={() => {
              setMode("forgot");
              setError(null);
              setRecoverySent(false);
            }}
          >
            Forgot password?
          </button>
        </form>
      )}
    </section>
  );
}
