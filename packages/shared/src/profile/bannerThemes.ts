/** Profile banner theme ids stored on Appwrite `profiles.banner_theme`. */
export const PROFILE_BANNER_THEMES = [
  {
    id: "indigo-horizon",
    label: "Electric Indigo Horizon",
    swatch: "#6366F1",
  },
  {
    id: "obsidian-carbon",
    label: "Obsidian Carbon Grid",
    swatch: "#334155",
  },
  {
    id: "cyber-violet",
    label: "Cyber Violet Wave",
    swatch: "#B84DFF",
  },
  {
    id: "crimson-arcade",
    label: "Crimson Arcade",
    swatch: "#EF4444",
  },
  {
    id: "emerald-matrix",
    label: "Emerald Matrix",
    swatch: "#10B981",
  },
] as const;

export type ProfileBannerThemeId =
  (typeof PROFILE_BANNER_THEMES)[number]["id"];

export const DEFAULT_BANNER_THEME: ProfileBannerThemeId = "indigo-horizon";

const THEME_IDS = new Set<string>(
  PROFILE_BANNER_THEMES.map((t) => t.id),
);

export function normalizeBannerTheme(
  raw: string | null | undefined,
): ProfileBannerThemeId {
  const id = (raw ?? "").trim();
  if (THEME_IDS.has(id)) return id as ProfileBannerThemeId;
  return DEFAULT_BANNER_THEME;
}
