# Vexis 0.2.6 — install & test checklist

Use after installing **`Vexis-0.2.6-win-x64.exe`** (NSIS). Default path: `%LOCALAPPDATA%\Programs\Vexis`.

## Fresh install

- [ ] Uninstall any prior Vexis build (Settings → Apps), then run the new NSIS installer
- [ ] Per-user install completes; desktop + Start Menu shortcuts work
- [ ] App launches fullscreen (or Display → Fullscreen on launch)

## Brand / boot (#15)

- [ ] Cold open shows CRT settle on locked dark mark (opacity/scale only; no color filters on PNG)
- [ ] Soft hum/chime (Sound A) plays unless muted
- [ ] Reduced motion shortens settle; mute silences audio only (does not skip splash)
- [ ] Who’s Playing / shell / auth use `VexisLogo` / brand PNGs (no legacy redraw marks)

## Avatars (#16)

- [ ] Profile picker / create profile shows 37 neon circular portraits
- [ ] Selecting an avatar persists after relaunch

## Medals + VX (#17)

- [ ] Account / profile shows VX score + Sync Level (Indigo chrome; focus rings stay purple)
- [ ] Medal showcase lists catalog; unlock toast appears for detectable awards (e.g. Pioneer / first friend when wired)
- [ ] Appwrite medals collections exist in cloud (run setup script if empty)

## RetroArch + Guide (#18)

- [ ] Play launches RetroArch fullscreen with auto core (`-L`) when cores are present
- [ ] Exiting emulator restores Vexis shell
- [ ] Guide (Xbox/PS button, Y fallback, or Ctrl+Shift+G) opens Close game / Invite friends / Log out / Quit app
- [ ] Log out returns to Who’s Playing; Quit closes the app

## UI SFX (#19)

- [ ] D-pad / stick move ticks, confirm, back, Guide open/close cues play
- [ ] Display → **Mute UI sounds** silences boot + navigation SFX together
- [ ] Reduced motion skips move ticks

## Companion web

- [ ] Download CTA / release notes link target **v0.2.6**
- [ ] Sign-in / profile stub still works against Appwrite

## Auto-update (after GitHub Release is published)

- [ ] Prior 0.2.x install sees update to 0.2.6 via electron-updater (`latest.yml`)
