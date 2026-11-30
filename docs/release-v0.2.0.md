# Cutting GitHub Release `v0.2.0`

> Superseded by [`release-v0.2.1.md`](./release-v0.2.1.md) for current dogfood.

Desktop version is `0.2.0` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

Installed **v0.1.0** NSIS builds will quiet-check this feed and prompt Update when assets are published.

**Preferred workflow:** merge the PR → build on Windows → `gh release create` (do **not** merge without Jacob).

## What’s in 0.2.0

- Fullscreen-on-launch fixed (show window first, then `setFullScreen`; constructor hint + retries)
- First-run setup wizard: detect/browse RetroArch, cores blurb, official download link, ROM folder, optional avatar
- Settings: Display / Emulator (Browse + detect + Clear setup) / Library / Controllers
- Controllers screen: Gamepad API detection + live input + default UI mapping
- Play requires emulator path; Now Playing chrome + Appwrite `in_game` presence
- Website Download CTA → `Vexis-0.2.0-win-x64.exe`

## Build artifacts (Windows preferred)

```bash
pnpm install
pnpm dist:desktop
```

Outputs under `apps/desktop/release/`:

| File | Role |
|------|------|
| `Vexis-0.2.0-win-x64.exe` | NSIS installer — **use this** for dogfood + auto-update |
| `Vexis-0.2.0-portable.exe` | Sideload only (no updater path) |
| `latest.yml` | electron-updater feed |
| `*.blockmap` | differential updates |

Linux CI can build with Wine; prefer a Windows machine for the signed-feeling dogfood binary.

## Create the Release (after merge)

```bash
gh release create v0.2.0 \
  apps/desktop/release/Vexis-0.2.0-win-x64.exe \
  apps/desktop/release/Vexis-0.2.0-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  --title "Vexis v0.2.0" \
  --notes "First-run setup wizard, fullscreen-on-launch fix, RetroArch path discoverability, controllers screen, Now Playing presence. BYO files only — no ROMs/BIOS bundled."
```

Also upload the portable exe if you want it listed. Tag **`v0.2.0`** must match `package.json` version for electron-updater.

## Jacob install / update steps

### Fresh install
1. After release exists: https://github.com/Jacob-Rollin/vexis/releases/tag/v0.2.0
2. Download **`Vexis-0.2.0-win-x64.exe`** (NSIS — not portable).
3. Run installer (unsigned → SmartScreen → More info → Run anyway).
4. Launch Vexis — expect **fullscreen** by default (F11 / Esc).
5. Complete the **setup wizard** (RetroArch path + ROM folder).
6. Library → pick a game → **Play** → RetroArch should open; Vexis shows **Now Playing**.

### From installed v0.1.0
1. Launch Vexis 0.1.0 after `v0.2.0` release assets are live.
2. Accept the **Update** prompt (or download NSIS from the site / Releases).
3. After update: Settings → Display should show fullscreen-on-launch; if setup was empty, wizard appears.

## Website CTA

Companion web Download links to:

`https://github.com/Jacob-Rollin/vexis/releases/download/v0.2.0/Vexis-0.2.0-win-x64.exe`

Cloudflare must rebuild `apps/web` after merge so the CTA is live.

## End-to-end dogfood checklist

1. Fullscreen on cold launch (default on)
2. Wizard: detect or Browse → `retroarch.exe`
3. Cores explanation screen (install cores inside RetroArch)
4. Scan ROM folder → titles in Library
5. Optional avatar
6. Play launches emulator with configured args
7. Now Playing bar + top presence chip; Clear presence → online
8. Settings → Emulator Browse / Download RetroArch / Clear setup
9. Controllers rail: pad detection + live button highlight
10. Friends rail / Account / Chat still reachable

## Gaps (known)

- No true in-emulator HUD overlay (OS window focus is RetroArch) — Now Playing is Vexis chrome when you Alt-Tab back
- Core selection UI is args-based, not a core picker
- Controller remapping is display-only for console UI; deep remaps stay in RetroArch
- Windows NSIS build should be produced on Windows for Jacob dogfood; Linux agent may not produce a runnable `.exe` without Wine
