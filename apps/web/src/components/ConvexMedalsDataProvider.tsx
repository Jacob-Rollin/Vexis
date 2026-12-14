"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useConvexAuth, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../../../convex/_generated/api";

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
 * One layout-level subscription for catalog + my medals + trophies.
 * Profile + Medals hub consume via context so route remounts don't churn
 * identical Convex subscriptions (awards/import paths stay live).
 */
export function ConvexMedalsDataProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useConvexAuth();
  const catalog = useQuery(
    api.medals.listCatalog,
    isAuthenticated ? {} : "skip",
  );
  const mine = useQuery(api.medals.listMine, isAuthenticated ? {} : "skip");
  const trophies = useQuery(
    api.medals.listMyTrophies,
    isAuthenticated ? {} : "skip",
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
