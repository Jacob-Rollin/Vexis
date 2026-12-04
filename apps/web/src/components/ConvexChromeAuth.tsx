"use client";

import { useEffect, type MutableRefObject } from "react";
import { useAuthActions } from "@convex-dev/auth/react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  authSessionFromConvexProfile,
  mapConvexProfile,
  type AuthSession,
  type ConvexPublicProfile,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";

/**
 * SiteChrome Convex session + sign-out wiring.
 * Mount only under ConvexAuthProvider.
 */
export default function ConvexChromeAuth({
  onSession,
  signOutRef,
}: {
  onSession: (session: AuthSession | null, ready: boolean) => void;
  signOutRef: MutableRefObject<(() => Promise<void>) | null>;
}) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const { signOut } = useAuthActions();
  const setStatus = useMutation(api.profiles.setStatus);
  const me = useQuery(
    api.profiles.getMyProfile,
    isAuthenticated ? {} : "skip",
  );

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
      onSession(null, false);
      return;
    }
    if (!isAuthenticated) {
      onSession(null, true);
      return;
    }
    if (me === undefined) {
      onSession(null, false);
      return;
    }
    if (!me) {
      onSession(null, true);
      return;
    }
    onSession(
      authSessionFromConvexProfile(
        mapConvexProfile(me as ConvexPublicProfile),
      ),
      true,
    );
  }, [isAuthenticated, isLoading, me, onSession]);

  return null;
}
