import { useEffect, useRef } from "react";
import { useConvexAuth, useQuery } from "convex/react";
import {
  authSessionFromConvexProfile,
  mapConvexProfile,
  type AuthSession,
  type ConvexPublicProfile,
} from "@retro-gaming/shared";
import { api } from "../../../convex/_generated/api";

/**
 * Restore Convex Auth session into desktop AuthSession shape.
 * No-op payload until auth cookie resolves; then getMyProfile once.
 * Heartbeat-only last_seen bumps do not re-push onReady (avoids renderer cascade).
 *
 * Idle-defer onReady so Who's Playing first paint stays local chips only —
 * warm Brandon remount mid claimFocus/atmosphere settle amplified 0.2.122 hangs.
 */
export default function ConvexSessionBootstrap({
  onReady,
}: {
  onReady: (session: AuthSession | null) => void;
}) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const profile = useQuery(
    api.profiles.getMyProfile,
    isAuthenticated ? {} : "skip",
  );
  const lastSigRef = useRef<string | null>(null);
  const timedOutRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let idleHandle: number | undefined;
    let timeoutHandle: number | undefined;

    const publish = (session: AuthSession | null) => {
      if (cancelled) return;
      // Defer past picker settle. Short ric timeout (400ms) previously forced
      // warm Brandon remount onto a busy main thread and amplified NR.
      const run = () => {
        if (cancelled) return;
        onReady(session);
      };
      const ric = (
        window as Window & {
          requestIdleCallback?: (
            cb: () => void,
            opts?: { timeout: number },
          ) => number;
        }
      ).requestIdleCallback;
      if (typeof ric === "function") {
        idleHandle = ric(run, { timeout: 1_600 });
      } else {
        timeoutHandle = window.setTimeout(run, 320);
      }
    };

    try {
      if (isLoading) return;
      if (!isAuthenticated) {
        lastSigRef.current = null;
        timedOutRef.current = false;
        publish(null);
        return;
      }
      if (profile === undefined) return;
      if (!profile) {
        lastSigRef.current = null;
        publish(null);
        return;
      }
      const mapped = mapConvexProfile(profile as ConvexPublicProfile);
      // Identity / display fields — exclude last_seen_ms (heartbeat-only).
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
      timedOutRef.current = false;
      publish(authSessionFromConvexProfile(mapped));
    } catch (err) {
      // Stale client / schema skew — stay up for UpdatePrompt; treat as signed-out.
      console.warn("[convex] session bootstrap soft-fail", err);
      lastSigRef.current = null;
      publish(null);
    }

    return () => {
      cancelled = true;
      if (idleHandle !== undefined && "cancelIdleCallback" in window) {
        window.cancelIdleCallback(idleHandle);
      }
      if (timeoutHandle !== undefined) window.clearTimeout(timeoutHandle);
    };
  }, [isLoading, isAuthenticated, profile, onReady]);

  // Soft-timeout: if auth/profile never settles, stop blocking picker mentally
  // (session stays null → Sign-in path). One-shot.
  useEffect(() => {
    if (!isLoading && isAuthenticated && profile !== undefined) return;
    if (timedOutRef.current) return;
    const t = window.setTimeout(() => {
      if (timedOutRef.current) return;
      if (!isLoading && isAuthenticated && profile !== undefined) return;
      timedOutRef.current = true;
      console.warn("[convex] session bootstrap soft-timeout — picker continues");
      onReady(null);
    }, 2_500);
    return () => window.clearTimeout(t);
  }, [isLoading, isAuthenticated, profile, onReady]);

  return null;
}
