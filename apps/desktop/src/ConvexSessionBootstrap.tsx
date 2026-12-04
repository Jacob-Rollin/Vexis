import { useEffect } from "react";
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

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      onReady(null);
      return;
    }
    if (profile === undefined) return;
    if (!profile) {
      onReady(null);
      return;
    }
    onReady(
      authSessionFromConvexProfile(
        mapConvexProfile(profile as ConvexPublicProfile),
      ),
    );
  }, [isLoading, isAuthenticated, profile, onReady]);

  return null;
}
