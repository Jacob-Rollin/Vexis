# Cutting GitHub Release `v0.2.43`

Desktop version is `0.2.43` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.43:** Ship #193 living-room dogfood folds + #194 Appwrite Free DatabasesReads emergency cut.

## What’s in 0.2.43

1. **Friends / Guide chat pad** — Up from compose → Start Voice / Invite / View Profile; Select scrolls message history; Y Quick Chat radial; no inline chip rows; Send Message opens OSK; Notifications bell stays put.
2. **Profiles** — Account menu My profile–only first focus; friend Compare; peer medal catalog scoped to viewed user; signature covers https-only; RA badge images in medal circles.
3. **Ambient** — Raised master gain for audible Cartridge Wave bed.
4. **Appwrite Free-tier cut (#194)** — awardMedal warm `alreadyHad` memo (0 DB on repeats); multi-key friends cache; debounced DM/notif/hub re-lists.
5. **Also** — DM toast + live unread; live Weekly Bounties countdown; Game Details / Library pad polish.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.43-win-x64.exe` | NSIS installer |
| `Vexis-0.2.43-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.43 \
  apps/desktop/release/Vexis-0.2.43-win-x64.exe \
  apps/desktop/release/Vexis-0.2.43-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.43-portable.exe \
  --title "Vexis v0.2.43" \
  --notes-file docs/release-v0.2.43.md
```

Tag **`v0.2.43`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.42:** launch → Update toast (or System → About → Check for updates) → install 0.2.43.
2. Prefer NSIS over portable.
3. Friends chat Up → header actions; Select → scroll history; Y → Quick Chat.
4. Account chip → only My profile focused on first open.
5. Confirm Appwrite `awardMedal` Active deployment includes warm alreadyHad memo (from #194 on main).

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.43/Vexis-0.2.43-win-x64.exe`
