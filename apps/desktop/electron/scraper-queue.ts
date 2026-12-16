import { BrowserWindow } from "electron";
import { collapseLibraryMultiFileSets } from "@retro-gaming/shared/roms/libraryDisplay";
import { isRaVirtualGameId } from "@retro-gaming/shared/roms/raVirtualGameId";
import {
  enrichGameMedia,
  loadLibrary,
  normalizeLibraryGameRef,
  peekLibrary,
  resolveLibraryGame,
  type LibraryGameRef,
  type LocalGame,
} from "./library";
import { libraryScrapeKeeperIds } from "./library-scrape-keepers";
import { needsPublicBanner } from "./scraper-banner-need";
import { libraryUiChanged } from "./scraper-ui-changed";

export { libraryScrapeKeeperIds } from "./library-scrape-keepers";

type QueueItem = {
  gameId: string;
  ref: LibraryGameRef;
  attempts: number;
  /** Cold-only retries (screenshots/md5/synopsis) use a longer ladder. */
  cold?: boolean;
};

const MAX_ATTEMPTS = 3;
const BASE_DELAY_MS = 400;
/** Hot path: cover / banner / RA — keep responsive. */
const RETRY_MS = [2_000, 8_000, 30_000];
/**
 * Cold path: screenshots / md5 / studio copy after shelf art looks done.
 * Prior 2s/8s/30s ladder re-hit enrich around ~1 min and broadcast UI patches
 * that remounted Library/Home blur covers (0.2.57 black-screen window).
 */
const COLD_RETRY_MS = [60_000, 120_000, 180_000];

let queue: QueueItem[] = [];
let inflight = false;
let timer: ReturnType<typeof setTimeout> | null = null;
const pending = new Set<string>();

function broadcastLibraryUpdate(game: LocalGame): void {
  for (const win of BrowserWindow.getAllWindows()) {
    try {
      win.webContents.send("library:game-updated", game);
    } catch {
      // ignore
    }
  }
}

function schedule(delayMs: number): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void pump();
  }, delayMs);
}

function shotCount(g: LocalGame): number {
  return Array.isArray(g.screenshotUrls)
    ? g.screenshotUrls.filter((u) => typeof u === "string" && u.trim()).length
    : 0;
}

function hasHttpsCover(g: LocalGame): boolean {
  return (
    typeof g.coverRemoteUrl === "string" &&
    /^https?:\/\//i.test(g.coverRemoteUrl.trim())
  );
}

/** Desktop paint gap — local *-art:// / file is enough (prefer-local display). */
function needsLocalCover(g: LocalGame): boolean {
  if (g.customCoverOverride) return false;
  const local = (g.coverArtUrl || "").trim();
  if (!local) return true;
  // https parked in coverArtUrl still counts as "has art" for hot path.
  return false;
}

/** Shelf-visible / play-critical gaps — retry on the hot ladder. */
function stillNeedsHotScrape(g: LocalGame): boolean {
  return (
    needsLocalCover(g) ||
    needsPublicBanner(g) ||
    g.raGameId == null ||
    // Connect virtual ids (untested/incompatible hash) → empty medal set.
    (typeof g.raGameId === "number" && isRaVirtualGameId(g.raGameId))
  );
}

/** Details-only gaps — demoted retries; do not pace the ~1 min UI wave.
 *  Missing https coverRemote (when local disk art already exists) is cold —
 *  large libraries used to hot-retry forever for web sync and thrash main. */
function stillNeedsColdScrape(g: LocalGame): boolean {
  return (
    (!g.customCoverOverride && !hasHttpsCover(g)) ||
    !g.contentMd5 ||
    (!g.developer && !g.publisher && !g.description) ||
    // Game Details aims for ≥3 shots; one RA frame is still "pending".
    shotCount(g) < 3
  );
}

function stillNeedsScrape(g: LocalGame): boolean {
  return stillNeedsHotScrape(g) || stillNeedsColdScrape(g);
}

