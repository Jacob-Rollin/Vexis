import { BrowserWindow } from "electron";
import {
  enrichGameMedia,
  loadLibrary,
  type LocalGame,
} from "./library";

type QueueItem = {
  gameId: string;
  attempts: number;
};

const MAX_ATTEMPTS = 3;
const BASE_DELAY_MS = 400;
const RETRY_MS = [2_000, 8_000, 30_000];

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

async function pump(): Promise<void> {
  if (inflight) return;
  const next = queue.shift();
  if (!next) return;
  inflight = true;
  pending.delete(next.gameId);
  try {
    const before = loadLibrary().find((g) => g.id === next.gameId) ?? null;
    const updated = await enrichGameMedia(next.gameId);
    if (updated) {
      const changed =
        !before ||
        before.coverArtUrl !== updated.coverArtUrl ||
        before.coverRemoteUrl !== updated.coverRemoteUrl ||
        before.bannerArtUrl !== updated.bannerArtUrl ||
        before.bannerRemoteUrl !== updated.bannerRemoteUrl ||
        before.titleScreenUrl !== updated.titleScreenUrl ||
        before.raGameId !== updated.raGameId ||
        before.title !== updated.title ||
        before.developer !== updated.developer ||
        before.publisher !== updated.publisher ||
        before.genre !== updated.genre ||
        before.year !== updated.year ||
        before.description !== updated.description ||
        before.customCoverOverride !== updated.customCoverOverride ||
        (before.screenshotUrls?.join("|") || "") !==
          (updated.screenshotUrls?.join("|") || "");
      if (changed) broadcastLibraryUpdate(updated);
    } else if (next.attempts + 1 < MAX_ATTEMPTS) {
      const delay = RETRY_MS[Math.min(next.attempts, RETRY_MS.length - 1)]!;
      enqueue(next.gameId, next.attempts + 1, delay);
    }
  } catch {
    if (next.attempts + 1 < MAX_ATTEMPTS) {
      const delay = RETRY_MS[Math.min(next.attempts, RETRY_MS.length - 1)]!;
      enqueue(next.gameId, next.attempts + 1, delay);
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
  gameId: string,
  attempts = 0,
  delayMs = BASE_DELAY_MS,
): void {
  enqueue(gameId, attempts, delayMs);
}

function enqueue(gameId: string, attempts: number, delayMs: number): void {
  if (!gameId) return;
  if (pending.has(gameId) && attempts === 0) return;
  if (attempts === 0) pending.add(gameId);
  queue.push({ gameId, attempts });
  schedule(delayMs);
}

/** Enqueue every library entry still missing cover / banner / RA id. */
export function enqueueMissingScrapes(limit = 64): void {
  const games = loadLibrary();
  let n = 0;
  for (const g of games) {
    if (n >= limit) break;
    const publicCover =
      typeof g.coverRemoteUrl === "string" &&
      /^https?:\/\//i.test(g.coverRemoteUrl.trim());
    const publicBanner =
      typeof g.bannerRemoteUrl === "string" &&
      /^https?:\/\//i.test(g.bannerRemoteUrl.trim());
    const needsCover = g.customCoverOverride
      ? false
      : !g.coverArtUrl || !publicCover;
    const shotCount = Array.isArray(g.screenshotUrls)
      ? g.screenshotUrls.filter((u) => typeof u === "string" && u.trim()).length
      : 0;
    const needs =
      needsCover ||
      !g.bannerArtUrl ||
      !publicBanner ||
      g.raGameId == null ||
      !g.contentMd5 ||
      (!g.developer && !g.publisher && !g.description) ||
      shotCount < 1;
    if (!needs) continue;
    enqueueGameScrape(g.id);
    n += 1;
  }
}

export function enqueueMany(gameIds: string[]): void {
  for (const id of gameIds) enqueueGameScrape(id);
}
