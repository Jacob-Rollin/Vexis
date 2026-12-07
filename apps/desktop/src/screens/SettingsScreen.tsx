import { useEffect, useState } from "react";
import {
  AMBIENT_PAD_PACKS,
  UI_SFX_PACKS,
  playUiSfx,
  readLocalAmbientPadPack,
  readLocalUiSfxPack,
  setAmbientPadPack,
  setUiSfxMuted,
  setUiSfxPack,
  setUiVolume,
  uiSfxPackUnlocked,
  writeLocalAmbientPadPack,
  writeLocalUiSfxPack,
  type AmbientPadPackId,
  type AuthSession,
  type UiSfxPackId,
} from "@retro-gaming/shared";
import { displayAvatarSrc } from "../lib/avatars";
import { formatGamertag } from "../lib/identity";
import {
  DEFAULT_QUICK_CHAT_SLOTS,
  loadQuickChatSlots,
  saveQuickChatSlots,
  QUICK_CHAT_SLOT_COUNT,
} from "../lib/quickChat";
import ControllersPanel from "../components/ControllersPanel";
import {
  DISPLAY_ASPECT_PRESETS,
  DISPLAY_SHADER_PRESETS,
  normalizeDisplayAspectPreset,
  normalizeDisplayShaderPreset,
  type DisplayAspectPresetId,
  type DisplayShaderPresetId,
} from "../lib/displayPresets";

/**
 * Settings category swap / settings JSON load mounts new
 * `.settings-content [data-console-focus]` nodes. Shell MutationObserver→harvest
 * is off — without this bump, Right/Select land on a preferred id that is not
 * in `focusTargets` and focus stays on the left nav (dogfood v0.2.65–0.2.66).
 */
export const SETTINGS_CONTENT_CHANGED_EVENT =
  "[REDACTED]:settings-content"; // pragma: allowlist secret

function RaLinkStatusCard({
  raUsername,
  onOpenProfile,
}: {
  raUsername: string | null;
  onOpenProfile: () => void;
}) {
  const [label, setLabel] = useState("Checking RetroAchievements…");
  const [ready, setReady] = useState(false);
  const [cloudUser, setCloudUser] = useState<string | null>(
    raUsername?.trim() || null,
  );
  /**
   * "Linked" means Play will hardwire cheevos (local token) — not cloud
   * username alone. Cloud-only stays "Not ready" until Enable in-game.
   */
  const linked = ready;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const user = raUsername?.trim() || null;
      if (!cancelled) setCloudUser(user);
      if (!user) {
        if (!cancelled) {
          setReady(false);
          setLabel("Not linked — open Profile/Account to add your RA username.");
        }
        return;
      }
      let status = await window.retroConsole?.ra?.getStatus?.(user);
      if (status && !status.hasToken) {
        status =
          (await window.retroConsole?.ra?.importFromRetroArch?.(user)) ??
          status;
      }
      if (cancelled) return;
      const hardcoreReady = Boolean(status?.readyForInGame);
      setReady(hardcoreReady);
      setLabel(
        hardcoreReady
          ? status?.statusLabel ||
              `Linked as ${user} — RetroArch tracks unlocks on this PC.`
          : `Almost there — open Profile → RA Link and enter your RA password once so Play tracks unlocks.`,
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [raUsername]);

  return (
    <div className="settings-ra-status mt-4" aria-label="RetroAchievements status">
      <p className="font-mono text-xs uppercase tracking-[0.18em] text-console-muted">
        RetroAchievements
      </p>
      <p className="mt-1 text-sm">
        {linked ? (
          <>
            Linked as{" "}
            <span className="text-console-brand-bright">{cloudUser}</span>
            <span className="account-ra-pill is-ready">Ready</span>
          </>
        ) : cloudUser ? (
          <>
            Not ready
            <span className="account-ra-linked-user"> · @{cloudUser}</span>
          </>
        ) : (
          "Not linked"
        )}
      </p>
      <p className="mt-1 text-xs text-console-muted">{label}</p>
      {!linked ? (
        <button
          type="button"
          className="console-ghost-btn mt-2"
          data-console-focus="settings-ra-complete"
          onClick={onOpenProfile}
        >
          {cloudUser ? "Enable on Profile" : "Link on Profile/Account"}
        </button>
      ) : null}
    </div>
  );
}

