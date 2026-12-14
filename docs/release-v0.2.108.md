# Cutting GitHub Release `v0.2.108`

Desktop version is `0.2.108` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.108:** PR #355 — Library Refresh heals stuck KI (and similar) banners without rematch. PR #356 — Host Co-Op / party invites rewired to Convex after the Appwrite hard-cut (create / invite / accept / end + softcore netplay).

## What’s in 0.2.108

1. **KI Refresh heal (#355)** — Refresh drops Named_Titles remotes/locals; scrapes when wide remote but no local disk; Home/Library miss path queues SGDB; Details scrapes when local banner missing.
2. **Host Co-Op Convex (#356)** — `sessions.create` / `sendInvite` / `listMyInvites` / `respondInvite` / `end` + `profiles.setStatus`; softcore on host/guest netplay; deep-link `sessions.get`.
3. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.108`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.108-win-x64.exe` | NSIS installer |
| `*-0.2.108-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.108 \
  apps/desktop/release/*-0.2.108-win-x64.exe \
  apps/desktop/release/*-0.2.108-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.108-portable.exe \
  --title "v0.2.108" \
  --notes-file docs/release-v0.2.108.md
```

Tag **`v0.2.108`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.108** (NSIS or in-app update from ≤0.2.107). Prefs / dogfood floor: clients below **0.2.108** are force-updated.
2. KI: Library → Refresh → Home SGDB hero; Details banner present.
3. Host Co-Op: two friends, allowlisted ROM → Host Co-Op → Invite → Accept → relay play → Close clears lobby.
4. Website companion — hard-refresh after Workers deploy.

Companion download (NSIS): see GitHub Release `v0.2.108` assets (`*-win-x64.exe`).
