/**
 * Discord Rich Presence over local IPC (RetroArch-style).
 *
 * Quiet connect — never blocks Electron startup, never throws to callers.
 * Background reconnect while enabled. clearActivity / destroy on quit or toggle off.
 *
 * Art: registered asset key `vexis_logo` for menu / fallback / small image. // pragma: allowlist secret
 * In-game large image may be a public https cover URL (Discord SET_ACTIVITY
 * accepts external URLs for large_image only). Local/`*-art://` covers fall back
 * to `vexis_logo`. // pragma: allowlist secret
 */
import { Client } from "@xhayper/discord-rpc";

/** Discord Application ID (Developer Portal → Rich Presence). */
export const DISCORD_RPC_CLIENT_ID = "1579630071445069906";

/** Uploaded Art Asset key in Discord Developer Portal. */
export const DISCORD_RPC_LOGO_KEY = "vexis_logo"; // pragma: allowlist secret

export type DiscordPresencePayload =
  | {
      kind: "menu";
      /** Primary tab / surface label (Home, Library, …). */
      tabLabel: string;
      /** Epoch ms — app boot; reused so the timer does not reset on tab change. */
      bootStartedAt: number;
    }
  | {
      kind: "game";
      title: string;
      consoleSystem: string;
      /** Co-Op / netplay vs Solo. */
      coOp: boolean;
      /** Public https cover only — local schemes ignored. */
      coverUrl?: string | null;
      partySize?: number;
      partyMax?: number;
      /** Epoch ms — game launch. */
      startedAt: number;
    }
  | { kind: "clear" };

type ActivityFields = {
  details?: string;
  state?: string;
  startTimestamp?: number;
  largeImageKey?: string;
  largeImageText?: string;
  smallImageKey?: string;
  smallImageText?: string;
  partyId?: string;
  partySize?: number;
  partyMax?: number;
  instance?: boolean;
};

const RECONNECT_MIN_MS = 4_000;
const RECONNECT_MAX_MS = 60_000;

function isHttpsCoverUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (!/^https:\/\//i.test(trimmed)) return null;
  // Discord large_image URL length is limited; keep a safe bound.
  if (trimmed.length > 256) return null;
  return trimmed;
}

