# ROM metadata (hash + sidecar)

ROMs almost never embed developer / year / synopsis. Vexis matches **content hashes** and optional **sidecar text** beside the file.

## Sources (best-effort, offline-safe)

| Priority | Source | Notes |
|----------|--------|--------|
| 1 | Sidecar `.nfo` / `.txt` | Same basename as the ROM, or `game.nfo` / `metadata.txt` in the folder |
| 2 | Local hash index | `%APPDATA%/Vexis/metadata/hash-index.json` (userData) — OpenVGDB / libretro DAT–shaped |
| 3 | Stub | Empty bundled index — no network required |

Cover art remains separate (sidecar image → libretro Named_Boxarts → Set cover).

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

CRC32 is preferred (No-Intro / Redump / libretro DAT). SHA-1 is a fallback.

## Sidecar `.nfo` / `.txt`

Key/value lines (`Developer: …`, `Year=1998`, `Synopsis: …`) or a freeform paragraph used as description.

## UI

Game detail shows title, Play, and metadata fields when present. Path / CRC / SHA-1 live under **Advanced**.
