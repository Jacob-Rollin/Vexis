# Cutting GitHub Release `v0.2.2`

Desktop version is `0.2.2` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Preferred workflow:** merge PR → build on Windows → `gh release create` **after merge**.

## What’s in 0.2.2

### Play launch (CRITICAL)

**Root cause:** Default args were only `"{rom}"`. Electron `spawn`ed RetroArch with the ROM and immediately reported success (`ok: true` + Now Playing / `in_game`) without `-L <core>` and without waiting to see if the process exited. Bare `retroarch.exe <rom>` often fails silently on Windows (no core / wrong cwd). Paths with spaces were OK when quoted, but the missing core was the real failure.

**Fix:**
- Auto-resolve libretro cores next to the emulator (`cores/*.dll`) by ROM extension (e.g. melonDS / DeSmuME for `.nds`)
- Spawn with `shell: false`, `cwd` = emulator directory, argv `-L <core> <rom>`
- Wait ~1.8s; if the process exits immediately, return `ok: false` / `needsCore` and **do not** set Now Playing or presence
- `{core}` placeholder + Settings/Setup copy updated

### Account menu focus

Profile chip opened the menu but gamepad navigation was disabled while `menuOpen`, and focus targets excluded the menu — D-pad/keyboard could not move. Menu items are now focus targets (`index` mode); ArrowUp/Down + Escape work; first item focused on open.

### Cover art

- CRC32 + SHA-1 stored on scan (DAT-ready; full No-Intro/libretro DAT not shipped)
- Sidecar images beside the ROM (`Title.png`, `cover.jpg`, …) copied into local `userData/covers`
- Best-effort libretro Named_Boxarts by sanitized title
- **Set cover…** browse on game detail (always available)
- `vexis-art://` protocol for local covers

## Build artifacts (Windows preferred)

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.2-win-x64.exe` | NSIS installer |
| `Vexis-0.2.2-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

## Create the Release (after merge)

```bash
gh release create v0.2.2 \
  apps/desktop/release/Vexis-0.2.2-win-x64.exe \
  apps/desktop/release/Vexis-0.2.2-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  --title "Vexis v0.2.2" \
  --notes "Play launch fix (RetroArch -L core + early-exit), account menu pad focus, cover art Set cover / sidecar / CRC. BYO files only."
```

## Dogfood checklist (Jacob / Windows)

1. Setup → RetroArch path → install melonDS (or DeSmuME) core for DS
2. Play Mario Kart DS → RetroArch actually loads the game; Now Playing only if process stays up
3. With no DS core installed → clear error + Settings → Emulator; no false “in game”
4. Profile chip → D-pad moves Status / Profile / Settings / Sign out; B closes
5. Game detail → Set cover… picks a PNG; tile updates; CRC shown when hashed