type DesktopSettings = {
  fullscreenOnLaunch: boolean;
  zoomFactor: number;
  emulatorPath: string;
  emulatorArgs: string;
  libraryFolders: string[];
  setupComplete: boolean;
  muteBootSound: boolean;
  uiVolume: number;
  uiSfxPack?: UiSfxPackId;
  ambientPadPack?: AmbientPadPackId;
  vexisOwnsGuide: boolean;
  displayShaderPreset?: string;
  displayAspectPreset?: string;
  discordRpcEnabled?: boolean;
};

type DetectedEmulator = {
  path: string;
  label: string;
  exists: boolean;
};

type Category =
  | "account"
  | "general"
  | "audio"
  | "emulator"
  | "library"
  | "controllers"
  | "friends";

type Props = {
  open: boolean;
  onClose: () => void;
  session: AuthSession;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  onOpenProfile: () => void;
  onRerunSetup: () => void;
  initialCategory?: Category;
  onMedalUnlock?: (medalId: string) => void;
  /** BYO folder pick — replaces the old top-bar Scan action. */
  onAddGames?: () => void;
  /** Secondary: rescan watched folders (primary is Library header Refresh games). */
  onRefreshGames?: () => void;
  /** Soft switch — Who's Playing, session stays warm. */
  onSwitchProfile?: () => void;
  /** Notify shell so pad harvest picks up the active pane's focus ids. */
  onCategoryChange?: (category: Category) => void;
};

const CATEGORIES: { id: Category; label: string }[] = [
  { id: "account", label: "Account" },
  { id: "general", label: "General" },
  { id: "audio", label: "Audio" },
  { id: "emulator", label: "Emulator" },
  { id: "library", label: "Library" },
  { id: "controllers", label: "Controllers" },
  { id: "friends", label: "Friends & Chat" },
];