function clip(text: string, max: number): string {
  const t = text.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

export function buildDiscordActivity(
  payload: DiscordPresencePayload,
): ActivityFields | null {
  if (payload.kind === "clear") return null;

  if (payload.kind === "menu") {
    const tab = clip(payload.tabLabel || "Home", 128);
    return {
      details: "In Menu",
      state: `Browsing ${tab}`,
      startTimestamp: Math.floor(payload.bootStartedAt / 1000),
      largeImageKey: DISCORD_RPC_LOGO_KEY,
      largeImageText: "Vexis", // pragma: allowlist secret
      instance: false,
    };
  }

  const title = clip(payload.title || "Game", 128);
  const consoleLabel = clip(payload.consoleSystem || "Retro", 64);
  const mode = payload.coOp ? "Co-Op" : "Solo";
  const cover = isHttpsCoverUrl(payload.coverUrl ?? null);

  const activity: ActivityFields = {
    details: title,
    state: `${consoleLabel} • ${mode}`,
    startTimestamp: Math.floor(payload.startedAt / 1000),
    largeImageKey: cover ?? DISCORD_RPC_LOGO_KEY,
    largeImageText: title,
    smallImageKey: DISCORD_RPC_LOGO_KEY,
    smallImageText: "Vexis", // pragma: allowlist secret
    instance: false,
  };

  if (payload.coOp) {
    const size =
      typeof payload.partySize === "number" && payload.partySize > 0
        ? Math.floor(payload.partySize)
        : 1;
    const max =
      typeof payload.partyMax === "number" && payload.partyMax >= size
        ? Math.floor(payload.partyMax)
        : Math.max(size, 2);
    activity.partyId = "vexis-party"; // pragma: allowlist secret
    activity.partySize = size;
    activity.partyMax = max;
  }

  return activity;
}

export class DiscordRpcService {
  private client: Client | null = null;
  private enabled = true;
  private destroyed = false;
  private connecting = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectDelay = RECONNECT_MIN_MS;
  private lastPayload: DiscordPresencePayload | null = null;
  private bootStartedAt = Date.now();

  constructor(enabled = true) {
    this.enabled = enabled;
  }

  getBootStartedAt(): number {
    return this.bootStartedAt;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  /** Soft start — fire-and-forget connect. Safe to call from app.whenReady. */
  start(): void {
    if (this.destroyed || !this.enabled) return;
    void this.connectQuiet();
  }

  setEnabled(next: boolean): void {
    if (this.destroyed) return;
    const enabled = Boolean(next);
    if (enabled === this.enabled) return;
    this.enabled = enabled;
    if (!enabled) {
      this.stopReconnect();
      void this.clearAndDestroyClient();
      return;
    }
    this.reconnectDelay = RECONNECT_MIN_MS;
    void this.connectQuiet().then(() => {
      if (this.lastPayload) void this.applyPresence(this.lastPayload);
    });
  }

  setPresence(payload: DiscordPresencePayload): void {
    if (this.destroyed) return;
    this.lastPayload = payload;
    if (!this.enabled) return;
    void this.applyPresence(payload);
  }

  /** App quit / will-quit — clear status and tear down IPC. */
  async destroy(): Promise<void> {
    if (this.destroyed) return;
    this.destroyed = true;
    this.enabled = false;
    this.stopReconnect();
    await this.clearAndDestroyClient();
  }

  private async applyPresence(payload: DiscordPresencePayload): Promise<void> {
    try {
      if (!this.enabled || this.destroyed) return;
      if (!this.client?.isConnected || !this.client.user) {
        void this.connectQuiet();
        return;
      }
      const activity = buildDiscordActivity(payload);
      if (!activity) {
        await this.client.user.clearActivity().catch(() => undefined);
        return;
      }
      await this.client.user.setActivity(activity).catch(() => undefined);
    } catch {
      // Never surface to callers.
    }
  }

  private async connectQuiet(): Promise<void> {
    if (this.destroyed || !this.enabled || this.connecting) return;
    if (this.client?.isConnected) return;
    this.connecting = true;
    try {
      await this.clearAndDestroyClient();
      if (this.destroyed || !this.enabled) return;

      const client = new Client({
        clientId: DISCORD_RPC_CLIENT_ID,
        transport: { type: "ipc" },
      });
      this.client = client;

      client.on("ready", () => {
        this.reconnectDelay = RECONNECT_MIN_MS;
        if (this.lastPayload) void this.applyPresence(this.lastPayload);
      });

      client.on("disconnected", () => {
        if (this.destroyed || !this.enabled) return;
        this.scheduleReconnect();
      });

      // Swallow transport errors — Discord not running is normal.
      client.on("debug", () => undefined);

      await client.login();
    } catch {
      this.scheduleReconnect();
    } finally {
      this.connecting = false;
    }
  }

  private scheduleReconnect(): void {
    if (this.destroyed || !this.enabled) return;
    if (this.reconnectTimer) return;
    const delay = this.reconnectDelay;
    this.reconnectDelay = Math.min(
      RECONNECT_MAX_MS,
      Math.round(this.reconnectDelay * 1.6),
    );
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connectQuiet();
    }, delay);
    // Don't keep the event loop alive solely for Discord reconnect.
    this.reconnectTimer.unref?.();
  }

  private stopReconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private async clearAndDestroyClient(): Promise<void> {
    const client = this.client;
    this.client = null;
    if (!client) return;
    try {
      await client.user?.clearActivity().catch(() => undefined);
    } catch {
      /* ignore */
    }
    try {
      await client.destroy();
    } catch {
      /* ignore */
    }
  }
}
