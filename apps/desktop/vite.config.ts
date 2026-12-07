import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import electron from "vite-plugin-electron/simple";
import path from "node:path";

const CONVEX_URL =
  process.env.VITE_CONVEX_URL?.trim() ||
  "https://uncommon-fly-691.convex.cloud";
const DATA_BACKEND = process.env.VITE_DATA_BACKEND?.trim() || "convex";

export default defineConfig({
  // Relative base so public/ assets resolve under file:// packaged Electron
  // (absolute `/avatars/…` / `/brand/…` otherwise hit FS root).
  base: "./",
  // Bake Convex defaults into packaged builds even when `.env*` is absent
  // (repo gitignores `.env.*`; shared DEFAULT_CONVEX_URL is the other fallback).
  define: {
    "import.meta.env.VITE_CONVEX_URL": JSON.stringify(CONVEX_URL),
    "import.meta.env.VITE_DATA_BACKEND": JSON.stringify(DATA_BACKEND),
  },
  plugins: [
    react(),
    electron({
      main: {
        entry: "electron/main.ts",
        vite: {
          build: {
            outDir: "dist-electron",
            rollupOptions: {
              external: [
                "electron",
                "electron-updater",
                "@xhayper/discord-rpc",
              ],
              output: {
                entryFileNames: "main.js",
              },
            },
          },
        },
      },
      preload: {
        input: "electron/preload.ts",
        vite: {
          build: {
            outDir: "dist-electron",
            rollupOptions: {
              external: ["electron"],
              output: {
                entryFileNames: "preload.js",
              },
            },
          },
        },
      },
    }),
  ],
  resolve: {
    // Force one physical copy of shared audio module state.
    // String aliases are prefix matches — use regex `$` so
    // `@retro-gaming/shared/theme/tokens.css` still resolves via exports.
    alias: [
      { find: "@", replacement: path.resolve(__dirname, "src") },
      {
        find: /^@retro-gaming\/shared$/,
        replacement: path.resolve(
          __dirname,
          "../../packages/shared/src/index.ts",
        ),
      },
      {
        find: /^@retro-gaming\/shared\/audio\/uiSfx$/,
        replacement: path.resolve(
          __dirname,
          "../../packages/shared/src/audio/uiSfx.ts",
        ),
      },
      {
        find: /^@retro-gaming\/shared\/audio\/ambientPad$/,
        replacement: path.resolve(
          __dirname,
          "../../packages/shared/src/audio/ambientPad.ts",
        ),
      },
    ],
    dedupe: ["@retro-gaming/shared", "react", "react-dom"],
  },
  server: {
    port: 5173,
  },
  build: {
    outDir: "dist",
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, "index.html"),
        overlay: path.resolve(__dirname, "overlay.html"),
      },
      output: {
        // Keep uiSfx + ambientPad in one chunk so mute/volume/AudioContext
        // stay singletons inside the shell window (main + shared index).
        manualChunks(id) {
          if (id.includes("/packages/shared/src/audio/")) {
            return "audio";
          }
        },
      },
    },
  },
});
