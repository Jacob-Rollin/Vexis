import type { MedalCatalogEntry, MedalTier } from "../types";

/** Apex Medal auto-awarded when all other system Medals are unlocked. */
export const PIONEER_MEDAL_ID = "sys_vexis_pioneer" as const;

export const MEDAL_TIER_COLORS: Record<MedalTier, string> = {
  standard: "#94A3B8",
  enhanced: "#3B82F6",
  elite: "#F59E0B",
  apex: "#6366F1",
};

export const MEDAL_TIER_VX: Record<MedalTier, number> = {
  standard: 15,
  enhanced: 30,
  elite: 90,
  apex: 250,
};

/** Electric Indigo — Medals / VX chrome (focus rings stay #B84DFF). */
export const MEDAL_INDIGO = "#6366F1" as const;

/** Local offline-safe copy of the v1 system catalog (matches seed.json). */
export const SYSTEM_MEDALS_SEED: readonly MedalCatalogEntry[] = [
  {
    id: "sys_first_boot",
    unlock_type: "system",
    game_id: null,
    title: "First Light",
    description: "Boot into Vexis for the first time.",
    tier: "standard",
    vx_value: 15,
    icon_name: "boot",
    is_secret: false,
  },
  {
    id: "sys_set_avatar",
    unlock_type: "system",
    game_id: null,
    title: "Face Forward",
    description: "Choose a profile avatar.",
    tier: "standard",
    vx_value: 15,
    icon_name: "avatar",
    is_secret: false,
  },
  {
    id: "sys_profile_bio",
    unlock_type: "system",
    game_id: null,
    title: "Identity Sync",
    description: "Set a display name or bio on your profile.",
    tier: "standard",
    vx_value: 15,
    icon_name: "identity",
    is_secret: false,
  },
  {
    id: "sys_controller_nav",
    unlock_type: "system",
    game_id: null,
    title: "Pad Pilot",
    description: "Navigate the console with a controller.",
    tier: "standard",
    vx_value: 15,
    icon_name: "pad",
    is_secret: false,
  },
  {
    id: "sys_emulator_path",
    unlock_type: "system",
    game_id: null,
    title: "Core Linked",
    description: "Point Vexis at your emulator executable.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "core",
    is_secret: false,
  },
  {
    id: "sys_favorites_5",
    unlock_type: "system",
    game_id: null,
    title: "Collector",
    description: "Favorite five or more games in your library.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "star",
    is_secret: false,
  },
  {
    id: "sys_first_dm",
    unlock_type: "system",
    game_id: null,
    title: "Signal Sent",
    description: "Send your first direct message or quick chat.",
    tier: "standard",
    vx_value: 15,
    icon_name: "chat",
    is_secret: false,
  },
  {
    id: "sys_first_friend",
    unlock_type: "system",
    game_id: null,
    title: "Linked Up",
    description: "Add your first friend on Vexis.",
    tier: "standard",
    vx_value: 15,
    icon_name: "friends",
    is_secret: false,
  },
  {
    id: "sys_dual_pads",
    unlock_type: "system",
    game_id: null,
    title: "Couch Co-Op",
    description: "Connect two or more controllers at once.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "dual-pad",
    is_secret: false,
  },
  {
    id: "sys_fullscreen",
    unlock_type: "system",
    game_id: null,
    title: "Living Room",
    description: "Enter fullscreen console mode.",
    tier: "standard",
    vx_value: 15,
    icon_name: "fullscreen",
    is_secret: false,
  },
  {
    id: "sys_night_owl",
    unlock_type: "system",
    game_id: null,
    title: "Night Owl",
    description: "Use Vexis between midnight and 5 AM local time.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "moon",
    is_secret: true,
  },
  {
    id: "sys_konami",
    unlock_type: "system",
    game_id: null,
    title: "Code Breaker",
    description: "Enter the classic Konami code on the console.",
    tier: "elite",
    vx_value: 90,
    icon_name: "konami",
    is_secret: true,
  },
  {
    id: "sys_party_host",
    unlock_type: "system",
    game_id: null,
    title: "Party Host",
    description: "Host a multiplayer party session.",
    tier: "elite",
    vx_value: 90,
    icon_name: "party",
    is_secret: false,
  },
  {
    id: "sys_ra_linked",
    unlock_type: "system",
    game_id: null,
    title: "RA Bridge",
    description: "Link your RetroAchievements account.",
    tier: "elite",
    vx_value: 90,
    icon_name: "ra",
    is_secret: false,
  },
  {
    id: "sys_library_10",
    unlock_type: "system",
    game_id: null,
    title: "Shelf Builder",
    description: "Add ten games to your local library.",
    tier: "standard",
    vx_value: 15,
    icon_name: "library",
    is_secret: false,
  },
  {
    id: "sys_library_50",
    unlock_type: "system",
    game_id: null,
    title: "Deep Archive",
    description: "Grow your library to fifty games.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "archive",
    is_secret: false,
  },
  {
    id: "sys_playtime_1h",
    unlock_type: "system",
    game_id: null,
    title: "Warm-Up",
    description: "Accumulate one hour of playtime.",
    tier: "standard",
    vx_value: 15,
    icon_name: "hourglass",
    is_secret: false,
  },
  {
    id: "sys_playtime_10h",
    unlock_type: "system",
    game_id: null,
    title: "Long Session",
    description: "Accumulate ten hours of playtime.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "clock",
    is_secret: false,
  },
  {
    id: "sys_systems_3",
    unlock_type: "system",
    game_id: null,
    title: "System Hopper",
    description: "Own games from three different systems.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "systems",
    is_secret: false,
  },
  {
    id: "sys_friends_5",
    unlock_type: "system",
    game_id: null,
    title: "Full Lobby",
    description: "Have five friends on Vexis.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "squad",
    is_secret: false,
  },
  {
    id: "sys_sessions_10",
    unlock_type: "system",
    game_id: null,
    title: "Ten Rounds",
    description: "Complete ten play sessions.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "sessions",
    is_secret: false,
  },
  {
    id: "sys_cover_curator",
    unlock_type: "system",
    game_id: null,
    title: "Cover Curator",
    description: "Set a custom cover for a library game.",
    tier: "standard",
    vx_value: 15,
    icon_name: "cover",
    is_secret: false,
  },
  {
    id: "sys_streak_3",
    unlock_type: "system",
    game_id: null,
    title: "Iron Calendar",
    description: "Play on three consecutive calendar days.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "streak",
    is_secret: false,
  },
  {
    id: "sys_streak_7",
    unlock_type: "system",
    game_id: null,
    title: "Week of Fire",
    description: "Play on seven consecutive calendar days.",
    tier: "elite",
    vx_value: 90,
    icon_name: "streak",
    is_secret: false,
  },
  {
    id: "sys_streak_30",
    unlock_type: "system",
    game_id: null,
    title: "Month of Embers",
    description: "Play on thirty consecutive calendar days.",
    tier: "apex",
    vx_value: 250,
    icon_name: "streak",
    is_secret: false,
  },
  {
    id: "sys_ra_first_blood",
    unlock_type: "system",
    game_id: null,
    title: "First Blood",
    description: "Earn your first RetroAchievements hardcore trophy.",
    tier: "standard",
    vx_value: 15,
    icon_name: "ra",
    is_secret: false,
  },
  {
    id: "sys_ra_hunter_10",
    unlock_type: "system",
    game_id: null,
    title: "Hunter",
    description: "Earn ten RetroAchievements hardcore trophies.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "ra",
    is_secret: false,
  },
  {
    id: "sys_ra_hunter_50",
    unlock_type: "system",
    game_id: null,
    title: "Apex Hunter",
    description: "Earn fifty RetroAchievements hardcore trophies.",
    tier: "elite",
    vx_value: 90,
    icon_name: "ra",
    is_secret: false,
  },
  {
    id: "sys_pin_first",
    unlock_type: "system",
    game_id: null,
    title: "Showcase Start",
    description: "Pin your first Medal to your profile Showcase.",
    tier: "standard",
    vx_value: 15,
    icon_name: "medal",
    is_secret: false,
  },
  {
    id: "sys_showcase_full",
    unlock_type: "system",
    game_id: null,
    title: "Full Showcase",
    description: "Fill all three Showcase pin slots.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "medal",
    is_secret: false,
  },
  {
    id: PIONEER_MEDAL_ID,
    unlock_type: "system",
    game_id: null,
    title: "Vexis Pioneer",
    description: "Unlock every other system Medal.",
    tier: "apex",
    vx_value: 250,
    icon_name: "pioneer",
    is_secret: false,
  },
  {
    id: "bounty-era-traveler",
    unlock_type: "system",
    game_id: null,
    title: "Era Traveler",
    description: "Weekly Bounty — play games on 3 different consoles.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "systems",
    is_secret: false,
  },
  {
    id: "bounty-hidden-gem",
    unlock_type: "system",
    game_id: null,
    title: "Hidden Gem",
    description: "Weekly Bounty — launch a game with 0 prior playtime.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "star",
    is_secret: false,
  },
  {
    id: "bounty-handheld-hero",
    unlock_type: "system",
    game_id: null,
    title: "Handheld Hero",
    description: "Weekly Bounty — log 30 minutes on handheld systems.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "pad",
    is_secret: false,
  },
  {
    id: "bounty-polygon-pioneer",
    unlock_type: "system",
    game_id: null,
    title: "Polygon Pioneer",
    description: "Weekly Bounty — play 2 N64 or PS1 games.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "archive",
    is_secret: false,
  },
  {
    id: "bounty-marathon-session",
    unlock_type: "system",
    game_id: null,
    title: "Marathon Session",
    description: "Weekly Bounty — complete a 45+ minute session.",
    tier: "elite",
    vx_value: 90,
    icon_name: "hourglass",
    is_secret: false,
  },
  {
    id: "bounty-weekend-warrior",
    unlock_type: "system",
    game_id: null,
    title: "Weekend Warrior",
    description: "Weekly Bounty — play on Saturday or Sunday.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "sessions",
    is_secret: false,
  },
  {
    id: "bounty-night-shift",
    unlock_type: "system",
    game_id: null,
    title: "Night Shift",
    description: "Weekly Bounty — launch a game between 10 PM and 3 AM.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "moon",
    is_secret: false,
  },
  {
    id: "bounty-dedicated-player",
    unlock_type: "system",
    game_id: null,
    title: "Dedicated Player",
    description: "Weekly Bounty — log 60 total minutes of play.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "clock",
    is_secret: false,
  },
  {
    id: "bounty-squad-check-in",
    unlock_type: "system",
    game_id: null,
    title: "Squad Check-In",
    description: "Weekly Bounty — send a message to a friend.",
    tier: "standard",
    vx_value: 15,
    icon_name: "chat",
    is_secret: false,
  },
  {
    id: "bounty-curators-pick",
    unlock_type: "system",
    game_id: null,
    title: "Curator's Pick",
    description: "Weekly Bounty — favorite a game and launch it.",
    tier: "standard",
    vx_value: 15,
    icon_name: "cover",
    is_secret: false,
  },
  {
    id: "bounty-squad-night",
    unlock_type: "system",
    game_id: null,
    title: "Squad Night",
    description: "Weekly Bounty — play or host a co-op session with a friend.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "squad",
    is_secret: false,
  },
  {
    id: "bounty-coop-invite",
    unlock_type: "system",
    game_id: null,
    title: "Co-Op Invite",
    description: "Weekly Bounty — send a friend invite.",
    tier: "standard",
    vx_value: 15,
    icon_name: "friends",
    is_secret: false,
  },
] as const;

