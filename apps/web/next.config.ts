import type { NextConfig } from "next";
import path from "node:path";

/**
 * Static export for Cloudflare Workers Builds (static assets) dogfood.
 * Auth + Appwrite run entirely in the browser — no Next server required.
 * Dashboard: docs/cloudflare-pages.md
 *   Root directory: apps/web
 *   Build → apps/web/out
 *   Deploy command: npx wrangler deploy  (NOT echo — echo leaves Hello World)
 * Config: apps/web/wrangler.toml → name = "vexis", [assets] directory = "./out"
 */
const nextConfig: NextConfig = {
  transpilePackages: ["@retro-gaming/shared"],
  output: "export",
  images: { unoptimized: true },
  outputFileTracingRoot: path.join(__dirname, "../.."),
};

export default nextConfig;
