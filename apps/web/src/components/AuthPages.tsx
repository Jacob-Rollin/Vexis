"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AVATAR_POOL_SIZE,
  DEFAULT_AVATAR_SRC,
  VexisAvatar,
  VexisLogo,
  canonicalPoolAvatarSrc,
  getSession,
  isConvexConfigured,
  requestMedalAward,
  requestPasswordRecovery,
  resolveAvatarSrc,
  signIn,
  signUp,
  type AuthSession,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import { AVATAR_POOL } from "../lib/avatars";
import ConvexAuthPages from "./ConvexAuthPages";
import SiteChrome from "./SiteChrome";

function formatError(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) {
    return String((err as { message: string }).message);
  }
  return "Something went wrong. Try again.";
}

async function awardSafe(session: AuthSession, medalId: string) {
  const clients = getAppwrite();
  if (!clients || !session.user) return;
  try {
    await requestMedalAward(clients, medalId);
  } catch {
    /* non-blocking — Function may be offline */
  }
}

type Mode = "login" | "signup";

type Props = {
  mode: Mode;
};

/** Branded full-page login / signup with starter avatar picker on signup. */
export default function AuthPages({ mode }: Props) {
  if (isConvexConfigured()) {
    return <ConvexAuthPages mode={mode} />;
  }
  return <AppwriteAuthPages mode={mode} />;
}

function AppwriteAuthPages({ mode }: Props) {
  const router = useRouter();
  const isSignup = mode === "signup";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [avatarId, setAvatarId] = useState(AVATAR_POOL[0]?.id ?? "01");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [recoverySent, setRecoverySent] = useState(false);

  const passwordsMatch =
    !isSignup ||
    (password.length > 0 &&
      confirmPassword.length > 0 &&
      password === confirmPassword);
  const showConfirmHint = isSignup && confirmPassword.length > 0;

  const selected =
    AVATAR_POOL.find((a) => a.id === avatarId) ?? AVATAR_POOL[0] ?? null;
  const previewSrc = selected?.src ?? DEFAULT_AVATAR_SRC;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const clients = getAppwrite();
      if (!clients) return;
      try {
        const session = await getSession(clients);
        if (!cancelled && session?.user) {
          router.replace("/profile");
        }
      } catch {
        /* not signed in */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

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
      let session: AuthSession;
      if (isSignup) {
        const avatarUrl = canonicalPoolAvatarSrc(
          selected?.id ?? avatarId,
        );
        session = await signUp(clients, {
          email,
          password,
          username,
          displayName: displayName || undefined,
          avatarUrl,
        });
        // First Light — safe best-effort on successful signup.
        await awardSafe(session, "sys_first_boot");
        if (avatarUrl) {
          await awardSafe(session, "sys_set_avatar");
        }
      } else {
        session = await signIn(clients, { email, password });
      }
      void session;
      router.push("/profile");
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
                ? "Pick a starter avatar, create your Vexis profile, and sync Medals to your Windows console."
                : "Sign in to open your profile, Medals, and friends."}
            </p>
          </div>

          <form className="auth-page-form" onSubmit={onSubmit}>
            {isSignup && (
              <>
                <div className="auth-avatar-picker">
                  <div className="auth-avatar-preview">
                    <VexisAvatar src={previewSrc} size={72} alt="Selected avatar" />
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
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={opt.src} alt="" loading="eager" />
                        </button>
                      );
                    })}
                  </div>
                </div>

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
                    showConfirmHint ? "signup-password-match" : undefined
                  }
                />
                {showConfirmHint && (
                  <span
                    id="signup-password-match"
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
              {busy
                ? "Working…"
                : isSignup
                  ? "Create account"
                  : "Sign in"}
            </button>
            {!isSignup && (
              <button
                type="button"
                className="text-left text-[0.82rem] text-[var(--vx)] underline"
                onClick={() => {
                  setForgotOpen((v) => !v);
                  setRecoverySent(false);
                  setError(null);
                }}
              >
                Forgot password?
              </button>
            )}
          </form>

          {!isSignup && forgotOpen && (
            <form
              className="auth-page-form mt-4 border-t border-[var(--line)] pt-4"
              onSubmit={async (e) => {
                e.preventDefault();
                const clients = getAppwrite();
                if (!clients) {
                  setError(
                    "Sign-in is not configured. Check NEXT_PUBLIC_APPWRITE_* env.",
                  );
                  return;
                }
                setBusy(true);
                setError(null);
                try {
                  await requestPasswordRecovery(
                    clients,
                    email,
                    `${window.location.origin}/reset-password`,
                  );
                  setRecoverySent(true);
                } catch (err) {
                  setError(formatError(err));
                } finally {
                  setBusy(false);
                }
              }}
            >
              <p className="mb-3 text-sm text-[var(--muted)]">
                We&apos;ll email a reset link for this account.
              </p>
              {recoverySent && (
                <p
                  className="mb-3 rounded-[10px] border border-[rgba(34,197,94,0.35)] bg-[rgba(34,197,94,0.08)] px-3 py-2 text-sm"
                  role="status"
                >
                  If that email is registered, a reset link is on the way.
                </p>
              )}
              <button type="submit" className="vx-ghost w-full" disabled={busy}>
                {busy ? "Sending…" : "Send reset link"}
              </button>
            </form>
          )}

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
