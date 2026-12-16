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
 * Shell-level own medals + catalog. Safe vs friendships.listMine: no peer
 * profile joins, so heartbeats do not re-run these. Gate `enabled` to
 * Account / Friend Profile only — listCatalog can take(2000) and must not
 * stay hot on keep-alive Home/Library. MedalRuntime awards do not read this.
 */
export function ConvexMedalsDataProvider({
  children,
  enabled,
}: {
  children: ReactNode;
  enabled: boolean;
}) {
  const { isAuthenticated } = useConvexAuth();
  const live = enabled && isAuthenticated;
  const catalog = useQuery(api.medals.listCatalog, live ? {} : "skip");
  const mine = useQuery(api.medals.listMine, live ? {} : "skip");
  const trophies = useQuery(api.medals.listMyTrophies, live ? {} : "skip");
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
