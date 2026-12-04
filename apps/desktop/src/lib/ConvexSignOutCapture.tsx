import { useEffect, type MutableRefObject } from "react";
import { useAuthActions } from "@convex-dev/auth/react";

/**
 * Expose Convex Auth `signOut` to App without calling the hook conditionally.
 * Only mount under ConvexAuthProvider (ConvexProviders when configured).
 */
export default function ConvexSignOutCapture({
  signOutRef,
}: {
  signOutRef: MutableRefObject<(() => Promise<void>) | null>;
}) {
  const { signOut } = useAuthActions();

  useEffect(() => {
    signOutRef.current = async () => {
      await signOut();
    };
    return () => {
      signOutRef.current = null;
    };
  }, [signOut, signOutRef]);

  return null;
}
