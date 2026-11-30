import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
    "../../packages/shared/src/**/*.{js,ts,jsx,tsx,css}",
  ],
  theme: {
    extend: {
      colors: {
        console: {
          deep: "var(--console-bg-deep)",
          bg: "var(--console-bg)",
          elevated: "var(--console-bg-elevated)",
          panel: "var(--console-bg-panel)",
          accent: "var(--console-accent)",
          "accent-dim": "var(--console-accent-dim)",
          "accent-bright": "var(--console-accent-bright)",
          secondary: "var(--console-accent-secondary)",
          online: "var(--console-online)",
          warn: "var(--console-warn)",
          danger: "var(--console-danger)",
          text: "var(--console-text)",
          muted: "var(--console-text-muted)",
          dim: "var(--console-text-dim)",
        },
      },
      fontFamily: {
        display: ["var(--console-font-display)"],
        body: ["var(--console-font-body)"],
        mono: ["var(--console-font-mono)"],
      },
      boxShadow: {
        panel: "var(--console-shadow-panel)",
        glow: "var(--console-glow-accent)",
      },
      transitionTimingFunction: {
        console: "var(--console-ease)",
      },
    },
  },
  plugins: [],
};

export default config;
