"use client";

import { useEffect, useRef, type MutableRefObject } from "react";
import { useAuthActions } from "@convex-dev/auth/react";
import { useMutation } from "convex/react";
import {
  authSessionFromConvexProfile,
  mapConvexProfile,
  type AuthSession,
  type ConvexPublicProfile,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import { useConvexMyProfile } from "./ConvexMyProfileProvider";

/**
 * SiteChrome Convex session + sign-out wiring.
 * Mount only under ConvexAuthProvider / ConvexMyProfileProvider.
 * Heartbeat-only last_seen bumps do not re-push onSession (desktop parity).
 */
export default function ConvexChromeAuth({
  onSession,
  signOutRef,
}: {
  onSession: (session: AuthSession | null, ready: boolean) => void;
  signOutRef: MutableRefObject<(() => Promise<void>) | null>;
}) {
  const { isAuthenticated, isLoading, me } = useConvexMyProfile();
  const { signOut } = useAuthActions();
  const setStatus = useMutation(api.profiles.setStatus);
  const lastSigRef = useRef<string | null>(null);

  useEffect(() => {
    signOutRef.current = async () => {
      // Explicit Offline before session drop so friends don't linger Away.
      try {
        await setStatus({ status: "offline" });
      } catch {
        /* best-effort */
      }
      await signOut();
    };
    return () => {
      signOutRef.current = null;
    };
  }, [signOut, signOutRef, setStatus]);

  useEffect(() => {
    if (isLoading) {
      lastSigRef.current = null;
      onSession(null, false);
      return;
    }
    if (!isAuthenticated) {
      lastSigRef.current = null;
      onSession(null, true);
      return;
    }
    if (me === undefined) {
      onSession(null, false);
      return;
    }
    if (!me) {
      lastSigRef.current = null;
      onSession(null, true);
      return;
    }
    const mapped = mapConvexProfile(me as ConvexPublicProfile);
    // Identity / display fields — exclude last_seen / updated_at (heartbeat).
    const sig = JSON.stringify({
      user_id: mapped.user_id,
      username: mapped.username,
      display_name: mapped.display_name,
      bio: mapped.bio,
      avatar_url: mapped.avatar_url,
      banner_theme: mapped.banner_theme,
      favorite_system: mapped.favorite_system,
      avatar_frame: mapped.avatar_frame,
      pinned_medals: mapped.pinned_medals,
      signature_game_title: mapped.signature_game_title,
      signature_game_cover: mapped.signature_game_cover,
      ra_username: mapped.ra_username,
      vx_score: mapped.vx_score,
      sync_level: mapped.sync_level,
      play_streak_days: mapped.play_streak_days,
      last_active_date: mapped.last_active_date,
      status: mapped.status,
      current_game_title: mapped.current_game_title,
      current_console: mapped.current_console,
    });
    if (lastSigRef.current === sig) return;
    lastSigRef.current = sig;
    onSession(authSessionFromConvexProfile(mapped), true);
  }, [isAuthenticated, isLoading, me, onSession]);

  return null;
}
