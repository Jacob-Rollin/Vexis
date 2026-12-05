# Cutting GitHub Release `v0.2.70`

Desktop version is `0.2.70` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.70:** #269 — Online / Away / Offline presence consistency across Squad, friend profile, friends list/rail, and chat headers.

## What’s in 0.2.70

1. **Presence source of truth** — all surfaces derive display status via `resolvePresence` / `displayPresenceStatus` (status + `updated_at` / `last_seen`), never raw schema `online` alone.
2. **Web Squad + request avatars** — green/amber/gray dots match friend profile Offline after dead heartbeats.
3. **Desktop FriendsRail** — Online/Offline grouping + dots use the same derived presence.
4. **Live profile merge** — Convex patches keep `updated_at` in sync so Away/Offline age correctly.
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.70`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.70-win-x64.exe` | NSIS installer |
| `*-0.2.70-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.70 \
  apps/desktop/release/Vexis-0.2.70-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.70-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.70-portable.exe \  # pragma: allowlist secret
  --title "v0.2.70" \
  --notes-file docs/release-v0.2.70.md
```

Tag **`v0.2.70`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.70` win-x64 exe, or update from 0.2.69 via System → About / launch modal.
2. Own profile Squad: idle friend’s avatar matches that friend’s profile Online/Away/Offline badge.
3. Friends rail / chat headers: same derived presence as friend profile.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.70/Vexis-0.2.70-win-x64.exe  # pragma: allowlist secret
