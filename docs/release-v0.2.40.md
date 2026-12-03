# Cutting GitHub Release `v0.2.40`

Desktop version is `0.2.40` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.40:** Ship Jacob’s dogfood polish batch (#184) — Account Status pad, Guide, medals/RA, Library scroll, Profile OSK/Avatar, Store install-only catalog + rotating featured, Home pill nav / SGDB heroes / 10s toasts.

## What’s in 0.2.40

1. **Account Status focus trap** — Opening Status snaps pad focus to Online/Away/Offline until A selects or B closes.
2. **Guide pad / taskbar** — Soft shell reclaim from Home without AOT thrash; Gamepad wake on focus restore.
3. **Game Details medals ring + RA/VX sync** — Unclipped medal focus ring; RetroAchievements hardcore unlocks inject `cheevos_*` and sync via `awardMedal` (`ra-{id}` upsert).
4. **Library bottom scroll** — Last-row cover focus scrolls fully into view (scrollport + deeper bottom inset).
5. **Edit Profile OSK / size** — 450ms A/B arm so residual confirm does not auto-close; OSK sizing polish.
6. **Avatar picker stay-open** — Change Avatar no longer auto-dismisses on residual A/B.
7. **Store in-app install** — A → `store:install-game` with progress bar + “Installed — now in Library” toast; official covers; Anguna `direct_rom`.
8. **Store catalog** — Dropped Tobu Tobu Girl Deluxe + 2048 Advance (itch-only). **16** Phase-1 direct-install homebrew (NES/GB/GBC/GBA). Rotating featured hero; 5/6-col **3:4** box-art cards (blur + contain, console pill, FREE / Installed ✓, title + creator); player-friendly meta; license as subtle badge only.
9. **Home polish** — Oval glass primary tabs (LB/RB); On This Day removed (toast corner clear); SteamGridDB widescreen heroes with cover-glow fallback; larger carousels; unclipped focus rings; live/medal toasts ~10s.

### Ops note

**Redeploy Appwrite Function `awardMedal`** if not already live — RA hardcore → medal upserts need the updated Function.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.40-win-x64.exe` | NSIS installer |
| `Vexis-0.2.40-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.40 \
  apps/desktop/release/Vexis-0.2.40-win-x64.exe \
  apps/desktop/release/Vexis-0.2.40-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.40-portable.exe \
  --title "Vexis v0.2.40" \
  --notes-file docs/release-v0.2.40.md
```

Tag **`v0.2.40`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.39:** launch → Update toast (or System → About → Check for updates) → install 0.2.40.
2. Prefer NSIS over portable.
3. Home → pill nav + SGDB/cover-glow hero; Store → Install-only tiles + rotating featured.
4. Link RA → play allowlisted title → hardcore unlock should toast + medal (after Function redeploy).
5. Account Status pad trap; Guide from Home; Library bottom-row focus; Edit Profile OSK / Avatar stay open.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.40/Vexis-0.2.40-win-x64.exe`
