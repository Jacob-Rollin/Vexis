/**
 * Live data backend switch for the Appwrite → Convex migration.
 * Default remains Appwrite until env explicitly selects Convex.
 */

export type DataBackend = "appwrite" | "convex";

function readProcessEnv(name: string): string | undefined {
  const proc = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process;
  return proc?.env?.[name];
}

function readImportMetaEnv(name: string): string | undefined {
  try {
    const meta = import.meta as { env?: Record<string, string | undefined> };
    return meta.env?.[name];
  } catch {
    return undefined;
  }
}

export function readPublicEnv(name: string): string | undefined {
  return (
    readProcessEnv(name) ??
    readImportMetaEnv(name) ??
    readProcessEnv(`NEXT_PUBLIC_${name}`) ??
    readImportMetaEnv(`NEXT_PUBLIC_${name}`) ??
    readProcessEnv(`VITE_${name}`) ??
    readImportMetaEnv(`VITE_${name}`)
  );
}

/**
 * Backend switch. Default is **convex** after the Appwrite hard-cut.
 * Set `DATA_BACKEND=appwrite` only for emergency local archaeology —
 * `createAppwriteClient` still returns null.
 */
export function getDataBackend(): DataBackend {
  const raw = (readPublicEnv("DATA_BACKEND") ?? "convex").trim().toLowerCase();
  return raw === "appwrite" ? "appwrite" : "convex";
}

export function isConvexBackend(): boolean {
  return getDataBackend() === "convex";
}

/** Production Convex deployment — used when env is missing (CI / static export). */
export const DEFAULT_CONVEX_URL =
  "https://uncommon-fly-691.convex.cloud" as const;

export function getConvexUrl(): string | null {
  if (!isConvexBackend()) return null;
  const url =
    readPublicEnv("CONVEX_URL")?.trim() ||
    readProcessEnv("NEXT_PUBLIC_CONVEX_URL")?.trim() ||
    readImportMetaEnv("VITE_CONVEX_URL")?.trim() ||
    DEFAULT_CONVEX_URL;
  return url || null;
}

/** True when Convex is selected (default) — URL falls back to production. */
export function isConvexConfigured(): boolean {
  return isConvexBackend() && Boolean(getConvexUrl());
}
