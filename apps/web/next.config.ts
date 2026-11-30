import type { NextConfig } from "next";
import path from "node:path";

/**
 * Static export for Cloudflare Pages dogfood.
 * Auth + Appwrite run entirely in the browser — no Next server required.
 * Pages settings: docs/cloudflare-pages.md
 *   Root directory: apps/web · Build output directory: out · Deploy command: empty
 * Config: apps/web/wrangler.toml → pages_build_output_dir = "./out"
 * Do not use Workers / `wrangler deploy` at the monorepo root (Hello World path).
 */
const nextConfig: NextConfig = {
  transpilePackages: ["@retro-gaming/shared"],
  output: "export",
  images: { unoptimized: true },
  outputFileTracingRoot: path.join(__dirname, "../.."),
};

export default nextConfig;
