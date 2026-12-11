/**
 * Phase 1 Vexis Store — download verified redistributable homebrew into
 * Documents/Vexis Games, unzip when needed, drop license notices, register
 * in the local library. Never downloads copyrighted commercial ROMs.
 */

import { app, net } from "electron";
import fs from "node:fs";
import path from "node:path";
import { cleanRomTitle } from "@retro-gaming/shared/roms/cleanTitle";
import { httpsArtUrl } from "@retro-gaming/shared/roms/gameMetadata";
import {
  addRomFiles,
  loadLibrary,
  patchGameMeta,
  type LocalGame,
} from "./library";
import { clearExcludedPaths } from "./library-exclusions";
import { loadSettings, saveSettings } from "./settings";
import { syncLibraryFolderWatches } from "./folder-watch";
import { enqueueMany } from "./scraper-queue";
import {
  extractRomFromZip,
  isAllowedStoreDownloadUrl,
} from "./store-zip";

export { extractRomFromZip, isAllowedStoreDownloadUrl } from "./store-zip";

export type StoreDownloadKind =
  | "github_release"
  | "direct_zip"
  | "direct_rom"
  | "itch_click"
  | "build_from_source";

export type StoreCatalogEntry = {
  id: string;
  title: string;
  console: string;
  developer: string;
  publisher?: string;
  license: string;
  licenseUrl?: string | null;
  attribution?: string | null;
  attributionUrl?: string | null;
  projectUrl?: string | null;
  itchUrl?: string | null;
  downloadUrl: string | null;
  downloadKind: StoreDownloadKind;
  downloadNote?: string | null;
  romFilename: string;
  extractRomPath?: string | null;
  sourceUrl?: string | null;
  redistributionAllowed: boolean;
  requiresAccompanyingNotice?: boolean;
  accompanyingNotice?: string | null;
  coverUrl?: string | null;
  coverAttribution?: string | null;
  bannerUrl?: string | null;
  featured?: boolean;
  blurb?: string | null;
  confidence: string;
  phase: number;
};

export type StoreCatalog = {
  version: number;
  phase: number;
  updatedAt?: string;
  disclaimer?: string;
  games: StoreCatalogEntry[];
};

export type StoreInstallProgress = {
  catalogId: string;
  phase: "downloading" | "extracting" | "registering" | "ready" | "error";
  percent?: number;
  message: string;
};

export type StoreInstallResult =
  | {
      ok: true;
      game: LocalGame;
      games: LocalGame[];
      romPath: string;
      message: string;
    }
  | {
      ok: false;
      itchOnly?: boolean;
      itchUrl?: string | null;
      message: string;
    };

type ProgressHandler = (payload: StoreInstallProgress) => void;

let progressHandler: ProgressHandler | null = null;

export function setStoreInstallProgressHandler(
  handler: ProgressHandler | null,
): void {
  progressHandler = handler;
}

function emit(payload: StoreInstallProgress): void {
  progressHandler?.(payload);
}

/** Documents/Vexis Games — store installs land here and become a watched folder. */
export function vexisGamesDirectory(): string {
  return path.join(app.getPath("documents"), "Vexis Games");
}

export function ensureVexisGamesFolderWatched(): string {
  const dir = vexisGamesDirectory();
  fs.mkdirSync(dir, { recursive: true });
  const settings = loadSettings();
  const abs = path.resolve(dir);
  if (!settings.libraryFolders.includes(abs)) {
    saveSettings({
      libraryFolders: [...settings.libraryFolders, abs],
    });
    try {
      syncLibraryFolderWatches();
    } catch {
      /* watch sync best-effort */
    }
  }
  return abs;
}

