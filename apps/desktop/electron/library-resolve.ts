/**
 * Resolve a library row when UI ids drift from the on-disk library JSON.
 * Order: exact id → normalized filePath → basename → path-hash id →
 * content hash → cleaned title+system.
 * Pure (no Electron) so unit tests can cover rematch / stale-id cases.
 */

export type LibraryGameRef = {
  id?: string | null;
  filePath?: string | null;
  contentSha1?: string | null;
  contentCrc32?: string | null;
  contentMd5?: string | null;
  consoleSystem?: string | null;
  title?: string | null;
};

export type ResolvableGame = {
  id: string;
  title: string;
  filePath: string;
  consoleSystem: string;
  contentSha1?: string | null;
  contentCrc32?: string | null;
  contentMd5?: string | null;
};

/** Match merge / Windows case-insensitive paths. Strip \\?\ long-path prefix. */
export function normLibraryPath(filePath: string): string {
  let s = filePath.replace(/\\/g, "/").replace(/\/+$/, "");
  if (/^\/\/\?\//i.test(s)) s = s.slice(4);
  else if (/^\/\?\//i.test(s)) s = s.slice(3);
  return s.toLowerCase();
}

function basenameKey(filePath: string): string {
  const norm = normLibraryPath(filePath);
  const slash = norm.lastIndexOf("/");
  return slash >= 0 ? norm.slice(slash + 1) : norm;
}

/** Loose title key for Play fallback (dump tags / punctuation). */
export function looseTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[_]+/g, " ")
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s*\[[^\]]*\]\s*/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Accept string gameId, a ref object, or an accidental whole LocalGame from IPC.
 */
export function normalizeLibraryGameRef(
  input: string | LibraryGameRef | null | undefined,
): LibraryGameRef {
  if (input == null) return {};
  if (typeof input === "string") return { id: input };
  if (typeof input !== "object") return {};
  return {
    id: typeof input.id === "string" ? input.id : null,
    filePath: typeof input.filePath === "string" ? input.filePath : null,
    contentSha1:
      typeof input.contentSha1 === "string" ? input.contentSha1 : null,
    contentCrc32:
      typeof input.contentCrc32 === "string" ? input.contentCrc32 : null,
    contentMd5: typeof input.contentMd5 === "string" ? input.contentMd5 : null,
    consoleSystem:
      typeof input.consoleSystem === "string" ? input.consoleSystem : null,
    title: typeof input.title === "string" ? input.title : null,
  };
}

function findByContentHash<T extends ResolvableGame>(
  games: T[],
  opts: {
    sha1?: string | null;
    md5?: string | null;
    crc32?: string | null;
    consoleSystem?: string | null;
    title?: string | null;
  },
): T | null {
  const sha1 = opts.sha1?.trim().toLowerCase() || null;
  const md5 = opts.md5?.trim().toLowerCase() || null;
  const crc = opts.crc32?.trim().toLowerCase() || null;
  const system = opts.consoleSystem?.trim() || null;

  if (sha1) {
    const hit = games.find((g) => g.contentSha1?.toLowerCase() === sha1);
    if (hit) return hit;
  }
  if (md5) {
    const hit = games.find((g) => g.contentMd5?.toLowerCase() === md5);
    if (hit) return hit;
  }
  if (crc) {
    const hits = games.filter((g) => g.contentCrc32?.toLowerCase() === crc);
    if (hits.length === 1) return hits[0]!;
    if (hits.length > 1 && system) {
      const sysHit = hits.find((g) => g.consoleSystem === system);
      if (sysHit) return sysHit;
    }
    if (hits.length > 1 && opts.title?.trim()) {
      const t = opts.title.trim().toLowerCase();
      const titleHit = hits.find((g) => g.title.toLowerCase() === t);
      if (titleHit) return titleHit;
    }
  }

  if (system && opts.title?.trim()) {
    const t = opts.title.trim().toLowerCase();
    const titleHits = games.filter(
      (g) => g.consoleSystem === system && g.title.toLowerCase() === t,
    );
    if (titleHits.length === 1) return titleHits[0]!;

    const loose = looseTitleKey(opts.title);
    if (loose) {
      const looseHits = games.filter(
        (g) =>
          g.consoleSystem === system && looseTitleKey(g.title) === loose,
      );
      if (looseHits.length === 1) return looseHits[0]!;
    }
  }

  return null;
}

/**
 * Resolve against an in-memory library snapshot.
 * `pathHashId` should be sha1(absPath).slice(0,16) when the caller can compute it.
 */
export function resolveLibraryGameFrom<T extends ResolvableGame>(
  games: T[],
  ref: LibraryGameRef,
  opts?: { pathHashId?: string | null },
): T | null {
  const id = (ref.id || "").trim();
  if (id) {
    const byId = games.find((g) => g.id === id);
    if (byId) return byId;
  }

  const fp = (ref.filePath || "").trim();
  if (fp) {
    const key = normLibraryPath(fp);
    const byPath = games.find((g) => normLibraryPath(g.filePath) === key);
    if (byPath) return byPath;

    // Same dump, different folder (Downloads → extracted) — unique basename.
    const base = basenameKey(fp);
    if (base) {
      const byBase = games.filter((g) => basenameKey(g.filePath) === base);
      if (byBase.length === 1) return byBase[0]!;
    }

    const pathHash = (opts?.pathHashId || "").trim();
    if (pathHash) {
      const byPathHash = games.find((g) => g.id === pathHash);
      if (byPathHash) return byPathHash;
    }
  }

  return findByContentHash(games, {
    sha1: ref.contentSha1,
    md5: ref.contentMd5,
    crc32: ref.contentCrc32,
    consoleSystem: ref.consoleSystem,
    title: ref.title,
  });
}
