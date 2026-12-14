"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AVATAR_POOL_SIZE,
  DEFAULT_AVATAR_SRC,
  VexisAvatar, // pragma: allowlist secret
  VexisLogo,
  canonicalPoolAvatarSrc,
} from "@retro-gaming/shared";
import { AVATAR_POOL } from "../lib/avatars";
import { useConvexAuthActions } from "../lib/convex-auth";
import SiteChrome from "./SiteChrome";

/** Safe same-origin return path after login (`?next=/profile/...`). */
function safeNextPath(raw: string | null): string | null {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return null;
  if (raw.startsWith("/login") || raw.startsWith("/signup")) return null;
  return raw;
}

function formatError(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) {
    return String((err as { message: string }).message);
  }
  return "Something went wrong. Try again.";
}

type Mode = "login" | "signup";

/**
 * Phase 1 Convex Auth UI — username + password (no email / Resend yet).
 */
export default function ConvexAuthPages({ mode }: { mode: Mode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signUp, signIn } = useConvexAuthActions();
  const isSignup = mode === "signup";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [avatarId, setAvatarId] = useState(AVATAR_POOL[0]?.id ?? "01");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const afterAuthPath =
    safeNextPath(searchParams.get("next")) ?? "/profile";

  const passwordsMatch =
    !isSignup ||
    (password.length > 0 &&
      confirmPassword.length > 0 &&
      password === confirmPassword);
  const showConfirmHint = isSignup && confirmPassword.length > 0;
  const selected =
    AVATAR_POOL.find((a) => a.id === avatarId) ?? AVATAR_POOL[0] ?? null;
  const previewSrc = selected?.src ?? DEFAULT_AVATAR_SRC;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (isSignup && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (isSignup) {
        if (!inviteCode.trim()) {
          setError("Invite code is required.");
          setBusy(false);
          return;
        }
        const avatarUrl = canonicalPoolAvatarSrc(selected?.id ?? avatarId);
        await signUp({
          username,
          password,
          inviteCode,
          displayName: displayName || undefined,
          avatarUrl,
        });
      } else {
        await signIn({ username, password });
      }
      router.push(afterAuthPath);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SiteChrome active="none" tone="light">
      <main className="auth-page">
        <div className="auth-page-panel">
          <div className="auth-page-brand flex flex-col items-center">
            <VexisLogo
              variant="light"
              layout="mark"
              size="md"
              className="mx-auto"
            />
            <h1 style={{ fontFamily: "var(--font-display)" }}>
              {isSignup ? "Join Vexis" : "Welcome back"}
            </h1>
            <p>
              {isSignup
                ? "Invite-only for now — enter your one-use code, then pick a fresh Vexis username."
                : "Sign in with your Convex username + password. Old Appwrite email logins no longer work."}
            </p>
          </div>

          <form className="auth-page-form" onSubmit={onSubmit}>
            {isSignup && (
              <>
                <label className="vx-field">
                  <span>Invite code</span>
                  <input
                    required
                    autoComplete="one-time-code"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="XXXXXXXXXX"
                    minLength={8}
                    maxLength={12}
                    spellCheck={false}
                  />
                </label>

                <div className="auth-avatar-picker">
                  <div className="auth-avatar-preview">
                    <VexisAvatar // pragma: allowlist secret
                      src={previewSrc}
                      size={72}
                      alt="Selected avatar"
                    />
                    <div>
                      <strong>{selected?.name ?? "Starter avatar"}</strong>
                      <p>
                        Pool of {AVATAR_POOL_SIZE} neon portraits — change later
                        on your profile.
                      </p>
                    </div>
                  </div>
                  <div
                    className="avatar-pool-grid auth-avatar-grid max-h-60 gap-2.5 overflow-y-auto p-2"
                    role="listbox"
                    aria-label="Starter avatar"
                  >
                    {AVATAR_POOL.map((opt) => {
                      const selectedOpt = opt.id === avatarId;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="option"
                          aria-selected={selectedOpt}
                          className={`avatar-pool-item${selectedOpt ? " is-selected" : ""}`}
                          onClick={() => setAvatarId(opt.id)}
                          title={opt.name}
                        >
                          <VexisAvatar src={opt.src} size={48} alt="" /> {/* pragma: allowlist secret */}
                        </button>
                      );
                    })}
                  </div>
                </div>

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
                />
                {showConfirmHint && (
                  <span
                    className={`auth-password-match${
                      passwordsMatch ? " is-match" : " is-mismatch"
                    }`}
                    role="status"
                  >
                    {passwordsMatch
                      ? "Passwords match"
                      : "Passwords do not match"}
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
              {busy
                ? "Working…"
                : isSignup
                  ? "Create account"
                  : "Sign in"}
            </button>
            {!isSignup && (
              <p className="text-left text-[0.82rem] text-[var(--muted)]">
                Password reset via email lands in a later phase (needs Resend).
              </p>
            )}
          </form>

          <p className="auth-page-switch">
            {isSignup ? (
              <>
                Already have an account?{" "}
                <Link href="/login" className="text-[var(--vx)] underline">
                  Sign in
                </Link>
              </>
            ) : (
              <>
                New here?{" "}
                <Link href="/signup" className="text-[var(--vx)] underline">
                  Create an account
                </Link>
              </>
            )}
          </p>
        </div>
      </main>
    </SiteChrome>
  );
}
