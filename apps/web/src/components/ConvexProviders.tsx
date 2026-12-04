"use client";

import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { api } from "../../../../convex/_generated/api";
import { getConvexReactClient } from "../lib/convex-client";
import { isConvexConfigured } from "@retro-gaming/shared";
import ConvexCompanionPresence from "./ConvexCompanionPresence";

/**
 * Wraps the tree in Convex Auth when `NEXT_PUBLIC_DATA_BACKEND=convex`
 * and a deployment URL is set. Otherwise a passthrough.
 */
export default function ConvexProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!isConvexConfigured()) {
    return <>{children}</>;
  }
  const client = getConvexReactClient();
  if (!client) {
    return <>{children}</>;
  }
  return (
    <ConvexAuthProvider
      client={client}
      api={{
        refreshSession: api.auth.refreshSession,
        signOut: api.auth.signOut,
        isAuthenticated: api.auth.isAuthenticated,
      }}
    >
      <ConvexCompanionPresence />
      {children}
    </ConvexAuthProvider>
  );
}
