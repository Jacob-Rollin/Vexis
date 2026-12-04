import { useCallback, useRef } from "react";
import { ConvexHttpClient } from "convex/browser";
import { useAuthActions } from "@convex-dev/auth/react";
import { useConvex, useConvexAuth, useMutation } from "convex/react";
import {
  authSessionFromConvexProfile,
  mapConvexProfile,
  type AuthSession,
  type ConvexPublicProfile,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";

type AuthResult = {
  status?: string;
  tokens?: {
    accessToken: string;
    refreshToken?: string;
    refreshTokenExpiresAt?: number;
    userId: string;
  };
  userError?: {
    error?: string;
    minimumLength?: number;
    maximumLength?: number;
    cause?: unknown;
  };
};

function formatConvexAuthError(result: AuthResult): string {
  const code = result.userError?.error;
  switch (code) {
    case "USERNAME_TAKEN":
      return "That username is already taken.";
    case "USERNAME_TOO_SHORT":
      return `Username must be at least ${result.userError?.minimumLength ?? 3} characters.`;
    case "USERNAME_TOO_LONG":
      return `Username must be at most ${result.userError?.maximumLength ?? 32} characters.`;
    case "USERNAME_HAS_INVALID_CHARACTERS":
    case "USERNAME_HAS_SURROUNDING_WHITESPACE":
      return "Username can only use letters, numbers, and underscores.";
    case "PASSWORD_TOO_SHORT":
      return `Password must be at least ${result.userError?.minimumLength ?? 8} characters.`;
    case "PASSWORD_TOO_COMMON":
    case "PASSWORD_HAS_SURROUNDING_WHITESPACE":
      return "Choose a less common password.";
    case "USER_NOT_FOUND":
    case "INVALID_CREDENTIALS":
      return "Incorrect username or password.";
    case "RATE_LIMITED":
      return "Too many attempts. Try again shortly.";
    case "OTHER_ERROR": {
      const cause = result.userError?.cause;
      if (cause instanceof Error && cause.message) return cause.message;
      if (cause && typeof cause === "object" && "message" in cause) {
        return String((cause as { message: unknown }).message);
      }
      return "Something went wrong. Try again.";
    }
    default:
      return "Something went wrong. Try again.";
  }
}

async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new Error(
              `${label} timed out. Check your connection and try again.`,
            ),
          );
        }, ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** Map Chromium/Electron network failures (CSP, offline, DNS) to console copy. */
function mapNetworkError(err: unknown, label: string): Error {
  if (err instanceof Error) {
    const msg = err.message || "";
    if (
      err.name === "TypeError" ||
      /failed to fetch|networkerror|load failed|csp|content security policy/i.test(
        msg,
      )
    ) {
      return new Error(
        `${label} could not reach Vexis servers. Check your connection and try again.`, // pragma: allowlist secret
      );
    }
    return err;
  }
  return new Error(`${label} failed. Try again.`);
}

/**
 * Hooks for Phase 1 Convex username+password auth on desktop.
 * Signup requires a one-use invite code (same gate as web).
 *
 * Sign-in uses HTTP for the credential mutation (same path as auth refresh)
 * then `setSession` + wait for the websocket handshake before bootstrap —
 * calling bootstrap/query immediately after setSession can hang forever on a
 * paused socket ("Working…" stuck).
 */
export function useConvexAuthActions() {
  const convex = useConvex();
  const { isLoading, isAuthenticated } = useConvexAuth();
  const authSnap = useRef({ isLoading, isAuthenticated });
  authSnap.current = { isLoading, isAuthenticated };

  const { setSession } = useAuthActions();
  const signUpWithInvite = useMutation(api.inviteCodes.signUpWithInvite);
  const bootstrap = useMutation(api.profiles.bootstrapProfile);

  const waitForAuth = useCallback(async (timeoutMs = 20_000) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const snap = authSnap.current;
      if (!snap.isLoading && snap.isAuthenticated) return;
      await new Promise((r) => setTimeout(r, 40));
    }
    throw new Error(
      "Signed in, but the session did not become ready. Try again.",
    );
  }, []);

  async function loadSession(): Promise<AuthSession> {
    const raw = (await convex.query(api.profiles.getMyProfile, {})) as
      | ConvexPublicProfile
      | null;
    if (!raw) {
      throw new Error("Profile missing after sign-in.");
    }
    return authSessionFromConvexProfile(mapConvexProfile(raw));
  }

  async function signUp(input: {
    username: string;
    password: string;
    inviteCode: string;
    displayName?: string;
    avatarUrl?: string | null;
  }): Promise<AuthSession> {
    const code = input.inviteCode.trim();
    if (!code) {
      throw new Error("Invite code is required.");
    }
    try {
      const result = (await withTimeout(
        signUpWithInvite({
          username: input.username.trim(),
          password: input.password,
          inviteCode: code,
        }),
        20_000,
        "Sign up",
      )) as AuthResult;
      if (result.status !== "complete" || !result.tokens) {
        throw new Error("Could not create account.");
      }
      await setSession(result.tokens);
      await waitForAuth();
      await withTimeout(
        bootstrap({
          displayName: input.displayName ?? input.username.trim(),
          avatarUrl: input.avatarUrl ?? "/avatars/avatar-01.png",
        }),
        20_000,
        "Profile setup",
      );
      return await withTimeout(loadSession(), 20_000, "Loading profile");
    } catch (err) {
      throw mapNetworkError(err, "Sign up");
    }
  }

  async function signIn(input: {
    username: string;
    password: string;
  }): Promise<AuthSession> {
    // HTTP avoids the websocket auth-pause deadlock that left desktop stuck on
    // "Working…". Refresh/signOut already use HTTP for the same reason.
    try {
      const http = new ConvexHttpClient(convex.url);
      const result = (await withTimeout(
        http.mutation(api.auth.signInWithUsernamePassword, {
          username: input.username.trim(),
          password: input.password,
        }),
        20_000,
        "Sign in",
      )) as AuthResult;

      if (result.status !== "complete" || !result.tokens) {
        throw new Error(formatConvexAuthError(result));
      }
      if (!result.tokens.refreshToken) {
        throw new Error(
          "Sign-in did not return a refresh token. Try again or update the app.",
        );
      }

      await setSession({
        accessToken: result.tokens.accessToken,
        refreshToken: result.tokens.refreshToken,
        refreshTokenExpiresAt: result.tokens.refreshTokenExpiresAt ?? 0,
        userId: result.tokens.userId,
      });
      await waitForAuth();

      try {
        await withTimeout(bootstrap({}), 20_000, "Profile setup");
      } catch {
        // onSignIn may already have minted the profile — loadSession decides.
      }

      return await withTimeout(loadSession(), 20_000, "Loading profile");
    } catch (err) {
      throw mapNetworkError(err, "Sign in");
    }
  }

  return { signUp, signIn };
}
