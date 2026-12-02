"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  completePasswordRecovery,
  VexisLogo,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import SiteChrome from "./SiteChrome";

function formatError(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) {
    return String((err as { message: string }).message);
  }
  return "Something went wrong. Try again.";
}

export default function ResetPasswordView() {
  const router = useRouter();
  const params = useSearchParams();
  const userId = useMemo(() => params.get("userId")?.trim() || "", [params]);
  const secret = useMemo(() => params.get("secret")?.trim() || "", [params]);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const passwordsMatch =
    password.length > 0 &&
    confirmPassword.length > 0 &&
    password === confirmPassword;
  const linkOk = Boolean(userId && secret);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!passwordsMatch) {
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
      await completePasswordRecovery(clients, { userId, secret, password });
      setDone(true);
      window.setTimeout(() => router.replace("/login"), 1200);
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
              Reset password
            </h1>
            <p>Choose a new password for your Vexis account.</p>
          </div>

          {!linkOk ? (
            <div className="auth-page-form">
              <p className="text-sm text-[var(--muted)]">
                This reset link is missing or expired. Request a new one from
                sign in.
              </p>
              <Link href="/login" className="vx-cta mt-4 inline-flex w-full justify-center">
                Back to sign in
              </Link>
            </div>
          ) : done ? (
            <div className="auth-page-form">
              <p
                className="rounded-[10px] border border-[rgba(34,197,94,0.35)] bg-[rgba(34,197,94,0.08)] px-3 py-2 text-sm"
                role="status"
              >
                Password updated. Redirecting to sign in…
              </p>
            </div>
          ) : (
            <form className="auth-page-form" onSubmit={onSubmit}>
              <label className="vx-field">
                <span>New password</span>
                <input
                  required
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={8}
                />
              </label>
              <label className="vx-field">
                <span>Confirm password</span>
                <input
                  required
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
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
              <button
                type="submit"
                className="vx-cta w-full"
                disabled={busy || !passwordsMatch}
              >
                {busy ? "Saving…" : "Update password"}
              </button>
            </form>
          )}
        </div>
      </main>
    </SiteChrome>
  );
}