const ANGUNA_NOTICE = `Anguna Version 0.95
Nathan Tolbert (gauauu), 2008
nathantolbert@gmail.com

-------------------------------------

Controls:

A - Attack
B - 2nd Item
Start - pause/subscreen
Select - save menu
L/R - switch 2nd item (if you have one)
L/R from subscreen - view enemy stats

Secrets can be found by killing all enemies in rooms, or by walking through certain walls.

For help getting started, tips, and more information, see
http://www.tolberts.net/anguna


--------------------------------------

Credits

Programming and Game Design:
	Nathan Tolbert (gauauu) 		http://www.tolberts.net

Artwork:
	Chris Hidenbrand (Daydream)		http://spriteattack.cator.de/


Music:
	Jessie Tracer (Electric Keet)
	Fred Scalliet (Magic Fred /TFL-TDV) 	http://fred.dsimprove.be/index2.php

Audio Engine:
	Pimpmobile by Kusma			http://pimpmobile.sourceforge.net/

Special Thanks to:

	Refmap project (see below)	http://www.tekepon.net/fsm
		Additional art

	Jasper Vijn (Cearn) 	 	http://www.coronac.com
		Usenti, Tonc,
		Code samples, and more

	Dave Murphy (wintermute) 	http://www.devkitpro.org
		Devkitpro

	Josh Wankel, Elijah Gioja, Jong Lee, Dennis Tseng, Irashtar, 
	Eric Chiz, Max Neweklowsky, Stevan Baird, Eric Wells, 
	Alphanoob, another world, Jeremy Gunkel, John Seabaugh, Spiridow

		Thanks for playtesting & feedback!


--------------------------------------
	

Distributing Anguna	

Anguna may be distributed freely in binary form, as long as the text of this file is made available with it.


Graphics, music, and other resources may not be used in outside projects without permission, 
with the exception of:

REFMAP graphics:
	"Some of graphic data in this software are free game resources distributed by REFMAP
	(http://www.tekepon.net/fsm).
	You must not use the graphic data which is in this software, for the purpose except 	
	playing this game. When you want to get these resources, go to the website above."

Magic Fred's music:
	Hurtless by Magic Fred is available under a fairly open non-commerical license.  
	See his website for more details.


---------------------------------------

Changes:
0.95
-fixed viewing map in caves would lock up game
0.94
-fixed room in prison dungeon where you could walk off the top of the screen using boots
-fixed issue with exiting overworld areas diagonally didn't transition to next area
-removed tree with missing trunk from overworld
-fixed random pixel palette swapping in main menu when you toggle between new game/continue
-added collision at south end of large river, to avoid walking off edge of world
-enemy database now clears when new game selected
0.93
-Subscreen/map/enemy database shows last one shown, not always item subscreen
-Desert dungeon willow-o-wisp not always stuck in wall
0.92
-A few water tile collision fixes
-Unlinked buggy connection between a particular life powerup and a boulder
0.91
-Fixed problem with percentage complete display
`;

function writeAccompanyingNotices(
  destDir: string,
  entry: StoreCatalogEntry,
): void {
  if (entry.id === "anguna" || entry.accompanyingNotice === "anguna.txt") {
    fs.writeFileSync(path.join(destDir, "anguna.txt"), ANGUNA_NOTICE, "utf8");
  }

  if (
    entry.id === "zooming-secretary" ||
    entry.accompanyingNotice === "ATTRIBUTION-CC-BY.txt"
  ) {
    const text = [
      "Zooming Secretary",
      "Code / design / sound: Shiru",
      "Graphics / text: PinWizz",
      "",
      "License: Creative Commons Attribution (CC BY).",
      "Redistribution and cart reproduction OK with attribution.",
      "This notice does not imply endorsement by the authors.",
      "",
      entry.attributionUrl || "https://shiru.untergrund.net/software.shtml",
      "",
    ].join("\n");
    fs.writeFileSync(
      path.join(destDir, "ATTRIBUTION-CC-BY.txt"),
      text,
      "utf8",
    );
  }

  if (entry.sourceUrl) {
    const text = [
      `${entry.title}`,
      `License: ${entry.license}`,
      "",
      "Corresponding source (GPL/AGPL offer):",
      entry.sourceUrl,
      "",
      entry.licenseUrl ? `License text: ${entry.licenseUrl}` : "",
      entry.attribution || "",
      "",
    ]
      .filter(Boolean)
      .join("\n");
    fs.writeFileSync(path.join(destDir, "SOURCE.txt"), text, "utf8");
  }

  if (entry.attribution && entry.license.includes("CC-BY")) {
    const noticeName =
      entry.accompanyingNotice && entry.accompanyingNotice !== "anguna.txt"
        ? entry.accompanyingNotice
        : "ATTRIBUTION.txt";
    if (!fs.existsSync(path.join(destDir, noticeName))) {
      fs.writeFileSync(
        path.join(destDir, noticeName),
        `${entry.attribution}\n${entry.attributionUrl || ""}\n`,
        "utf8",
      );
    }
  }
}

async function downloadBuffer(
  url: string,
  onPercent: (n: number) => void,
): Promise<Buffer> {
  const res = await net.fetch(url, {
    redirect: "follow",
    headers: { "User-Agent": "Vexis/1.0 (store; legal-homebrew-only)" },
  });
  if (!res.ok) {
    throw new Error(`Download failed (HTTP ${res.status}).`);
  }
  const total = Number(res.headers.get("content-length") || 0);
  const body = res.body;
  if (!body) {
    const buf = Buffer.from(await res.arrayBuffer());
    onPercent(100);
    return buf;
  }

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      received += value.byteLength;
      if (total > 0) {
        onPercent(Math.min(99, Math.round((received / total) * 100)));
      }
    }
  }
  onPercent(100);
  return Buffer.concat(chunks.map((c) => Buffer.from(c)));
}

