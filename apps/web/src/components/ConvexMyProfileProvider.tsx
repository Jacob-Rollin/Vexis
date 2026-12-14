"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useConvexAuth, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../../../convex/_generated/api";

type MyProfileDoc = FunctionReturnType<typeof api.profiles.getMyProfile>;

type MyProfileValue = {
  isLoading: boolean;
  isAuthenticated: boolean;
  /** getMyProfile row (undefined = loading/skip, null = missing). */
  me: MyProfileDoc | undefined;
};

const ConvexMyProfileContext = createContext<MyProfileValue>({
  isLoading: true,
  isAuthenticated: false,
  me: undefined,
});

/**
 * Single layout-level `profiles.getMyProfile` subscription for the companion.
 * SiteChrome / hubs / ProfileView consume via context — no N identical subs.
 */
export function ConvexMyProfileProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const me = useQuery(
    api.profiles.getMyProfile,
    isAuthenticated ? {} : "skip",
  );
  const value = useMemo(
    () => ({ isLoading, isAuthenticated, me }),
    [isLoading, isAuthenticated, me],
  );
  return (
    <ConvexMyProfileContext.Provider value={value}>
      {children}
    </ConvexMyProfileContext.Provider>
  );
}

export function useConvexMyProfile(): MyProfileValue {
  return useContext(ConvexMyProfileContext);
}
