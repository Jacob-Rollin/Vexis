import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type SupabaseEnv = {
  url?: string;
  anonKey?: string;
};

function readProcessEnv(name: string): string | undefined {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process;
  return proc?.env?.[name];
}

/**
 * Stub factory — reads env from an explicit bag or common public env names.
 * Apps should pass Vite / Next public vars explicitly when possible.
 * Never put service-role keys in the client.
 */
export function createSupabaseClient(
  env: SupabaseEnv = {},
): SupabaseClient | null {
  const url =
    env.url ??
    readProcessEnv("NEXT_PUBLIC_SUPABASE_URL") ??
    readProcessEnv("VITE_SUPABASE_URL") ??
    readProcessEnv("SUPABASE_URL");

  const anonKey =
    env.anonKey ??
    readProcessEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY") ??
    readProcessEnv("VITE_SUPABASE_ANON_KEY") ??
    readProcessEnv("SUPABASE_ANON_KEY");

  if (!url || !anonKey) {
    return null;
  }

  return createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  });
}
