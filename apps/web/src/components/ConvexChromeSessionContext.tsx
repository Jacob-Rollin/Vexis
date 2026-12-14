"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { AuthSession } from "@retro-gaming/shared";

type ChromeSessionValue = {
  session: AuthSession | null;
  ready: boolean;
};

const ConvexChromeSessionContext = createContext<ChromeSessionValue>({
  session: null,
  ready: false,
});

/** SiteChrome owns getMyProfile — hubs read session here (no second sub). */
export function ConvexChromeSessionProvider({
  value,
  children,
}: {
  value: ChromeSessionValue;
  children: ReactNode;
}) {
  return (
    <ConvexChromeSessionContext.Provider value={value}>
      {children}
    </ConvexChromeSessionContext.Provider>
  );
}

export function useConvexChromeSession(): ChromeSessionValue {
  return useContext(ConvexChromeSessionContext);
}
