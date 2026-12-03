/**
 * Load the bundled Phase-1 store-catalog.json from desktop public/dist.
 */

import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import {
  applyStoreCatalogCovers,
  type StoreCoverGame,
} from "./store-catalog-covers";
import type { StoreCatalogEntry } from "./store-install";

type StoreCatalogFile = {
  games?: StoreCatalogEntry[];
};

let cachedCatalog: StoreCatalogEntry[] | null = null;

function catalogCandidatePaths(): string[] {
  return [
    path.join(app.getAppPath(), "dist", "store-catalog.json"),
    path.join(app.getAppPath(), "public", "store-catalog.json"),
    path.join(__dirname, "..", "public", "store-catalog.json"),
    path.join(__dirname, "..", "dist", "store-catalog.json"),
  ];
}

export function loadBundledStoreCatalog(): StoreCatalogEntry[] {
  if (cachedCatalog) return cachedCatalog;
  for (const candidate of catalogCandidatePaths()) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const raw = fs.readFileSync(candidate, "utf8");
      const parsed = JSON.parse(raw) as StoreCatalogFile;
      if (!parsed || !Array.isArray(parsed.games)) continue;
      cachedCatalog = parsed.games.filter(
        (g) => g && typeof g.id === "string" && typeof g.title === "string",
      );
      return cachedCatalog;
    } catch {
      /* try next */
    }
  }
  cachedCatalog = [];
  return cachedCatalog;
}

/** Test helper — clear in-memory catalog cache. */
export function resetStoreCatalogCacheForTests(): void {
  cachedCatalog = null;
}

/** Persist catalog covers onto the on-disk library when anything changed. */
export function applyStoreCatalogCoversToLibrary<T extends StoreCoverGame>(
  games: T[],
  save: (games: T[]) => T[],
): T[] {
  const catalog = loadBundledStoreCatalog();
  const { games: next, changed } = applyStoreCatalogCovers(games, catalog);
  if (!changed) return games;
  return save(next);
}
