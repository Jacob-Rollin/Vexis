/**
 * Pure RetroAchievements / RetroArch cheevos cfg helpers (no Electron).
 */

export type RaCheevosCreds = {
  username: string;
  token: string;
  hardcoreEnabled: boolean;
};

/** Escape a value for RetroArch cfg double-quoted strings. */
export function escapeRaCfgValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

/**
 * Parse cheevos_username / cheevos_token from a RetroArch cfg body.
 */
export function parseCheevosFromCfg(body: string): {
  username: string | null;
  token: string | null;
  hardcoreEnabled: boolean;
} {
  let username: string | null = null;
  let token: string | null = null;
  let hardcoreEnabled = true;
  for (const line of body.split(/\r?\n/)) {
    const m = line.match(
      /^\s*(cheevos_username|cheevos_token|cheevos_hardcore_mode_enable)\s*=\s*"([^"]*)"\s*$/i,
    );
    if (!m) continue;
    const key = m[1]!.toLowerCase();
    const val = m[2] ?? "";
    if (key === "cheevos_username") username = val.trim() || null;
    else if (key === "cheevos_token") token = val.trim() || null;
    else if (key === "cheevos_hardcore_mode_enable") {
      hardcoreEnabled = val === "true" || val === "1";
    }
  }
  return { username, token, hardcoreEnabled };
}

/** Appendconfig fragment enabling cheevos for this Play session. */
export function buildCheevosAppendFragment(creds: RaCheevosCreds): string {
  const u = escapeRaCfgValue(creds.username);
  const t = escapeRaCfgValue(creds.token);
  const hardcore = creds.hardcoreEnabled ? "true" : "false";
  return `
# RetroAchievements — injected by Vexis from linked credentials (session only).
cheevos_enable = "true"
cheevos_username = "${u}"
cheevos_token = "${t}"
cheevos_hardcore_mode_enable = "${hardcore}"
cheevos_start_active = "true"
cheevos_richpresence_enable = "true"
`;
}

export function raMedalIdForAchievement(achievementId: number): string {
  const id = Math.floor(Number(achievementId));
  return `ra-${id}`;
}

export function raAwardKeyForAchievement(
  achievementId: number,
  hardcore: boolean,
): string {
  const id = Math.floor(Number(achievementId));
  return hardcore ? `ra:${id}:hc` : `ra:${id}:sc`;
}
