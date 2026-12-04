import type {
  Client,
  Account,
  Databases,
  Storage,
  Avatars,
  Functions,
} from "appwrite";

export type AppwriteEnv = {
  endpoint?: string;
  projectId?: string;
  databaseId?: string;
};

export type AppwriteClients = {
  client: Client;
  account: Account;
  databases: Databases;
  storage: Storage;
  avatars: Avatars;
  functions: Functions;
  databaseId: string;
};

/**
 * Appwrite Cloud HARD-CUT (2026-12): always returns null.
 * Live auth/social/medals are Convex-only — leftover Appwrite env and
 * third-party cookies must not open a session or read profiles.
 */
export function createAppwriteClient(
  _env: AppwriteEnv = {},
): AppwriteClients | null {
  return null;
}
