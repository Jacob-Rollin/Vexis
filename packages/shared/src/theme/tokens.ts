/** Theme constants mirroring `tokens.css` for JS consumers. */
export const consoleTheme = {
  colors: {
    bgDeep: "#070a0f",
    bg: "#0c1118",
    bgElevated: "#141b26",
    bgPanel: "#1a2332",
    accent: "#00d4aa",
    accentDim: "#00a884",
    accentBright: "#5dffd4",
    accentSecondary: "#3d9eff",
    warn: "#ffb020",
    danger: "#ff4d6a",
    online: "#3dff9a",
    text: "#e8eef7",
    textMuted: "#8b9bb4",
    textDim: "#5a6a82",
  },
  fonts: {
    display: '"Chakra Petch", "Segoe UI", sans-serif',
    body: '"Sora", "Segoe UI", sans-serif',
    mono: '"IBM Plex Mono", ui-monospace, monospace',
  },
  radii: {
    sm: "4px",
    md: "8px",
    lg: "14px",
  },
} as const;

export type ConsoleTheme = typeof consoleTheme;
