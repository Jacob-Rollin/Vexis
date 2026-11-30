# Windows install path (NSIS)

Configured in `apps/desktop/electron-builder.yml`.

## Defaults

| Mode | Default folder |
|------|----------------|
| **Per-user** (default) | `%LOCALAPPDATA%\Programs\Vexis` |
| **Per-machine** | `%ProgramFiles%\Vexis` (typically `C:\Program Files\Vexis` on 64-bit) |

`productName` is **Vexis**, so the final folder name is `Vexis` under those roots — **not** `C:\` root.

## Installer behavior

```yaml
nsis:
  oneClick: false
  perMachine: false
  selectPerMachineByDefault: false
  allowElevation: true
  allowToChangeInstallationDirectory: true
```

- **Assisted installer** (`oneClick: false`) shows the install-mode page: install for current user vs all users.
- **Default selection** is per-user (`selectPerMachineByDefault: false`).
- Users can **change the directory** on the directory page (including Program Files when elevated).
- Portable artifact does not use these paths (`Vexis-<version>-portable.exe`).

## electron-updater

Auto-update follows the GitHub Releases feed for the NSIS install. Prefer the NSIS build over portable for dogfood updates.

**Releases must be published (not left as draft).** Draft releases are invisible to `electron-updater` — friends on older NSIS installs will not see the toast until you hit Publish on the GitHub Release that includes `latest.yml` + the NSIS `.exe` (+ blockmap). Tag must match `apps/desktop/package.json` version. Unsigned dogfood is fine with the current builder config (`signAndEditExecutable: false`); Windows `.exe` icons are still embedded via `scripts/after-pack.cjs` (resedit). Prefer **NSIS** over portable — portable does not follow the in-app update path.
