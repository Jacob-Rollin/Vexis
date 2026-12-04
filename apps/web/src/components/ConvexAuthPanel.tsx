"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import type { AuthSession } from "@retro-gaming/shared";
import { useConvexAuthActions } from "../lib/convex-auth";

type Props = {
  onAuthed: (session: AuthSession) => void;
};

function formatError(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) {
    return String((err as { message: string }).message);
  }
  return "Something went wrong. Try again.";
}

/** Compact Convex sign-in (username + password). */
export default function ConvexAuthPanel({ onAuthed }: Props) {
  const { signIn } = useConvexAuthActions();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const session = await signIn({ username, password });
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
        <button type="button" className="vx-tab is-active">
          Sign in
        </button>
        <Link href="/signup" className="vx-tab">
          Sign up
        </Link>
      </div>
      <form className="flex flex-col gap-4" onSubmit={onSubmit}>
        <label className="vx-field">
          <span>Username</span>
          <input
            required
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            minLength={3}
            maxLength={32}
            pattern="[a-zA-Z0-9_]{3,32}"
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
          <p className="text-sm text-[var(--danger)]" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="vx-cta w-full" disabled={busy}>
          {busy ? "Working…" : "Sign in"}
        </button>
        <p className="text-[0.82rem] text-[var(--muted)]">
          Convex Phase 1 — email recovery comes later.
        </p>
      </form>
    </section>
  );
}
