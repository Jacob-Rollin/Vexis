"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useConvexAuth, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../../../convex/_generated/api";
import { medalsPathNeedsLiveData } from "../lib/medalsPathNeedsLiveData";

export { medalsPathNeedsLiveData } from "../lib/medalsPathNeedsLiveData";

type Catalog = FunctionReturnType<typeof api.medals.listCatalog>;
type Mine = FunctionReturnType<typeof api.medals.listMine>;
type Trophies = FunctionReturnType<typeof api.medals.listMyTrophies>;

type MedalsData = {
  catalog: Catalog | undefined;
  mine: Mine | undefined;
  trophies: Trophies | undefined;
};

const ConvexMedalsDataContext = createContext<MedalsData>({
  catalog: undefined,
  mine: undefined,
  trophies: undefined,
});

/**
 * Layout-level catalog + my medals + trophies, gated to Profile / Medals
 * routes so Messages / Home / Multiplayer do not keep listCatalog hot.
 * Profile + Medals hub share one sub while those paths are mounted.
 */
export function ConvexMedalsDataProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useConvexAuth();
  const pathname = usePathname();
  const live = isAuthenticated && medalsPathNeedsLiveData(pathname);
  const catalog = useQuery(api.medals.listCatalog, live ? {} : "skip");
  const mine = useQuery(api.medals.listMine, live ? {} : "skip");
  const trophies = useQuery(
    api.medals.listMyTrophies,
    live ? {} : "skip",
  );
  const value = useMemo(
    () => ({ catalog, mine, trophies }),
    [catalog, mine, trophies],
  );
  return (
    <ConvexMedalsDataContext.Provider value={value}>
      {children}
    </ConvexMedalsDataContext.Provider>
  );
}

export function useConvexMedalsData(): MedalsData {
  return useContext(ConvexMedalsDataContext);
}
