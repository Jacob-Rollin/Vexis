import { useEffect, useState, type CSSProperties } from "react";
import {
  Archive,
  Award,
  BadgeCheck,
  BookOpen,
  CalendarDays,
  CalendarRange,
  Clock,
  Crosshair,
  Cpu,
  Crown,
  Flame,
  Gamepad2,
  HelpCircle,
  Hourglass,
  ImagePlus,
  Keyboard,
  Layers,
  Link2,
  Maximize2,
  Medal,
  MessageSquare,
  Moon,
  Music,
  PartyPopper,
  Power,
  Star,
  UserCircle,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { MEDAL_TIER_COLORS } from "../medals/catalog";
import type { MedalTier } from "../types";

/** Stable Lucide icons for the system catalog (Electric Indigo tier rings). */
const ICON_BY_MEDAL_ID: Record<string, LucideIcon> = {
  sys_first_boot: Power,
  sys_set_avatar: UserCircle,
  sys_profile_bio: BadgeCheck,
  sys_controller_nav: Gamepad2,
  sys_emulator_path: Cpu,
  sys_favorites_5: Star,
  sys_first_dm: MessageSquare,
  sys_first_friend: Users,
  sys_dual_pads: Gamepad2,
  sys_fullscreen: Maximize2,
  sys_night_owl: Moon,
  sys_konami: Keyboard,
  sys_cartridge_blow: Archive,
  sys_memory_card_full: Layers,
  sys_window_shopper: BookOpen,
  sys_friday_night_couch: UsersRound,
  sys_dj_mode: Music,
  sys_party_host: PartyPopper,
  sys_ra_linked: Link2,
  sys_library_10: BookOpen,
  sys_library_50: Archive,
  sys_playtime_1h: Hourglass,
  sys_playtime_10h: Clock,
  sys_systems_3: Layers,
  sys_friends_5: UsersRound,
  sys_sessions_10: CalendarRange,
  sys_cover_curator: ImagePlus,
  sys_streak_3: CalendarRange,
  sys_streak_7: Flame,
  sys_streak_30: CalendarDays,
  sys_ra_first_blood: Crosshair,
  sys_ra_hunter_10: Crosshair,
  sys_ra_hunter_50: Crosshair,
  sys_pin_first: Medal,
  sys_showcase_full: Medal,
  sys_vexis_pioneer: Crown,
};

/** Fallback map from catalog `icon_name` keys. */
const ICON_BY_NAME: Record<string, LucideIcon> = {
  boot: Power,
  avatar: UserCircle,
  identity: BadgeCheck,
  pad: Gamepad2,
  core: Cpu,
  star: Star,
  chat: MessageSquare,
  friends: Users,
  "dual-pad": Gamepad2,
  fullscreen: Maximize2,
  moon: Moon,
  konami: Keyboard,
  cartridge: Archive,
  "memory-card": Layers,
  store: BookOpen,
  couch: UsersRound,
  music: Music,
  party: PartyPopper,
  ra: Link2,
  library: BookOpen,
  archive: Archive,
  hourglass: Hourglass,
  clock: Clock,
  systems: Layers,
  squad: UsersRound,
  sessions: CalendarRange,
  cover: ImagePlus,
  streak: Flame,
  pioneer: Crown,
  medal: Medal,
  award: Award,
};

export function resolveMedalIcon(
  medalId?: string | null,
  iconName?: string | null,
): LucideIcon {
  if (medalId && ICON_BY_MEDAL_ID[medalId]) {
    return ICON_BY_MEDAL_ID[medalId]!;
  }
  const key = (iconName ?? "").trim().toLowerCase();
  if (key && ICON_BY_NAME[key]) {
    return ICON_BY_NAME[key]!;
  }
  if (key.includes("medal")) return Medal;
  if (key.includes("award") || key.includes("trophy")) return Award;
  if (key.includes("shield") || key.includes("pioneer")) return Crown;
  return Award;
}

export type MedalBadgeProps = {
  /** Catalog document / medal id (preferred for icon lookup). */
  medalId?: string | null;
  /** Catalog `icon_name` — used when medalId is unknown. */
  iconName?: string | null;
  tier: MedalTier;
  /** Icon stroke size in px (default 18). */
  size?: number;
  className?: string;
  /** Secret + locked: show help glyph instead of the real icon. */
  secretLocked?: boolean;
  style?: CSSProperties;
  /**
   * Prefer RA badge art (or any https icon) inside the existing tier circle.
   * Falls back to `fallbackImageSrc`, then Lucide.
   */
  imageSrc?: string | null;
  /** Smaller game-cover fallback when badge art is missing/broken. */
  fallbackImageSrc?: string | null;
};

/**
 * Tier-ring Medal glyph — RA badge / cover image when provided, else Lucide.
 * Rings: Standard `#94A3B8`, Enhanced `#3B82F6`, Elite `#F59E0B`, Apex `#6366F1`.
 */
export function MedalBadge({
  medalId,
  iconName,
  tier,
  size = 18,
  className = "",
  secretLocked = false,
  style,
  imageSrc = null,
  fallbackImageSrc = null,
}: MedalBadgeProps) {
  const Icon = secretLocked
    ? HelpCircle
    : resolveMedalIcon(medalId, iconName);
  const color = MEDAL_TIER_COLORS[tier] ?? MEDAL_TIER_COLORS.standard;
  const primary = !secretLocked && imageSrc?.trim() ? imageSrc.trim() : null;
  const cover =
    !secretLocked && fallbackImageSrc?.trim()
      ? fallbackImageSrc.trim()
      : null;
  const [phase, setPhase] = useState<"primary" | "cover" | "icon">(
    primary ? "primary" : cover ? "cover" : "icon",
  );
  useEffect(() => {
    setPhase(primary ? "primary" : cover ? "cover" : "icon");
  }, [primary, cover]);
  const showPrimary = phase === "primary" && primary;
  const showCover = phase === "cover" && cover;

  return (
    <span
      className={`medal-badge${tier === "apex" ? " is-apex" : ""}${showPrimary || showCover ? " has-image" : ""} ${className}`.trim()}
      style={
        {
          "--medal-tier": color,
          borderColor: color,
          ...style,
        } as CSSProperties
      }
      aria-hidden
    >
      {showPrimary ? (
        <img
          className="medal-badge-img"
          src={primary}
          alt=""
          referrerPolicy="no-referrer"
          decoding="async"
          onError={() => setPhase(cover ? "cover" : "icon")}
        />
      ) : showCover ? (
        <img
          className="medal-badge-img medal-badge-img--cover"
          src={cover}
          alt=""
          referrerPolicy="no-referrer"
          decoding="async"
          onError={() => setPhase("icon")}
        />
      ) : (
        <Icon size={size} color={color} strokeWidth={2.1} absoluteStrokeWidth />
      )}
    </span>
  );
}

export default MedalBadge;
