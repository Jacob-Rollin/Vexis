import {
  Client,
  Account,
  Databases,
  Storage,
  Avatars,
  Functions,
} from "appwrite";
import {
  APPWRITE_ENDPOINT,
  APPWRITE_PROJECT_ID,
  APPWRITE_DATABASE_ID,
} from "./constants";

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

function readProcessEnv(name: string): string | undefined {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process;
  return proc?.env?.[name];
}

/**
 * Browser / Electron renderer stub — endpoint + project ID only.
 * Never pass APPWRITE_API_KEY (or any server secret) into this factory.
 */
export function createAppwriteClient(
  env: AppwriteEnv = {},
): AppwriteClients | null {
  const endpoint =
    env.endpoint ??
    readProcessEnv("NEXT_PUBLIC_APPWRITE_ENDPOINT") ??
    readProcessEnv("VITE_APPWRITE_ENDPOINT") ??
    APPWRITE_ENDPOINT;

  const projectId =
    env.projectId ??
    readProcessEnv("NEXT_PUBLIC_APPWRITE_PROJECT_ID") ??
    readProcessEnv("VITE_APPWRITE_PROJECT_ID") ??
    APPWRITE_PROJECT_ID;

  if (!endpoint || !projectId) {
    return null;
  }

  const databaseId =
    env.databaseId ??
    readProcessEnv("NEXT_PUBLIC_APPWRITE_DATABASE_ID") ??
    readProcessEnv("VITE_APPWRITE_DATABASE_ID") ??
    APPWRITE_DATABASE_ID;

  const client = new Client().setEndpoint(endpoint).setProject(projectId);

  return {
    client,
    account: new Account(client),
    databases: new Databases(client),
    storage: new Storage(client),
    avatars: new Avatars(client),
    functions: new Functions(client),
    databaseId,
  };
}
