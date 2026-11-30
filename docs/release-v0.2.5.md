# Cutting GitHub Release `v0.2.5`

Desktop version is `0.2.5` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Preferred workflow:** merge PR → build on Windows → `gh release create` **after merge**.

## What’s in 0.2.5

### Console chrome (Xbox Home feel)

- Removed mid-header VEXIS mark; top bar is **profile left · primary menu center · bigger clock right**
- Frosted profile plate (avatar + name + score); soft topographic atmosphere; scrollbars hidden
- Controller focus auto-scrolls rows/content
- Footer no longer advertises F11 / Fullscreen / Windowed
- **B / Circle = Back only** — never exits fullscreen (Esc same); stay console fullscreen
- **Who’s playing today?** boot picker — horizontal local profiles + Add new → Sign up; select enters shell; Sign out returns here
- Profile chip opens **Xbox Guide–style panel** (avatar header + My profile / My account / Sign out; purple focus ring)
- Stacks on 0.2.4 OSK + controllers UI (PR #12) and Xbox Home top menu (PR #11)

### Game detail hub

- Xbox/PS-style hub: hero/cover, title, **Play** primary
- Developer / publisher / genre / year / synopsis when metadata is available
- Raw CRC / SHA-1 / path hidden under **Advanced**

### Hash + sidecar metadata

- CRC32 / SHA-1 → local DAT-shaped index (`userData/metadata/hash-index.json`) + optional sidecar `.nfo` / `.txt`
- Stub index is empty offline; UI slots still render when fields appear
- See [`rom-metadata.md`](./rom-metadata.md)

## Build artifacts (Windows preferred)

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.5-win-x64.exe` | NSIS installer |
| `Vexis-0.2.5-portable.exe` | Sideload |

```bash
gh release create v0.2.5 \
  apps/desktop/release/Vexis-0.2.5-win-x64.exe \
  apps/desktop/release/Vexis-0.2.5-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  --title "Vexis v0.2.5" \
  --notes-file docs/release-v0.2.5.md
```

Tag **`v0.2.5`** must match `package.json` version for electron-updater.
