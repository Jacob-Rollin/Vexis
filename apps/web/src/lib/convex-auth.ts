"use client";

import {
  useSignInWithUsernamePassword,
} from "@convex-dev/auth/methods/username-password/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { useMutation, useConvex } from "convex/react";
import {
  authSessionFromConvexProfile,
  mapConvexProfile,
  type AuthSession,
  type ConvexPublicProfile,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";

function formatConvexAuthError(result: {
  status?: string;
  userError?: { error?: string; minimumLength?: number; maximumLength?: number };
}): string {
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
    default:
      return "Something went wrong. Try again.";
  }
}

/**
 * Hooks for Phase 1 Convex username+password auth on the web companion.
 * Call only under ConvexAuthProvider when DATA_BACKEND=convex.
 * Signup requires a one-use invite code.
 */
export function useConvexAuthActions() {
  const convex = useConvex();
  const { setSession } = useAuthActions();
  const { signIn: signInAuth } = useSignInWithUsernamePassword(api.auth);
  const signUpWithInvite = useMutation(api.inviteCodes.signUpWithInvite);
  const bootstrap = useMutation(api.profiles.bootstrapProfile);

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
    const result = await signUpWithInvite({
      username: input.username.trim(),
      password: input.password,
      inviteCode: code,
    });
    if (result.status !== "complete") {
      throw new Error("Could not create account.");
    }
    await setSession(result.tokens);
    await bootstrap({
      displayName: input.displayName ?? input.username.trim(),
      avatarUrl: input.avatarUrl ?? "/avatars/avatar-01.png",
    });
    return loadSession();
  }

  async function signIn(input: {
    username: string;
    password: string;
  }): Promise<AuthSession> {
    const result = await signInAuth({
      username: input.username.trim(),
      password: input.password,
    });
    if (result.status !== "complete") {
      throw new Error(formatConvexAuthError(result));
    }
    await bootstrap({});
    return loadSession();
  }

  return { signUp, signIn };
}
