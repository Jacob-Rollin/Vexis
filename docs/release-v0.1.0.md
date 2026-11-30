# Cutting GitHub Release `v0.1.0`

Desktop version is already `0.1.0` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

## Build artifacts

On **Windows** (preferred) or Linux with Wine:

```bash
pnpm install
pnpm dist:desktop
```

Outputs under `apps/desktop/release/`:

| File | Role |
|------|------|
| `Vexis-0.1.0-win-x64.exe` | NSIS installer — **use this** for dogfood + auto-update |
| `Vexis-0.1.0-portable.exe` | Sideload only (no updater path) |
| `latest.yml` | electron-updater feed |
| `*.blockmap` | differential updates |

`pnpm dist:desktop` must keep working after Phase 2 (auth/UI are renderer-only).

## Create the Release (Jacob or agent with `contents: write`)

1. Tag: **`v0.1.0`** (match `apps/desktop` version).
2. Title: `Vexis v0.1.0`
3. Upload at least: NSIS exe + `latest.yml` + blockmap.
4. Prefer a **draft** first; publish when ready to dogfood.
5. Install the NSIS build once on Windows.

### Repo / feed

Repo is **public** (`https://github.com/Jacob-Rollin/vexis`), so `electron-updater` can read Releases anonymously. Do **not** bake a GitHub PAT into the client. See project store `docs/vexis-downloadable-app.md`.

## If the agent cannot upload binaries

Typical blockers: no Wine/`wine64` on the Linux agent, or no permission to create Releases. Then Jacob runs `pnpm dist:desktop` on Windows and attaches the files in the GitHub UI (Releases → Draft → tag `v0.1.0`).

## CI later (optional)

A `windows-latest` workflow can run `pnpm dist:desktop` and upload release assets with `softprops/action-gh-release` — ask explicitly to add it.
