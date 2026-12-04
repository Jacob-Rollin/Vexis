import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { isConvexConfigured } from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import { getConvexReactClient } from "./convex-client";

/** Desktop Convex Auth shell — no-op unless Convex backend is selected (default). */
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
      ambientSignIns={[]}
    >
      {children}
    </ConvexAuthProvider>
  );
}
