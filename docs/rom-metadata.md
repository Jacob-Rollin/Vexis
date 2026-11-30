# ROM metadata & cover art auto-scraper

ROMs almost never embed developer / year / synopsis or cover art. Vexis matches **content hashes**, optional **sidecar** files, and quietly scrapes **Libretro thumbnails** + **RetroAchievements** game ids in the background.

## Sources (best-effort, quiet)

| Priority | Source | Notes |
|----------|--------|--------|
| 1 | Sidecar image / `.nfo` / `.txt` | Same basename as the ROM, or `cover.png` / `game.nfo` in the folder |
| 2 | Libretro thumbnails (GitHub raw) | `Named_Boxarts` (library/shelf ≈ **3:4**) + `Named_Titles` (hero banner wash). Region name variants (`(USA)`, `(Europe)`, …) |
| 3 | RetroAchievements `dorequest.php?r=gameid&m=` | Soft MD5 → `ra_game_id` (whole-file hash; some systems need special RA hashes — fail soft) |
| 4 | Local hash index | `%APPDATA%/Vexis/metadata/hash-index.json` — OpenVGDB / libretro DAT–shaped |
| 5 | Stub | Empty bundled index — no network required |

## Pipeline

```
Watched ROM folder (add / change)
  → scan + CRC32 / SHA-1 / MD5
  → background queue (no modals)
  → sidecar → Libretro boxart/banner → RA id
  → local cache (vexis-art://) + remote URLs for Cloud
  → favorite / play upserts user_games (art + title)
```

Aspect ratios match existing UI: library tiles + profile shelf use **3:4** covers; game hero prefers banner/title art when present.

## Hash index shape

```json
{
  "version": 1,
  "source": "local-dat",
  "games": [
    {
      "crc32": "a1b2c3d4",
      "sha1": "optional40hex…",
      "title": "Example Game",
      "developer": "Studio",
      "publisher": "Publisher",
      "genre": "Action",
      "year": "1998",
      "description": "Short synopsis for the game hub."
    }
  ]
}
```

## UX

- Background only — soft retry on miss/offline; letter-tile / empty shelf when nothing matched.
- Manual **Set cover** still overrides.
- Path / CRC / SHA-1 / MD5 live under **Advanced** on game detail.
