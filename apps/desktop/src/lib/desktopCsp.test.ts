/**
 * Packaged Electron loads index.html / overlay.html under file:// with a meta
 * CSP. Convex HTTP (sign-in refresh) + WS (queries/mutations) must be allowed
 * or Chromium surfaces TypeError "Failed to fetch".
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

const REQUIRED_CONNECT = [
  "https://*.convex.cloud",
  "wss://*.convex.cloud",
  "https://*.convex.site",
  "https://*.workers.dev",
] as const;

function connectSrc(html: string): string {
  const m = html.match(/connect-src[^;]+;/);
  assert.ok(m, "expected connect-src directive");
  return m[0]!;
}

describe("desktop packaged CSP", () => {
  for (const name of ["index.html", "overlay.html"] as const) {
    it(`${name} allows Convex HTTP + WS`, () => {
      const html = readFileSync(join(root, name), "utf8");
      const connect = connectSrc(html);
      for (const host of REQUIRED_CONNECT) {
        assert.ok(
          connect.includes(host),
          `${name} connect-src missing ${host}: ${connect}`,
        );
      }
    });
  }
});
