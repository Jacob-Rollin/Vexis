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
# Encore ("start active") shows "all achievements activated" and can stall
# launch — keep normal hardcore progress, not Play-Again mode.
cheevos_start_active = "false"
# Startup Summary OFF (0=all games, 1=has cheevos, 2=off) — uninterrupted play.
cheevos_visibility_summary = "2"
cheevos_richpresence_enable = "true"
# Hide RetroArch unlock/mastery placards — Vexis MedalToast + OS notification instead.
cheevos_visibility_unlock = "false"
cheevos_visibility_mastery = "false"
cheevos_unlock_sound_enable = "false"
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
