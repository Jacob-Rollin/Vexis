import type { NextConfig } from "next";
import path from "node:path";

/**
 * Static export for Cloudflare Pages dogfood.
 * Auth + Appwrite run entirely in the browser — no Next server required.
 * See docs/cloudflare-pages.md (repo) / project store first-test checklist.
 */
const nextConfig: NextConfig = {
  transpilePackages: ["@retro-gaming/shared"],
  output: "export",
  images: { unoptimized: true },
  outputFileTracingRoot: path.join(__dirname, "../.."),
};

export default nextConfig;
