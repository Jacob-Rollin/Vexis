/**
 * @deprecated Supabase is no longer the Vexis backend.
 * Use `createAppwriteClient` from `../appwrite/client` instead.
 * Historical SQL: `supabase/archived/`.
 */

export type SupabaseEnv = {
  url?: string;
  anonKey?: string;
};

/** Always returns null — Supabase client removed. */
export function createSupabaseClient(_env: SupabaseEnv = {}): null {
  if (typeof console !== "undefined") {
    console.warn(
      "[@retro-gaming/shared] createSupabaseClient is deprecated; use createAppwriteClient.",
    );
  }
  return null;
}