/** Weekly bounty medals — excluded from Pioneer progress requirements. */
export function isBountyCatalogMedal(id: string): boolean {
  return id.startsWith("bounty-");
}

/**
 * Removed / never-shipped system medals — not in active `SYSTEM_MEDALS_SEED`.
 * Kept for id lookup + Pioneer exclusion. Profile LOCKED must not advertise them.
 * (No display-preset medal ever existed; Display UI strip did not add one.)
 */
export const RETIRED_SYSTEM_MEDALS: readonly MedalCatalogEntry[] = [
  {
    id: "sys_dj_mode",
    unlock_type: "system",
    game_id: null,
    title: "DJ Mode",
    description: "Connect Spotify and run DJ Mode while you play.",
    tier: "enhanced",
    vx_value: 30,
    icon_name: "music",
    is_secret: false,
  },
];

export const RETIRED_SYSTEM_MEDAL_IDS = RETIRED_SYSTEM_MEDALS.map(
  (m) => m.id,
) as readonly string[];

/** @deprecated Prefer RETIRED_SYSTEM_MEDAL_IDS — same set. */
export const CATALOG_ONLY_MEDAL_IDS = RETIRED_SYSTEM_MEDAL_IDS;

export function isRetiredSystemMedal(medalId: string): boolean {
  const id = String(medalId || "").trim();
  if (!id) return false;
  return RETIRED_SYSTEM_MEDAL_IDS.includes(id);
}

export function medalById(id: string): MedalCatalogEntry | undefined {
  const active = SYSTEM_MEDALS_SEED.find((m) => m.id === id);
  if (active) return active;
  return RETIRED_SYSTEM_MEDALS.find((m) => m.id === id);
}

export function computeSyncLevel(vxScore: number): number {
  return Math.floor(Math.max(0, vxScore) / 250) + 1;
}

/** Short labels for profile Medal tier counts (STD / ENH / ELITE / APEX). */
export const MEDAL_TIER_SHORT: Record<MedalTier, string> = {
  standard: "STD",
  enhanced: "ENH",
  elite: "ELITE",
  apex: "APEX",
};

/**
 * Display / heal helper: sum catalog.vx_value for unlocked medal ids.
 * Prefer this over a stale profiles.vx_score when the catalog is loaded.
 */
export function computeVxFromMedals(
  catalog: readonly Pick<MedalCatalogEntry, "id" | "vx_value">[],
  unlockedIds: Iterable<string>,
): number {
  const vxById = new Map(catalog.map((m) => [m.id, Number(m.vx_value ?? 0)]));
  let total = 0;
  for (const id of unlockedIds) {
    total += vxById.get(id) ?? 0;
  }
  return total;
}
