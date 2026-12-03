# Cutting GitHub Release `v0.2.38`

Desktop version is `0.2.38` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.38:** Ship Jacob’s Phase A retention from PR **#163** (frames, streak, signature, 12-pool weekly bounties, SFX packs, Recently Earned toasts, On This Day).

## What’s in 0.2.38

1. **Avatar frames** — Sync-gated decorative rings around `VexisAvatar`; Edit Profile pad strip
2. **Play streak** — non-focusable `🔥 N-Day Streak` on profile HUD; local + cloud sync ≤1 write/day
3. **Signature game** — vignetted cover behind Account / profile headers
4. **Weekly bounties** — Tuesday-UTC rotating trio from a 12-medal pool; local progress; claim via `awardMedal` + `awardKey`
5. **SFX packs** — Indigo / Chiptune (Sync ≥ 2) / Off via `uiSfx`
6. **Recently Earned** — top-right translucent MedalToast FIFO with +VX pill + `medalUnlock` chime
7. **On This Day** — static hardware/launch trivia pill on Home + Setup (BYO-ROM safe)

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.38-win-x64.exe` | NSIS installer |
| `Vexis-0.2.38-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.38 \
  apps/desktop/release/Vexis-0.2.38-win-x64.exe \
  apps/desktop/release/Vexis-0.2.38-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.38-portable.exe \
  --title "Vexis v0.2.38" \
  --notes-file docs/release-v0.2.38.md
```

Tag **`v0.2.38`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.37:** launch → Update toast (or System → About → Check for updates) → install 0.2.38.
2. Prefer NSIS over portable.
3. Open Edit Profile → cycle frames; set signature game; confirm streak pill on Account.
4. Home → Weekly Bounties strip + On This Day; claim a completed bounty → Recently Earned toast.
5. Settings → Audio → swap SFX packs (Chiptune locked below Sync 2).

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.38/Vexis-0.2.38-win-x64.exe`