export default function SettingsScreen({
  open,
  onClose,
  session,
  fullscreen,
  onToggleFullscreen,
  onOpenProfile,
  onRerunSetup,
  initialCategory = "account",
  onMedalUnlock,
  onAddGames,
  onRefreshGames,
  onSwitchProfile,
  onCategoryChange,
}: Props) {
  const [category, setCategory] = useState<Category>(initialCategory);
  const [settings, setSettings] = useState<DesktopSettings | null>(null);
  const [detected, setDetected] = useState<DetectedEmulator[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  /** Close X is controller-hidden until a mouse/pen move is seen. */
  const [pointerVisible, setPointerVisible] = useState(false);
  const [quickSlots, setQuickSlots] = useState<string[]>(() =>
    loadQuickChatSlots(session.user.$id),
  );
  const [sfxPack, setSfxPack] = useState<UiSfxPackId>(() =>
    readLocalUiSfxPack(session.user.$id),
  );
  const [ambientPack, setAmbientPack] = useState<AmbientPadPackId>(() =>
    readLocalAmbientPadPack(session.user.$id),
  );
  const [shaderPreset, setShaderPreset] = useState<DisplayShaderPresetId>("sharp");
  const [aspectPreset, setAspectPreset] = useState<DisplayAspectPresetId>("original");
  const syncLevel = session.profile?.sync_level ?? 1;

  const selectCategory = (next: Category) => {
    setCategory(next);
    onCategoryChange?.(next);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(SETTINGS_CONTENT_CHANGED_EVENT));
    }
  };

  useEffect(() => {
    if (!open) return;
    void window.retroConsole?.settings?.get().then((s) => {
      setSettings(s);
      const pack =
        s && typeof (s as DesktopSettings).uiSfxPack === "string"
          ? ((s as DesktopSettings).uiSfxPack as UiSfxPackId)
          : readLocalUiSfxPack(session.user.$id);
      setSfxPack(pack);
      setUiSfxPack(pack);
      const amb =
        s && typeof (s as DesktopSettings).ambientPadPack === "string"
          ? ((s as DesktopSettings).ambientPadPack as AmbientPadPackId)
          : readLocalAmbientPadPack(session.user.$id);
      setAmbientPack(amb);
      setAmbientPadPack(amb);
      setShaderPreset(
        normalizeDisplayShaderPreset(
          (s as DesktopSettings | null)?.displayShaderPreset,
        ),
      );
      setAspectPreset(
        normalizeDisplayAspectPreset(
          (s as DesktopSettings | null)?.displayAspectPreset,
        ),
      );
      // Settings JSON arrived → Account/General/… controls mount. Force harvest
      // so Select/Right can enter the pane (MO is off).
      window.dispatchEvent(new Event(SETTINGS_CONTENT_CHANGED_EVENT));
    });
    void window.retroConsole?.emulator?.detect().then(setDetected);
    setCategory(initialCategory);
    onCategoryChange?.(initialCategory);
    setNotice(null);
    setPointerVisible(false);
    setQuickSlots(loadQuickChatSlots(session.user.$id));
  }, [open, initialCategory, session.user.$id, onCategoryChange]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    function onPointer(e: PointerEvent) {
      if (e.pointerType === "mouse" || e.pointerType === "pen") {
        setPointerVisible(true);
      }
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointermove", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointermove", onPointer);
    };
  }, [open, onClose]);

  if (!open) return null;

  async function patch(partial: Partial<DesktopSettings>) {
    setBusy(true);
    setNotice(null);
    try {
      const next = await window.retroConsole?.settings?.set(partial);
      if (next) {
        setSettings(next);
        if (typeof next.muteBootSound === "boolean") {
          setUiSfxMuted(next.muteBootSound);
        }
        if (typeof next.uiVolume === "number") {
          setUiVolume(next.uiVolume);
        }
      }
      setNotice("Saved.");
      if (partial.emulatorPath?.trim()) {
        onMedalUnlock?.("sys_emulator_path");
      }
    } finally {
      setBusy(false);
    }
  }

  async function pickEmulator() {
    setBusy(true);
    try {
      const result = await window.retroConsole?.dialog?.pickEmulator();
      if (result && !result.cancelled) {
        setSettings(result.settings);
        setNotice(`Emulator set: ${result.emulatorPath}`);
        onMedalUnlock?.("sys_emulator_path");
      }
    } finally {
      setBusy(false);
    }
  }

  async function useDetected(path: string) {
    setBusy(true);
    try {
      const next = await window.retroConsole?.settings?.set({
        emulatorPath: path,
        // Legacy default → launcher auto-picks -L <core> + rom for RetroArch.
        emulatorArgs: '"{rom}"',
      });
      if (next) {
        setSettings(next);
        setNotice(`Using detected path: ${path}`);
        onMedalUnlock?.("sys_emulator_path");
      }
    } finally {
      setBusy(false);
    }
  }

  async function clearSetup() {
    setBusy(true);
    try {
      const next = await window.retroConsole?.settings?.clearSetup();
      if (next) setSettings(next);
      setNotice("Setup cleared.");
      onClose();
      onRerunSetup();
    } finally {
      setBusy(false);
    }
  }

  const display =
    session.profile?.display_name ||
    session.profile?.username ||
    session.user.name ||
    session.user.email;
  const tag = formatGamertag(
    session.profile?.username || display,
    session.user.$id,
  );
  const accountAvatarSrc = displayAvatarSrc(session.profile?.avatar_url);

  return (
    <div
      className="settings-overlay"
      role="presentation"
      /* Fullscreen settings — no backdrop click-to-dismiss (B / Esc close). */
    >
      <div
        className="settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <header className="settings-modal-top">
          <h1 id="settings-title">Settings</h1>
          <button
            type="button"
            className={`settings-close ${pointerVisible ? "is-pointer-visible" : ""}`}
            {...(pointerVisible
              ? { "data-console-focus": "settings-close" }
              : {})}
            onClick={onClose}
            aria-label="Close"
            tabIndex={pointerVisible ? 0 : -1}
            aria-hidden={!pointerVisible}
          >
            ×
          </button>
        </header>

        <div className="settings-modal-body">
          <nav className="settings-cats" aria-label="Settings categories">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`settings-cat ${category === c.id ? "is-active" : ""}`}
                data-console-focus={`settings-cat-${c.id}`}
                // Focus / hover preview — right pane switches without A/X.
                onFocus={() => selectCategory(c.id)}
                onMouseEnter={() => selectCategory(c.id)}
                onClick={() => selectCategory(c.id)}
              >
                {c.label}
              </button>
            ))}
          </nav>

          <div className="settings-content">
            {!settings ? (
              <p className="font-mono text-sm text-console-muted">Loading…</p>
            ) : category === "account" ? (
              <section className="settings-block">
                <h2>Account</h2>
                <div className="settings-account-card">
                  <div className="console-avatar is-circle is-lg">
                    {accountAvatarSrc ? (
                      <img src={accountAvatarSrc} alt="" />
                    ) : (
                      <span>{(display ?? "?").slice(0, 1).toUpperCase()}</span>
                    )}
                  </div>
                  <div>
                    <p className="font-display text-lg font-semibold">{display}</p>
                    <p className="text-sm text-console-muted">{tag}</p>
                    <p className="mt-1 text-xs text-console-dim">{session.user.email}</p>
                  </div>
                </div>
                <RaLinkStatusCard
                  raUsername={session.profile?.ra_username ?? null}
                  onOpenProfile={() => {
                    onOpenProfile();
                    onClose();
                  }}
                />
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="console-cta"
                    data-console-focus="settings-manage-profile"
                    onClick={() => {
                      onOpenProfile();
                      onClose();
                    }}
                  >
                    Manage profile & avatar
                  </button>
                  {onSwitchProfile ? (
                    <button
                      type="button"
                      className="console-ghost-btn"
                      data-console-focus="settings-switch-profile"
                      onClick={() => {
                        onClose();
                        onSwitchProfile();
                      }}
                    >
                      Switch profile
                    </button>
                  ) : null}
                </div>
              </section>
            ) : category === "general" ? (
              <section className="settings-block">
                <h2>General</h2>
                <label
                  className="settings-toggle"
                  data-console-focus="settings-fullscreen-launch"
                >
                  <input
                    type="checkbox"
                    checked={settings.fullscreenOnLaunch}
                    disabled={busy}
                    onChange={(e) =>
                      void patch({ fullscreenOnLaunch: e.target.checked })
                    }
                  />
                  <span>Fullscreen on launch</span>
                </label>
                <p className="mt-2 text-xs text-console-dim">
                  Default is on for a console-style experience. B / Circle and Esc
                  are Back within the UI only — they never leave fullscreen.
                  Use this screen (or F11 on keyboard) if you need windowed.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    className="console-cta"
                    data-console-focus="settings-toggle-fullscreen"
                    onClick={onToggleFullscreen}
                  >
                    {fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                  </button>
                  <span className="font-mono text-xs text-console-dim">
                    Now: {fullscreen ? "Fullscreen" : "Windowed"}
                  </span>
                </div>
                <label
                  className="settings-toggle mt-6"
                  data-console-focus="settings-discord-rpc"
                >
                  <input
                    type="checkbox"
                    checked={settings.discordRpcEnabled !== false}
                    disabled={busy}
                    onChange={(e) =>
                      void patch({ discordRpcEnabled: e.target.checked })
                    }
                  />
                  <span>Discord Rich Presence</span>
                </label>
                <p className="mt-2 text-xs text-console-dim">
                  Show what you&apos;re browsing and playing in Discord (like
                  RetroArch). Needs the Discord desktop app on this PC.
                </p>
                <label className="console-field mt-6">
                  <span>UI zoom ({Math.round(settings.zoomFactor * 100)}%)</span>
                  <input
                    type="range"
                    min={75}
                    max={150}
                    step={5}
                    value={Math.round(settings.zoomFactor * 100)}
                    disabled={busy}
                    data-console-focus="settings-zoom"
                    onChange={(e) =>
                      void patch({ zoomFactor: Number(e.target.value) / 100 })
                    }
                  />
                </label>
                <div className="mt-6">
                  <p className="mb-2 font-mono text-xs uppercase tracking-[0.16em] text-console-muted">
                    Display shader
                  </p>
                  <ul className="settings-sfx-packs">
                    {DISPLAY_SHADER_PRESETS.map((pack) => {
                      const active = shaderPreset === pack.id;
                      return (
                        <li key={pack.id}>
                          <button
                            type="button"
                            className={`settings-sfx-pack${active ? " is-active" : ""}`}
                            data-console-focus={`settings-display-shader-${pack.id}`}
                            disabled={busy}
                            onClick={() => {
                              setShaderPreset(pack.id);
                              void patch({
                                displayShaderPreset: pack.id,
                              } as Partial<DesktopSettings>);
                              playUiSfx("confirm");
                              setNotice(
                                `${pack.label} · applies on next Play`,
                              );
                            }}
                          >
                            <span className="settings-sfx-pack-label">
                              {pack.label}
                            </span>
                            <span className="settings-sfx-pack-meta">
                              {active ? "Selected · next Play" : pack.description}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <div className="mt-5">
                  <p className="mb-2 font-mono text-xs uppercase tracking-[0.16em] text-console-muted">
                    Aspect
                  </p>
                  <ul className="settings-sfx-packs">
                    {DISPLAY_ASPECT_PRESETS.map((pack) => {
                      const active = aspectPreset === pack.id;
                      return (
                        <li key={pack.id}>
                          <button
                            type="button"
                            className={`settings-sfx-pack${active ? " is-active" : ""}`}
                            data-console-focus={`settings-display-aspect-${pack.id}`}
                            disabled={busy}
                            onClick={() => {
                              setAspectPreset(pack.id);
                              void patch({
                                displayAspectPreset: pack.id,
                              } as Partial<DesktopSettings>);
                              playUiSfx("confirm");
                              setNotice(
                                `${pack.label} · applies on next Play`,
                              );
                            }}
                          >
                            <span className="settings-sfx-pack-label">
                              {pack.label}
                            </span>
                            <span className="settings-sfx-pack-meta">
                              {active ? "Selected · next Play" : pack.description}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <p className="mt-2 text-xs text-console-dim">
                    CRT / LCD soft-fall back to Sharp Pixels when the RetroArch
                    shader pack is not installed beside your emulator.
                  </p>
                </div>
              </section>
            ) : category === "audio" ? (
              <section className="settings-block">
                <h2>Audio</h2>
                <label
                  className="settings-toggle"
                  data-console-focus="settings-mute-ui"
                >
                  <input
                    type="checkbox"
                    checked={settings.muteBootSound}
                    disabled={busy}
                    onChange={(e) =>
                      void patch({ muteBootSound: e.target.checked })
                    }
                  />
                  <span>Mute UI sounds</span>
                </label>
                <div
                  className="settings-volume mt-4"
                  data-console-focus="settings-ui-volume"
                  tabIndex={busy || settings.muteBootSound ? -1 : 0}
                  aria-disabled={busy || settings.muteBootSound ? true : undefined}
                  aria-label={`UI volume ${Math.round((settings.uiVolume ?? 1) * 100)}%`}
                >
                  <div className="settings-volume-head">
                    <span className="font-mono text-xs uppercase tracking-[0.16em] text-console-muted">
                      UI volume
                    </span>
                    <span className="font-mono text-xs text-console-dim">
                      {Math.round((settings.uiVolume ?? 1) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    className="guide-volume-slider w-full"
                    min={0}
                    max={100}
                    step={1}
                    disabled={busy || settings.muteBootSound}
                    value={Math.round((settings.uiVolume ?? 1) * 100)}
                    aria-label="UI volume"
                    tabIndex={-1}
                    onChange={(e) => {
                      const v = Number(e.target.value) / 100;
                      setUiVolume(v);
                      setSettings((prev) =>
                        prev ? { ...prev, uiVolume: v } : prev,
                      );
                      // Persist on every change so pad Left/Right sticks
                      // (pointer drag + key + prototype-setter nudge).
                      void patch({ uiVolume: v });
                    }}
                  />
                </div>
                <p className="mt-2 text-xs text-console-dim">
                  UI sounds cover boot hum/chime, navigation cues (D-pad, LB/RB,
                  A/B, Guide/modals), and the ambient menu pad. Also in Guide.
                </p>
                <div className="mt-5">
                  <p className="mb-2 font-mono text-xs uppercase tracking-[0.16em] text-console-muted">
                    Menu ambient
                  </p>
                  <ul className="settings-sfx-packs">
                    {AMBIENT_PAD_PACKS.map((pack) => {
                      const active = ambientPack === pack.id;
                      return (
                        <li key={pack.id}>
                          <button
                            type="button"
                            className={`settings-sfx-pack${active ? " is-active" : ""}`}
                            data-console-focus={`settings-ambient-${pack.id}`}
                            disabled={busy}
                            onClick={() => {
                              setAmbientPack(pack.id);
                              setAmbientPadPack(pack.id, { preview: true });
                              writeLocalAmbientPadPack(
                                pack.id,
                                session.user.$id,
                              );
                              void patch({
                                ambientPadPack: pack.id,
                              } as Partial<DesktopSettings>);
                              playUiSfx("confirm");
                              setNotice(`Ambient · ${pack.label}`);
                            }}
                          >
                            <span className="settings-sfx-pack-label">
                              {pack.label}
                            </span>
                            <span className="settings-sfx-pack-meta">
                              {active
                                ? pack.id === "off"
                                  ? "Selected · silent"
                                  : "Selected · previewing"
                                : pack.description}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <div className="mt-5">
                  <p className="mb-2 font-mono text-xs uppercase tracking-[0.16em] text-console-muted">
                    UI SFX pack
                  </p>
                  <ul className="settings-sfx-packs">
                    {UI_SFX_PACKS.map((pack) => {
                      const unlocked = uiSfxPackUnlocked(pack.id, syncLevel);
                      const active = sfxPack === pack.id;
                      return (
                        <li key={pack.id}>
                          <button
                            type="button"
                            className={`settings-sfx-pack${active ? " is-active" : ""}${!unlocked ? " is-locked" : ""}`}
                            data-console-focus={`settings-sfx-${pack.id}`}
                            disabled={busy}
                            onClick={() => {
                              if (!unlocked) {
                                playUiSfx("back");
                                setNotice(
                                  `${pack.label} unlocks at Sync Level ${pack.unlockSyncLevel}`,
                                );
                                return;
                              }
                              setSfxPack(pack.id);
                              setUiSfxPack(pack.id);
                              writeLocalUiSfxPack(pack.id, session.user.$id);
                              void patch({
                                uiSfxPack: pack.id,
                              } as Partial<DesktopSettings>);
                              playUiSfx("confirm");
                              setNotice(null);
                            }}
                          >
                            <span className="settings-sfx-pack-label">
                              {pack.label}
                            </span>
                            <span className="settings-sfx-pack-meta">
                              {unlocked
                                ? active
                                  ? "Selected"
                                  : pack.description
                                : `Unlocks at Sync Level ${pack.unlockSyncLevel}`}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </section>
            ) : category === "emulator" ? (
              <section className="settings-block">
                <h2>Emulator</h2>
                <p className="mb-3 text-sm text-console-muted">
                  Point at RetroArch (<code className="setup-code">retroarch.exe</code>
                  ) or another emulator. With the default args, Vexis auto-adds{" "}
                  <code className="setup-code">-L</code> and downloads a matching
                  libretro core on first Play (Libretro buildbot → emulator{" "}
                  <code className="setup-code">cores</code> or Vexis cache).
                  Placeholders: {"{rom}"}, {"{core}"}. Vexis does not bundle
                  RetroArch or copyrighted game files.
                </p>

                {detected.length > 0 && (
                  <div className="mb-4">
                    <p className="mb-2 font-mono text-xs uppercase tracking-[0.16em] text-console-muted">
                      Detected
                    </p>
                    {detected.map((d, i) => (
                      <button
                        key={d.path}
                        type="button"
                        className="setup-detect-item mb-2"
                        data-console-focus={`settings-detected-${i}`}
                        disabled={busy}
                        onClick={() => void useDetected(d.path)}
                      >
                        <span>{d.label}</span>
                        <span className="setup-detect-path">{d.path}</span>
                      </button>
                    ))}
                  </div>
                )}

                <label className="console-field">
                  <span>Emulator path</span>
                  <input
                    value={settings.emulatorPath}
                    data-console-focus="settings-emu-path"
                    data-osk="settings-emu-path"
                    onChange={(e) =>
                      setSettings({ ...settings, emulatorPath: e.target.value })
                    }
                    onBlur={() =>
                      void patch({ emulatorPath: settings.emulatorPath })
                    }
                    placeholder="C:\\RetroArch\\retroarch.exe"
                    disabled={busy}
                  />
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="console-cta"
                    data-console-focus="settings-browse-emu"
                    onClick={() => void pickEmulator()}
                    disabled={busy}
                  >
                    Browse for emulator…
                  </button>
                  <button
                    type="button"
                    className="console-ghost-btn"
                    data-console-focus="settings-ra-download"
                    disabled={busy}
                    onClick={() =>
                      void window.retroConsole?.shell?.openRetroArchDownload()
                    }
                  >
                    Download RetroArch
                  </button>
                  <button
                    type="button"
                    className="console-ghost-btn"
                    data-console-focus="settings-clear-setup"
                    disabled={busy}
                    onClick={() => void clearSetup()}
                  >
                    Clear setup / re-run wizard
                  </button>
                </div>
                <label className="console-field mt-4">
                  <span>Arguments</span>
                  <input
                    value={settings.emulatorArgs}
                    data-console-focus="settings-emu-args"
                    data-osk="settings-emu-args"
                    onChange={(e) =>
                      setSettings({ ...settings, emulatorArgs: e.target.value })
                    }
                    onBlur={() =>
                      void patch({ emulatorArgs: settings.emulatorArgs })
                    }
                    placeholder='"{rom}" (auto -L core) or -L "{core}" "{rom}"'
                    disabled={busy}
                  />
                </label>
                <p className="mt-2 text-xs text-console-dim">
                  Default <code className="setup-code">{`"{rom}"`}</code> auto-resolves
                  and fetches cores (e.g. melonDS for .nds) from the Libretro
                  buildbot. Manual:{" "}
                  <code className="setup-code">
                    {`-L "{core}" "{rom}"`}
                  </code>{" "}
                  or a full core path. Play adds{" "}
                  <code className="setup-code">-f</code> (fullscreen) and a temporary
                  appendconfig. See <code className="setup-code">docs/retroarch-cores.md</code>.
                </p>
                <p className="mt-3 text-xs text-console-dim">
                  Exit a game: Guide → <strong>Close game</strong>, or{" "}
                  <strong>Ctrl+Shift+G</strong>. Open/close overlay with{" "}
                  <strong>Guide</strong> (primary) or{" "}
                  <strong>Start+Select</strong> (fallback).{" "}
                  <strong>F12</strong> emergency-quits RetroArch. Vexis clears
                  presence and restores fullscreen. See Controllers for Guide
                  ownership.
                </p>
              </section>
            ) : category === "library" ? (
              <section className="settings-block">
                <h2>Library folders</h2>
                <p className="mb-4 text-sm text-console-muted">
                  Bring-your-own ROMs only. Add a folder of files you own — same
                  flow as Library → Add games.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {onRefreshGames ? (
                    <button
                      type="button"
                      className="console-ghost-btn"
                      data-console-focus="settings-refresh-games"
                      disabled={busy}
                      onClick={() => {
                        onRefreshGames();
                      }}
                    >
                      Refresh games
                    </button>
                  ) : null}
                  {onAddGames ? (
                    <button
                      type="button"
                      className="console-cta"
                      data-console-focus="settings-add-games"
                      disabled={busy}
                      onClick={() => {
                        onAddGames();
                      }}
                    >
                      Add games
                    </button>
                  ) : null}
                </div>
                {settings.libraryFolders.length === 0 ? (
                  <p className="mt-4 text-sm text-console-muted">
                    No folders yet — use Add games, or re-run the setup wizard.
                  </p>
                ) : (
                  <ul className="mt-4 space-y-1 font-mono text-xs text-console-dim">
                    {settings.libraryFolders.map((f) => (
                      <li key={f} className="break-all">
                        {f}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-4 text-xs text-console-dim">
                  Setup complete: {settings.setupComplete ? "yes" : "no"}
                </p>
              </section>
            ) : category === "friends" ? (
              <section className="settings-block">
                <h2>Quick Chat</h2>
                <p className="mb-4 text-sm text-console-muted">
                  Eight radial slots for Friends Quick Chat (Steam BPM style).
                  Press Y or Select to open; A to send; Select again or B to
                  close. Customize the phrases below.
                </p>
                <div className="settings-quick-chat-grid">
                  {Array.from({ length: QUICK_CHAT_SLOT_COUNT }, (_, i) => (
                    <label key={i} className="console-field">
                      <span>Slot {i + 1}</span>
                      <input
                        value={quickSlots[i] ?? ""}
                        onChange={(e) => {
                          const next = [...quickSlots];
                          next[i] = e.target.value;
                          setQuickSlots(next);
                        }}
                        onBlur={() => {
                          saveQuickChatSlots(session.user.$id, quickSlots);
                          setNotice("Quick Chat slots saved.");
                        }}
                        maxLength={64}
                        data-console-focus={`settings-quick-chat-${i}`}
                        data-osk={`settings-quick-chat-${i}`}
                        placeholder={DEFAULT_QUICK_CHAT_SLOTS[i]}
                      />
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  className="console-ghost-btn mt-4"
                  data-console-focus="settings-quick-chat-reset"
                  onClick={() => {
                    const next = [...DEFAULT_QUICK_CHAT_SLOTS];
                    setQuickSlots(next);
                    saveQuickChatSlots(session.user.$id, next);
                    setNotice("Quick Chat restored to Steam defaults.");
                  }}
                >
                  Reset to defaults
                </button>
              </section>
            ) : (
              <section className="settings-block">
                <h2>Controllers</h2>
                <ControllersPanel
                  compact
                  vexisOwnsGuide={settings.vexisOwnsGuide !== false}
                  guideBusy={busy}
                  onOwnsGuideChange={(next) =>
                    void patch({ vexisOwnsGuide: next })
                  }
                />
              </section>
            )}

            {notice && (
              <p className="mt-6 text-sm text-console-brand-bright" role="status">
                {notice}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
