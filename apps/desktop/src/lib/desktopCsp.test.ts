/**
 * Packaged Electron loads index.html / overlay.html under file:// with a meta
 * CSP. Convex HTTP (sign-in refresh) + WS (queries/mutations) must be allowed
 * or Chromium surfaces TypeError "Failed to fetch".
 *
 * Nested Workers hosts (name.account.workers.dev) are NOT matched by
 * `https://*.workers.dev` — keep the packaged metadata origin + account
 * wildcard so renderer `/api/ra-progress` is not CSP-blocked (Game Medals
 * "Progress unavailable").
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const repoRoot = join(root, "../..");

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

/** Packaged Worker origin from shared — keep in sync with raProgress.ts. */
function packagedWorkerOrigin(): string {
  const src = readFileSync(
    join(repoRoot, "packages/shared/src/roms/raProgress.ts"),
    "utf8",
  );
  const m = src.match(
    /DEFAULT_GAME_METADATA_WORKER_ORIGIN\s*=\s*"([^"]+)"/,
  );
  assert.ok(m?.[1], "DEFAULT_GAME_METADATA_WORKER_ORIGIN missing");
  return m[1]!.replace(/\/$/, "");
}

function workersAccountWildcard(origin: string): string {
  const host = new URL(origin).hostname;
  const parts = host.split(".");
  assert.ok(
    parts.length >= 3 && parts.at(-2) === "workers" && parts.at(-1) === "dev",
    `unexpected workers origin host: ${host}`,
  );
  return `https://*.${parts.slice(1).join(".")}`;
}

const REQUIRED_IMG = [
  "https://cdn.steamgriddb.com",
  "https://cdn2.steamgriddb.com",
  "https://raw.githubusercontent.com",
  "https://shiru.untergrund.net",
  "https://pineight.com",
  "https://opengraph.githubassets.com",
] as const;

function imgSrc(html: string): string {
  const m = html.match(/img-src[^;]+;/);
  assert.ok(m, "expected img-src directive");
  return m[0]!;
}

describe("desktop packaged CSP", () => {
  for (const name of ["index.html", "overlay.html"] as const) {
    it(`${name} allows Store catalog author + SGDB cover hosts`, () => {
      const html = readFileSync(join(root, name), "utf8");
      const img = imgSrc(html);
      for (const host of REQUIRED_IMG) {
        assert.ok(
          img.includes(host),
          `${name} img-src missing ${host}: ${img}`,
        );
      }
    });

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

    it(`${name} allows nested metadata Worker host for RA progress`, () => {
      const html = readFileSync(join(root, name), "utf8");
      const connect = connectSrc(html);
      const origin = packagedWorkerOrigin();
      const accountWild = workersAccountWildcard(origin);
      assert.ok(
        connect.includes(origin),
        `${name} connect-src missing exact Worker origin ${origin}: ${connect}`,
      );
      assert.ok(
        connect.includes(accountWild),
        `${name} connect-src missing ${accountWild}: ${connect}`,
      );
    });
  }
});