function findInstalledGame(
  games: LocalGame[],
  entry: StoreCatalogEntry,
): LocalGame | null {
  const want = entry.romFilename.toLowerCase();
  const titleWant = cleanRomTitle(entry.romFilename).toLowerCase();
  const titleEntry = entry.title.toLowerCase();
  return (
    games.find((g) => path.basename(g.filePath).toLowerCase() === want) ||
    games.find(
      (g) =>
        g.title.toLowerCase() === titleWant ||
        g.title.toLowerCase() === titleEntry,
    ) ||
    null
  );
}

export function findStoreGameInLibrary(
  games: LocalGame[],
  entry: StoreCatalogEntry,
): LocalGame | null {
  return findInstalledGame(games, entry);
}

/**
 * Install one Phase 1 catalog entry. Rejects itch-only / missing URL /
 * disallowed hosts. Writes ROM + notices into Documents/Vexis Games.
 */
export async function installStoreGame(
  entry: StoreCatalogEntry,
): Promise<StoreInstallResult> {
  if (!entry.redistributionAllowed || entry.confidence !== "high") {
    return {
      ok: false,
      message: "This title is not available for 1-click install.",
    };
  }

  if (entry.downloadKind === "itch_click" || !entry.downloadUrl) {
    return {
      ok: false,
      itchOnly: true,
      itchUrl: entry.itchUrl || entry.projectUrl || null,
      message:
        entry.downloadNote ||
        "Official binary is itch-only — open itch, then place the ROM in Documents/Vexis Games.",
    };
  }

  if (!isAllowedStoreDownloadUrl(entry.downloadUrl)) {
    return {
      ok: false,
      message: "Download host is not on the Phase 1 allowlist.",
    };
  }

  const destDir = ensureVexisGamesFolderWatched();
  const romName = path.basename(entry.romFilename);
  const romDest = path.join(destDir, romName);

  try {
    emit({
      catalogId: entry.id,
      phase: "downloading",
      percent: 0,
      message: `Downloading ${entry.title}…`,
    });

    const buf = await downloadBuffer(entry.downloadUrl, (percent) => {
      emit({
        catalogId: entry.id,
        phase: "downloading",
        percent,
        message: `Downloading ${entry.title}… ${percent}%`,
      });
    });

    let romData: Buffer;
    const kind = entry.downloadKind;
    const looksZip =
      kind === "direct_zip" ||
      entry.downloadUrl.toLowerCase().endsWith(".zip") ||
      (buf.length >= 4 &&
        buf[0] === 0x50 &&
        buf[1] === 0x4b &&
        buf[2] === 0x03 &&
        buf[3] === 0x04);

    if (looksZip) {
      emit({
        catalogId: entry.id,
        phase: "extracting",
        percent: 100,
        message: `Extracting ${romName}…`,
      });
      const extracted = extractRomFromZip(
        buf,
        entry.extractRomPath,
        romName,
      );
      romData = extracted.data;
    } else {
      romData = buf;
    }

    fs.writeFileSync(romDest, romData);
    writeAccompanyingNotices(destDir, entry);

    emit({
      catalogId: entry.id,
      phase: "registering",
      percent: 100,
      message: "Adding to Library…",
    });

    // Re-install after Remove must clear the exclusion for this ROM path.
    clearExcludedPaths([romDest]);

    const beforeIds = new Set(loadLibrary().map((g) => g.id));
    const games = addRomFiles([romDest]);
    const addedIds = games.filter((g) => !beforeIds.has(g.id)).map((g) => g.id);
    if (addedIds.length > 0) enqueueMany(addedIds);

    const game =
      findInstalledGame(games, entry) ||
      games.find((g) => path.resolve(g.filePath) === path.resolve(romDest));

    if (!game) {
      throw new Error("ROM written but Library registration failed.");
    }

    const catalogCover = httpsArtUrl(entry.coverUrl);
    const patched =
      patchGameMeta(game.id, {
        title: entry.title,
        developer: entry.developer,
        publisher: entry.publisher ?? entry.developer,
        metadataSource: "vexis-store",
        ...(catalogCover && !game.customCoverOverride
          ? {
              coverArtUrl: catalogCover,
              coverRemoteUrl: catalogCover,
            }
          : {}),
      }) || game;

    const finalGames = loadLibrary();
    const finalGame =
      findInstalledGame(finalGames, entry) ||
      finalGames.find((g) => g.id === patched.id) ||
      patched;

    emit({
      catalogId: entry.id,
      phase: "ready",
      percent: 100,
      message: `${entry.title} installed`,
    });

    return {
      ok: true,
      game: finalGame,
      games: finalGames,
      romPath: romDest,
      message: `${entry.title} installed`,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Store install failed.";
    emit({
      catalogId: entry.id,
      phase: "error",
      message,
    });
    return { ok: false, message };
  }
}
