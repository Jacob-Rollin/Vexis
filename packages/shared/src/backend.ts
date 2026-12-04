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

/** Explicit `DATA_BACKEND=convex` (or NEXT_PUBLIC_/VITE_ prefix). */
export function getDataBackend(): DataBackend {
  const raw = (readPublicEnv("DATA_BACKEND") ?? "appwrite").trim().toLowerCase();
  return raw === "convex" ? "convex" : "appwrite";
}

export function isConvexBackend(): boolean {
  return getDataBackend() === "convex";
}

export function getConvexUrl(): string | null {
  const url =
    readPublicEnv("CONVEX_URL")?.trim() ||
    readProcessEnv("NEXT_PUBLIC_CONVEX_URL")?.trim() ||
    readImportMetaEnv("VITE_CONVEX_URL")?.trim() ||
    "";
  return url || null;
}

/** True when Convex is selected and a deployment URL is present. */
export function isConvexConfigured(): boolean {
  return isConvexBackend() && Boolean(getConvexUrl());
}
