import type { NextConfig } from "next";
import path from "node:path";

/**
 * Static export for Cloudflare Pages dogfood.
 * Auth + Appwrite run entirely in the browser — no Next server required.
 * Pages settings: docs/cloudflare-pages.md (root directory apps/web, output `out`).
 * Do not add a root wrangler.toml — that makes CF run `wrangler deploy` on the workspace.
 */
const nextConfig: NextConfig = {
  transpilePackages: ["@retro-gaming/shared"],
  output: "export",
  images: { unoptimized: true },
  outputFileTracingRoot: path.join(__dirname, "../.."),
};

export default nextConfig;
