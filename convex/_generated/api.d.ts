/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as avatarFrames from "../avatarFrames.js";
import type * as friendships from "../friendships.js";
import type * as inviteCodes from "../inviteCodes.js";
import type * as medals from "../medals.js";
import type * as medalsSeed from "../medalsSeed.js";
import type * as messages from "../messages.js";
import type * as playStreak from "../playStreak.js";
import type * as profiles from "../profiles.js";
import type * as raLinkContext from "../raLinkContext.js";
import type * as raSync from "../raSync.js";
import type * as sessions from "../sessions.js";
import type * as userGames from "../userGames.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  avatarFrames: typeof avatarFrames;
  friendships: typeof friendships;
  inviteCodes: typeof inviteCodes;
  medals: typeof medals;
  medalsSeed: typeof medalsSeed;
  messages: typeof messages;
  playStreak: typeof playStreak;
  profiles: typeof profiles;
  raLinkContext: typeof raLinkContext;
  raSync: typeof raSync;
  sessions: typeof sessions;
  userGames: typeof userGames;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authPassword: import("@convex-dev/auth/components/password/_generated/component.js").ComponentApi<"authPassword">;
  authUsername: import("@convex-dev/auth/components/username/_generated/component.js").ComponentApi<"authUsername">;
};
