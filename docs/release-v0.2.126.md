# Cutting GitHub Release `v0.2.126`

Desktop version is `0.2.126` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.126:** Batch #398 — PS2 sequel/series box-art matching fix + Guide overlay Friends DMs auth/reliability polish.

## What’s in 0.2.126

1. **PS2 sequel covers** — system-aware disc matching (PS2 → RA console 21 / Libretro `Sony_-_PlayStation_2`); sequel/subtitle-safe RA + SGDB picks; sticky wrong `coverRemoteUrl` replace; Refresh one-shot `coverMatchRev` heal.
2. **Guide overlay Friends DMs** — align overlay Vite origin with shell; bridge Convex Auth into overlay; gate send on `isAuthenticated`; warm friends/inbox while Guide open; Loading / Cloud unavailable instead of false empty.
3. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.126`. Soft-reject Named_Titles stays.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.126-win-x64.exe` | NSIS installer |
| `*-0.2.126-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.126 \
  apps/desktop/release/*-0.2.126-win-x64.exe \
  apps/desktop/release/*-0.2.126-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.126-portable.exe \
  --title "v0.2.126" \
  --notes-file docs/release-v0.2.126.md
```
