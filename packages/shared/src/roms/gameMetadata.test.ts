import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  emptyGameMetadata,
  gameMetadataQuery,
  gameMetadataUrl,
  httpsArtUrl,
  isMangledRaCoverUrl,
  isPublicHttpsUrl,
  isSteamGridDbHeroUrl,
  isWideHeroBannerRemoteUrl,
  normalizeMediaUrls,
  orderGameDetailShots,
  raMediaUrl,
} from "./gameMetadata.ts";

describe("gameMetadata helpers", () => {
  it("builds query from title + system + hashes", () => {
    const q = gameMetadataQuery({
      title: "Super Mario 64",
      system: "N64",
      extension: ".z64",
      md5: "ABC",
      raGameId: 1001,
    });
    assert.match(q, /title=Super\+Mario\+64/);
    assert.match(q, /system=N64/);
    assert.match(q, /extension=\.z64/);
    assert.match(q, /md5=abc/);
    assert.match(q, /raGameId=1001/);
  });

  it("builds absolute worker URL", () => {
    const url = gameMetadataUrl("https://vexis.example.workers.dev", {
      title: "Celeste",
    });
    assert.equal(
      url,
      "https://vexis.example.workers.dev/api/game-metadata?title=Celeste",
    );
  });

  it("emptyGameMetadata merges partials", () => {
    const m = emptyGameMetadata({ title: "X", screenshots: ["a"] });
    assert.equal(m.title, "X");
    assert.deepEqual(m.screenshots, ["a"]);
    assert.equal(m.coverUrl, null);
    assert.equal(m.enriched, false);
  });

  it("raMediaUrl heals relative RA paths", () => {
    assert.equal(
      raMediaUrl("/Images/000001.png"),
      "https://media.retroachievements.org/Images/000001.png",
    );
    assert.equal(
      raMediaUrl("Images/Title.png"),
      "https://media.retroachievements.org/Images/Title.png",
    );
    assert.equal(
      raMediaUrl("https://media.retroachievements.org/Images/x.png"),
      "https://media.retroachievements.org/Images/x.png",
    );
    assert.equal(
      raMediaUrl("https://retroachievements.org/Images/x.png"),
      "https://media.retroachievements.org/Images/x.png",
    );
    assert.equal(
      raMediaUrl("https://www.retroachievements.org/Images/y.png"),
      "https://media.retroachievements.org/Images/y.png",
    );
    assert.equal(
      raMediaUrl("//media.retroachievements.org/Images/x.png"),
      "https://media.retroachievements.org/Images/x.png",
    );
    assert.equal(raMediaUrl(""), null);
    assert.equal(raMediaUrl(null), null);
  });

  it("raMediaUrl / httpsArtUrl heal bare numeric box-art ids under /Images/", () => {
    // Dogfood: Convex stored media…/001906.png (no Images/) → browser 404 + letter tile.
    assert.equal(
      raMediaUrl("001906.png"),
      "https://media.retroachievements.org/Images/001906.png",
    );
    assert.equal(
      raMediaUrl("001906"),
      "https://media.retroachievements.org/Images/001906.png",
    );
    assert.equal(
      raMediaUrl("https://media.retroachievements.org/001906.png"),
      "https://media.retroachievements.org/Images/001906.png",
    );
    assert.equal(
      httpsArtUrl("https://media.retroachievements.org/155504.png"),
      "https://media.retroachievements.org/Images/155504.png",
    );
    assert.equal(
      httpsArtUrl("https://media.retroachievements.org/Images/000169.png"),
      "https://media.retroachievements.org/Images/000169.png",
    );
    assert.equal(
      isMangledRaCoverUrl("https://media.retroachievements.org/001906.png"),
      true,
    );
    assert.equal(
      isMangledRaCoverUrl("https://media.retroachievements.org/Images/001906.png"),
      false,
    );
    assert.equal(isMangledRaCoverUrl("001906.png"), true);
  });

  it("normalizeMediaUrls dedupes and heals", () => {
    assert.deepEqual(
      normalizeMediaUrls([
        "/Images/a.png",
        "https://media.retroachievements.org/Images/a.png",
        "https://retroachievements.org/Images/a.png",
        "https://cdn.example/shot.png",
        null,
        "",
      ]),
      [
        "https://media.retroachievements.org/Images/a.png",
        "https://cdn.example/shot.png",
      ],
    );
  });

  it("orderGameDetailShots puts Title first via hints / Named_Titles", () => {
    const ingame = "https://media.retroachievements.org/Images/ingame.png";
    const title = "https://media.retroachievements.org/Images/title.png";
    const snap =
      "https://raw.githubusercontent.com/libretro-thumbnails/Nintendo_-_Nintendo_64/master/Named_Snaps/Game%20(USA).png";
    const snapEu =
      "https://raw.githubusercontent.com/libretro-thumbnails/Nintendo_-_Nintendo_64/master/Named_Snaps/Game%20(Europe).png";
    const ordered = orderGameDetailShots(
      [ingame, title, snap, snapEu],
      [title],
      8,
    );
    assert.equal(ordered.titleUrl, title);
    assert.equal(ordered.gameplayUrl, snap);
    assert.deepEqual(ordered.feature, [title, snap]);
    assert.deepEqual(ordered.rail, [ingame]);
  });

  it("orderGameDetailShots omits TITLE when no title asset exists", () => {
    const ingame = "https://media.retroachievements.org/Images/ingame.png";
    const snap =
      "https://raw.githubusercontent.com/libretro-thumbnails/Nintendo_-_Nintendo_64/master/Named_Snaps/Game%20(USA).png";
    const sgdb =
      "https://cdn2.steamgriddb.com/hero/wide-hero.png";
    const ordered = orderGameDetailShots([ingame, snap], [sgdb], 8);
    assert.equal(ordered.titleUrl, null);
    assert.equal(ordered.gameplayUrl, snap);
    assert.deepEqual(ordered.feature, [snap]);
    assert.deepEqual(ordered.rail, [ingame]);
  });

  it("orderGameDetailShots detects Libretro Named_Titles without hints", () => {
    const namedTitle =
      "https://raw.githubusercontent.com/libretro-thumbnails/Nintendo_-_Nintendo_64/master/Named_Titles/Game%20(USA).png";
    const snap =
      "https://raw.githubusercontent.com/libretro-thumbnails/Nintendo_-_Nintendo_64/master/Named_Snaps/Game%20(USA).png";
    const ordered = orderGameDetailShots([snap, namedTitle], [], 8);
    assert.equal(ordered.titleUrl, namedTitle);
    assert.equal(ordered.gameplayUrl, snap);
    assert.deepEqual(ordered.feature, [namedTitle, snap]);
  });

  it("isSteamGridDbHeroUrl detects CDN hero paths only", () => {
    assert.equal(
      isSteamGridDbHeroUrl(
        "https://cdn2.steamgriddb.com/hero/6aed000af86a084f9cb0264161e29dd3.jpg",
      ),
      true,
    );
    assert.equal(
      isSteamGridDbHeroUrl("https://cdn2.steamgriddb.com/grid/x.png"),
      false,
    );
    assert.equal(
      isSteamGridDbHeroUrl(
        "https://raw.githubusercontent.com/libretro-thumbnails/Nintendo_-_Super_Nintendo_Entertainment_System/master/Named_Titles/Killer%20Instinct%20(USA).png",
      ),
      false,
    );
    assert.equal(isSteamGridDbHeroUrl(null), false);
  });

  it("isWideHeroBannerRemoteUrl rejects Named_Titles remotes", () => {
    assert.equal(
      isWideHeroBannerRemoteUrl(
        "https://cdn2.steamgriddb.com/hero/wide-hero.png",
      ),
      true,
    );
    assert.equal(
      isWideHeroBannerRemoteUrl(
        "https://raw.githubusercontent.com/libretro-thumbnails/Nintendo_-_Nintendo_64/master/Named_Titles/Game%20(USA).png",
      ),
      false,
    );
    assert.equal(isWideHeroBannerRemoteUrl(null), false);
  });

  it("httpsArtUrl heals RA paths and rejects local schemes", () => {
    assert.equal(
      httpsArtUrl("/Images/box.png"),
      "https://media.retroachievements.org/Images/box.png",
    );
    assert.equal(
      httpsArtUrl("https://retroachievements.org/Images/box.png"),
      "https://media.retroachievements.org/Images/box.png",
    );
    assert.equal(
      httpsArtUrl("https://cdn2.steamgriddb.com/grid/x.png"),
      "https://cdn2.steamgriddb.com/grid/x.png",
    );
    assert.equal(httpsArtUrl("vexis-art://local/abc"), null);
    assert.equal(httpsArtUrl("file:///tmp/cover.png"), null);
    assert.equal(httpsArtUrl(""), null);
    assert.equal(isPublicHttpsUrl("/Images/box.png"), true);
    assert.equal(isPublicHttpsUrl("vexis-art://local/abc"), false);
  });
});