async function pump(): Promise<void> {
  if (inflight) return;
  const next = queue.shift();
  if (!next) return;
  inflight = true;
  pending.delete(next.gameId);
  try {
    const before = resolveLibraryGame(next.ref);
    const updated = await enrichGameMedia(next.ref);
    if (updated) {
      if (libraryUiChanged(before, updated)) broadcastLibraryUpdate(updated);

      if (stillNeedsHotScrape(updated) && next.attempts + 1 < MAX_ATTEMPTS) {
        const delay = RETRY_MS[Math.min(next.attempts, RETRY_MS.length - 1)]!;
        enqueue(next.ref, next.attempts + 1, delay, false);
      } else if (
        stillNeedsColdScrape(updated) &&
        next.attempts + 1 < MAX_ATTEMPTS
      ) {
        const delay =
          COLD_RETRY_MS[Math.min(next.attempts, COLD_RETRY_MS.length - 1)]!;
        enqueue(next.ref, next.attempts + 1, delay, true);
      }
    } else if (next.attempts + 1 < MAX_ATTEMPTS) {
      const delay = (next.cold ? COLD_RETRY_MS : RETRY_MS)[
        Math.min(next.attempts, (next.cold ? COLD_RETRY_MS : RETRY_MS).length - 1)
      ]!;
      enqueue(next.ref, next.attempts + 1, delay, next.cold);
    }
  } catch {
    if (next.attempts + 1 < MAX_ATTEMPTS) {
      const delay = (next.cold ? COLD_RETRY_MS : RETRY_MS)[
        Math.min(next.attempts, (next.cold ? COLD_RETRY_MS : RETRY_MS).length - 1)
      ]!;
      enqueue(next.ref, next.attempts + 1, delay, next.cold);
    }
  } finally {
    inflight = false;
    if (queue.length > 0) schedule(BASE_DELAY_MS);
  }
}

/**
 * Quiet background scrape. Dedupes by game id; soft-retries on miss/failure.
 * No modals — renderer listens for `library:game-updated`.
 */
export function enqueueGameScrape(
  gameRef: string | LibraryGameRef,
  attempts = 0,
  delayMs = BASE_DELAY_MS,
): void {
  enqueue(gameRef, attempts, delayMs, false);
}

function enqueue(
  gameRef: string | LibraryGameRef,
  attempts: number,
  delayMs: number,
  cold = false,
): void {
  const ref = normalizeLibraryGameRef(gameRef);
  const key =
    (ref.id || "").trim() ||
    (ref.filePath || "").trim() ||
    (ref.contentSha1 || "").trim();
  if (!key) return;
  // Drop collapsed junk (Track 02+ when a cue/Track 01 keeper exists).
  // Retries (attempts > 0) stay queued for keepers already admitted.
  if (attempts === 0) {
    // peekLibrary — avoid sync full JSON read per first enqueue (×48–128).
    const shelf = peekLibrary();
    const resolved = resolveLibraryGame(ref);
    if (resolved) {
      const keepers = libraryScrapeKeeperIds(shelf);
      if (!keepers.has(resolved.id)) return;
    }
  }
  if (pending.has(key) && attempts === 0) return;
  if (attempts === 0) pending.add(key);
  queue.push({ gameId: key, ref, attempts, cold });
  schedule(delayMs);
}

/** Enqueue collapsed-shelf keepers still missing cover / banner / RA id. */
export function enqueueMissingScrapes(limit = 64): void {
  const games = collapseLibraryMultiFileSets(peekLibrary());
  let n = 0;
  for (const g of games) {
    if (n >= limit) break;
    if (!stillNeedsScrape(g)) continue;
    enqueueGameScrape({
      id: g.id,
      filePath: g.filePath,
      contentSha1: g.contentSha1,
      contentCrc32: g.contentCrc32,
      contentMd5: g.contentMd5,
      consoleSystem: g.consoleSystem,
      title: g.title,
    });
    n += 1;
  }
}

export function enqueueMany(gameRefs: Array<string | LibraryGameRef>): void {
  for (const ref of gameRefs) enqueueGameScrape(ref);
}

/** Drop queued scrapes after Advanced → Remove so heal cannot resurrect. */
export function cancelScrapesForGameIds(gameIds: readonly string[]): void {
  const drop = new Set(
    gameIds.map((id) => String(id || "").trim()).filter(Boolean),
  );
  if (drop.size === 0) return;
  queue = queue.filter((item) => !drop.has(item.gameId));
  for (const id of drop) pending.delete(id);
}
