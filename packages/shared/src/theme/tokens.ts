/** Theme constants mirroring `tokens.css` for JS consumers. */
export const consoleTheme = {
  colors: {
    bgDeep: "#09090B",
    bg: "#09090B",
    bgElevated: "#121216",
    bgPanel: "#1a1b22",
    brand: "#6366F1",
    brandDeep: "#4338CA",
    brandBright: "#818CF8",
    /** Focus rings — keep purple */
    accent: "#B84DFF",
    accentDim: "#8B2FD9",
    accentBright: "#D4A0FF",
    accentSecondary: "#6366F1",
    /** Medals / VX chrome — keep focus rings on accent (#B84DFF). */
    medalIndigo: "#6366F1",
    warn: "#FFB020",
    danger: "#FF4D6A",
    online: "#3DFF9A",
    text: "#FFFFFF",
    textMuted: "#94A3B8",
    textDim: "#64748B",
    slate: "#0F172A",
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
