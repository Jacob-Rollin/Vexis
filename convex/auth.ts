import { components, internal } from "./_generated/api";
import { setupConvexAuth } from "@convex-dev/auth/server";
import { setupUsernamePassword } from "@convex-dev/auth/methods/username-password/server";

const auth = setupConvexAuth({ component: components.auth });

export const { signOut, refreshSession, isAuthenticated } = auth;

/**
 * Stock username/password auth.
 * Open signup is gated in `users.createUser` (requires a one-shot signup
 * ticket minted by `inviteCodes.signUpWithInvite` in the same transaction).
 * Clients must call `inviteCodes.signUpWithInvite` — direct signup fails
 * without a ticket.
 */
export const {
  signUpWithUsernamePassword,
  signInWithUsernamePassword,
  changePassword,
} = setupUsernamePassword(auth, {
  component: components.authPassword,
  usernameComponent: components.authUsername,
}).attachUserCallbacks({
  createUser: internal.users.createUser,
  onSignIn: internal.users.onSignIn,
});
