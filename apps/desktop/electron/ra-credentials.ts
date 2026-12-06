/**
 * Local RetroAchievements credentials for RetroArch cheevos_* injection.
 *
 * Username is also stored on profiles.ra_username (cloud). The login token
 * stays on-device (safeStorage when available) — never logged, never sent to
 * Appwrite. Silent path: import cheevos_* from the user's RetroArch.cfg when
 * Vexis has a username but no token yet.
 */

import { app, net, safeStorage } from "electron";
import fs from "node:fs";
import path from "node:path";
import { parseCheevosFromCfg } from "./ra-cheevos-cfg";
import { loadSettings } from "./settings";

export {
  buildCheevosAppendFragment,
  parseCheevosFromCfg,
  raAwardKeyForAchievement,
  raMedalIdForAchievement,
} from "./ra-cheevos-cfg";

export type RaCredentialStatus = {
  username: string | null;
  hasToken: boolean;
  hardcoreEnabled: boolean;
  source: "none" | "vexis" | "retroarch-cfg";
  /** Human-readable readiness for Settings / Account. */
  statusLabel: string;
  readyForInGame: boolean;
};

export type RaCredentials = {
  username: string;
  token: string;
  hardcoreEnabled: boolean;
  source: "vexis" | "retroarch-cfg";
};

type StoredBlob = {
  username: string;
  /** Base64 ciphertext when safeStorage available; else plain (dev fallback). */
  tokenEnc: string;
  encrypted: boolean;
  hardcoreEnabled: boolean;
  source: "vexis" | "retroarch-cfg";
};

const RA_LOGIN_URL = "https://retroachievements.org/dorequest.php";

function storePath(): string {
  return path.join(app.getPath("userData"), "ra-credentials.json");
}

function encodeToken(token: string): { tokenEnc: string; encrypted: boolean } {
  if (safeStorage.isEncryptionAvailable()) {
    return {
      tokenEnc: safeStorage.encryptString(token).toString("base64"),
      encrypted: true,
    };
  }
  return { tokenEnc: Buffer.from(token, "utf8").toString("base64"), encrypted: false };
}

function decodeToken(blob: StoredBlob): string | null {
  try {
    const buf = Buffer.from(blob.tokenEnc, "base64");
    if (blob.encrypted && safeStorage.isEncryptionAvailable()) {
      return safeStorage.decryptString(buf);
    }
    return buf.toString("utf8");
  } catch {
    return null;
  }
}

function statusLabelFor(s: {
  username: string | null;
  hasToken: boolean;
}): string {
  if (!s.username) {
    return "Not linked — add your RA username on Profile.";
  }
  if (!s.hasToken) {
    // Do not say "Linked" until the local token is present — Linked means
    // Play will hardwire cheevos and RA.org will see sessions.
    return "Not ready — enter your RA password once so Play tracks unlocks.";
  }
  return "Linked — Play tracks unlocks on this PC.";
}

/**
 * @param preferUsername Cloud `profiles.ra_username` when local store has no
 *   row yet (username-only link). Avoids "Not linked" while Profile shows
 *   "Linked as … / Needs password".
 */
export function getRaCredentialStatus(
  preferUsername?: string | null,
): RaCredentialStatus {
  const stored = readStored();
  const storedUser = stored?.username?.trim() || null;
  const preferred = preferUsername?.trim() || null;
  const username = storedUser || preferred || null;
  const hasToken = Boolean(stored && decodeToken(stored));
  const hardcoreEnabled = stored?.hardcoreEnabled !== false;
  return {
    username,
    hasToken,
    hardcoreEnabled,
    source: stored?.source ?? (username ? "none" : "none"),
    readyForInGame: Boolean(username && hasToken),
    statusLabel: statusLabelFor({ username, hasToken }),
  };
}

