import type { NextConfig } from "next";
import path from "node:path";

/**
 * Static export for Cloudflare Workers Builds (assets + /api Worker) dogfood.
 * Auth + Appwrite run entirely in the browser — no Next server / OpenNext.
 * Dashboard: docs/cloudflare-pages.md
 *   Root directory: apps/web
 *   Build → apps/web/out
 *   Deploy: npx wrangler deploy --config wrangler.toml
 *     (bare wrangler deploy auto-detects Next → OpenNext migrate → workspace:* fail)
 * Config: apps/web/wrangler.toml → name = "vexis", [assets] directory = "./out"
 */
const nextConfig: NextConfig = {
  transpilePackages: ["@retro-gaming/shared"],
  output: "export",
  images: { unoptimized: true },
  outputFileTracingRoot: path.join(__dirname, "../.."),
};

export default nextConfig;
