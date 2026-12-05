# Cutting GitHub Release `v0.2.65`

Desktop version is `0.2.65` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.65:** Dogfood polish merge (#258) — medals/banners/pad polish plus mid-play RA Worker gate (pause/Guide/focus/input).

## What’s in 0.2.65

1. **Mid-play RA poll gate** — stop `/api/ra-progress` while Guide overlay is open or RetroArch is paused; resume ~45s only when the emulator is focused with recent pad input. Post-session `fresh` once stays ungated. No Convex raSync.
2. **RA → medals** — Game Details fresh-heals hardcore after recent play so unlocks land in Convex.
3. **Home banners** — scrape re-caches local `*-art://` banners so top-right fade paint works.
4. **Linked Up / First Light** — MedalRuntime backfills Linked Up when friends ≥ 1; Locked chrome accuracy.
5. **Streaks** — desktop syncs via Convex `updateMine` with user-local calendar dates.
6. **Weekly Bounties** — removed from Profile Medals showcase (kept in Account Menu strip).
7. **Settings / pad / tiles / avatar** — Right enters Settings pane; game medal tiles show title; Edit Profile / Avatar pad scroll; Upload Custom removed; friend medals chrome cleanup.
8. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.65`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.65-win-x64.exe` | NSIS installer |
| `*-0.2.65-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.65 \
  apps/desktop/release/Vexis-0.2.65-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.65-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.65-portable.exe \  # pragma: allowlist secret
  --title "v0.2.65" \
  --notes-file docs/release-v0.2.65.md
```

Tag **`v0.2.65`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.65` win-x64 exe, or update from 0.2.64 via System → About / launch modal.
2. Mid-play: Guide open or RA paused → no Worker poll; Resume + focused play with pad → ~45s resumes; quit → one post-session fresh.
3. Link RA → hardcore unlock → medal toast + Profile Games tile with game title.
4. Home/Library ambient banners remain local-disk only.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.65/Vexis-0.2.65-win-x64.exe  # pragma: allowlist secret
