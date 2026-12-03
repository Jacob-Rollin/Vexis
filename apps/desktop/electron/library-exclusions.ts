/**
 * Persist ROM paths the user removed from Library so folder refresh / watch
 * rescans do not re-add them. Explicit Add ROM / Store reinstall clears entries.
 */

import { app } from "electron";
import fs from "node:fs";
import path from "node:path";

type ExclusionFile = {
  paths: string[];
};

function exclusionsPath(): string {
  return path.join(app.getPath("userData"), "library-exclusions.json");
}

export function normalizeLibraryPath(filePath: string): string {
  return path.resolve(filePath).replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
}

export function loadExcludedPaths(): string[] {
  try {
    const raw = fs.readFileSync(exclusionsPath(), "utf8");
    const parsed = JSON.parse(raw) as Partial<ExclusionFile>;
    if (!Array.isArray(parsed.paths)) return [];
    const out: string[] = [];
    const seen = new Set<string>();
    for (const p of parsed.paths) {
      if (typeof p !== "string" || !p.trim()) continue;
      const key = normalizeLibraryPath(p);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(key);
    }
    return out;
  } catch {
    return [];
  }
}

function saveExcludedPaths(paths: string[]): void {
  const seen = new Set<string>();
  const next: string[] = [];
  for (const p of paths) {
    if (typeof p !== "string" || !p.trim()) continue;
    const key = normalizeLibraryPath(p);
    if (seen.has(key)) continue;
    seen.add(key);
    next.push(key);
  }
  fs.mkdirSync(path.dirname(exclusionsPath()), { recursive: true });
  const payload: ExclusionFile = { paths: next };
  fs.writeFileSync(exclusionsPath(), JSON.stringify(payload, null, 2), "utf8");
}

export function isPathExcluded(filePath: string): boolean {
  const key = normalizeLibraryPath(filePath);
  return loadExcludedPaths().includes(key);
}

export function excludeLibraryPath(filePath: string): string[] {
  const key = normalizeLibraryPath(filePath);
  const current = loadExcludedPaths();
  if (current.includes(key)) return current;
  const next = [...current, key];
  saveExcludedPaths(next);
  return next;
}

/** Clear exclusions so an explicit re-add / Store reinstall can register again. */
export function clearExcludedPaths(filePaths: string[]): string[] {
  if (filePaths.length === 0) return loadExcludedPaths();
  const clear = new Set(filePaths.map(normalizeLibraryPath));
  const next = loadExcludedPaths().filter((p) => !clear.has(p));
  saveExcludedPaths(next);
  return next;
}

export function excludedPathSet(): Set<string> {
  return new Set(loadExcludedPaths());
}