function readStored(): StoredBlob | null {
  try {
    const raw = fs.readFileSync(storePath(), "utf8");
    const parsed = JSON.parse(raw) as StoredBlob;
    if (!parsed?.username || !parsed?.tokenEnc) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearRaCredentials(): void {
  try {
    if (fs.existsSync(storePath())) fs.unlinkSync(storePath());
  } catch {
    /* ignore */
  }
}

export function saveRaCredentials(input: {
  username: string;
  token: string;
  hardcoreEnabled?: boolean;
  source?: "vexis" | "retroarch-cfg";
}): RaCredentialStatus {
  const username = input.username.trim().slice(0, 64);
  const token = input.token.trim();
  if (!username || !token) {
    throw new Error("RA username and token are required.");
  }
  const enc = encodeToken(token);
  const blob: StoredBlob = {
    username,
    tokenEnc: enc.tokenEnc,
    encrypted: enc.encrypted,
    hardcoreEnabled: input.hardcoreEnabled !== false,
    source: input.source ?? "vexis",
  };
  fs.mkdirSync(path.dirname(storePath()), { recursive: true });
  fs.writeFileSync(storePath(), JSON.stringify(blob, null, 2), "utf8");
  return getRaCredentialStatus();
}

/** Credentials for this Play session (or null if incomplete). */
export function loadRaCredentialsForSession(): RaCredentials | null {
  const stored = readStored();
  if (!stored) return null;
  const token = decodeToken(stored);
  const username = stored.username.trim();
  if (!username || !token) return null;
  return {
    username,
    token,
    hardcoreEnabled: stored.hardcoreEnabled !== false,
    source: stored.source,
  };
}

/** Candidate paths for the user's main retroarch.cfg next to the emulator. */
export function candidateRetroArchCfgPaths(emulatorPath: string): string[] {
  const emu = emulatorPath.trim();
  if (!emu) return [];
  const dir = path.dirname(emu);
  const out = [path.join(dir, "retroarch.cfg")];
  if (process.platform === "win32") {
    const appData = process.env.APPDATA;
    if (appData) out.push(path.join(appData, "RetroArch", "retroarch.cfg"));
  } else if (process.platform === "darwin") {
    const home = app.getPath("home");
    out.push(
      path.join(home, "Library", "Application Support", "RetroArch", "retroarch.cfg"),
    );
  } else {
    const home = app.getPath("home");
    out.push(path.join(home, ".config", "retroarch", "retroarch.cfg"));
  }
  return out;
}

/**
 * Silent auto-link: if Vexis has no token yet, copy cheevos_* from RetroArch.cfg.
 * Prefer matching username when `preferUsername` is set.
 */
export function tryImportCheevosFromRetroArch(preferUsername?: string | null): RaCredentialStatus {
  const existing = loadRaCredentialsForSession();
  if (existing) return getRaCredentialStatus();

  const emu = loadSettings().emulatorPath;
  for (const cfgPath of candidateRetroArchCfgPaths(emu)) {
    try {
      if (!fs.existsSync(cfgPath)) continue;
      const parsed = parseCheevosFromCfg(fs.readFileSync(cfgPath, "utf8"));
      if (!parsed.username || !parsed.token) continue;
      if (
        preferUsername?.trim() &&
        parsed.username.toLowerCase() !== preferUsername.trim().toLowerCase()
      ) {
        continue;
      }
      return saveRaCredentials({
        username: parsed.username,
        token: parsed.token,
        hardcoreEnabled: parsed.hardcoreEnabled,
        source: "retroarch-cfg",
      });
    } catch {
      /* try next */
    }
  }
  return getRaCredentialStatus();
}

export type RaLoginResult =
  | { ok: true; username: string; token: string }
  | { ok: false; message: string };

/**
 * Login against RetroAchievements Connect API (username + password → token).
 * Password is never persisted — only the returned token is stored.
 */
export async function loginRetroAchievements(
  username: string,
  password: string,
): Promise<RaLoginResult> {
  const u = username.trim().slice(0, 64);
  const p = password.trim();
  if (!u || !p) {
    return { ok: false, message: "Enter RA username and password." };
  }
  const url =
    `${RA_LOGIN_URL}?r=login` +
    `&u=${encodeURIComponent(u)}` +
    `&p=${encodeURIComponent(p)}`;
  try {
    const res = await net.fetch(url, {
      headers: {
        "User-Agent": "Vexis/1.0 (ra-login; desktop)",
        Accept: "application/json",
      },
    });
    if (!res.ok) {
      return { ok: false, message: `RA login failed (HTTP ${res.status}).` };
    }
    const data = (await res.json()) as {
      Success?: boolean;
      Token?: string;
      User?: string;
      Error?: string;
    };
    if (!data.Success || !data.Token) {
      return {
        ok: false,
        message: data.Error || "RA login rejected — check username/password.",
      };
    }
    return {
      ok: true,
      username: String(data.User || u).trim() || u,
      token: String(data.Token).trim(),
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : "RA login network error.",
    };
  }
}

/**
 * Link flow: password → login → store token; or paste token directly.
 * Also attempts silent RetroArch.cfg import when only username is provided.
 */
export async function linkRaCredentials(input: {
  username: string;
  password?: string | null;
  token?: string | null;
  hardcoreEnabled?: boolean;
}): Promise<{ ok: boolean; status: RaCredentialStatus; message: string }> {
  const username = input.username.trim().slice(0, 64);
  if (!username) {
    return {
      ok: false,
      status: getRaCredentialStatus(),
      message: "Enter your RetroAchievements username.",
    };
  }

  const pasted = input.token?.trim() || "";
  const password = input.password?.trim() || "";

  if (pasted) {
    const status = saveRaCredentials({
      username,
      token: pasted,
      hardcoreEnabled: input.hardcoreEnabled !== false,
      source: "vexis",
    });
    return {
      ok: true,
      status,
      message: `Linked ${username} — RetroArch hardcore ready.`,
    };
  }

  if (password) {
    const login = await loginRetroAchievements(username, password);
    if (login.ok) {
      const status = saveRaCredentials({
        username: login.username,
        token: login.token,
        hardcoreEnabled: input.hardcoreEnabled !== false,
        source: "vexis",
      });
      return {
        ok: true,
        status,
        message: `Linked ${login.username} — RetroArch hardcore ready.`,
      };
    }
    // Users sometimes paste a Connect/web API token into the password field.
    if (password.length >= 16 && !/\s/.test(password)) {
      try {
        const status = saveRaCredentials({
          username,
          token: password,
          hardcoreEnabled: input.hardcoreEnabled !== false,
          source: "vexis",
        });
        return {
          ok: true,
          status,
          message: `Stored token for ${username} — RetroArch hardcore ready.`,
        };
      } catch {
        /* fall through to login error */
      }
    }
    return {
      ok: false,
      status: getRaCredentialStatus(username),
      message: login.message,
    };
  }

  // Username-only: try silent import from RetroArch.cfg
  const imported = tryImportCheevosFromRetroArch(username);
  if (imported.readyForInGame) {
    return {
      ok: true,
      status: imported,
      message: `Linked ${imported.username} from RetroArch.cfg — hardcore ready.`,
    };
  }

  // Store username marker without token? We need cloud ra_username separately.
  // Locally leave incomplete so Settings can show the gap.
  return {
    ok: true,
    status: {
      username,
      hasToken: false,
      hardcoreEnabled: true,
      source: "none",
      readyForInGame: false,
      statusLabel: statusLabelFor({ username, hasToken: false }),
    },
    message:
      "Username saved — enter your RA password (or token) so Play tracks unlocks. Not Linked until then.",
  };
}

