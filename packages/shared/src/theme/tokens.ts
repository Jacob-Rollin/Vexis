/** Theme constants mirroring `tokens.css` for JS consumers. */
export const consoleTheme = {
  colors: {
    bgDeep: "#0b0d10",
    bg: "#101216",
    bgElevated: "#181b21",
    bgPanel: "#1f232b",
    accent: "#b84dff",
    accentDim: "#8b2fd9",
    accentBright: "#d4a0ff",
    accentSecondary: "#3d9eff",
    /** Medals / VX chrome — keep focus rings on accent (#B84DFF). */
    medalIndigo: "#6366F1",
    warn: "#ffb020",
    danger: "#ff4d6a",
    online: "#3dff9a",
    text: "#f2f2f2",
    textMuted: "#a0a4ad",
    textDim: "#6b707a",
  },
  fonts: {
    display: '"Chakra Petch", "Segoe UI", sans-serif',
    body: '"Sora", "Segoe UI", sans-serif',
    mono: '"IBM Plex Mono", ui-monospace, monospace',
  },
  radii: {
    sm: "6px",
    md: "10px",
    lg: "16px",
  },
} as const;

export type ConsoleTheme = typeof consoleTheme;
