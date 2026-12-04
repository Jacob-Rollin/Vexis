#!/usr/bin/env node
/**
 * Apply infra/tidb/0001_catalog.sql to TiDB Cloud.
 *
 * Requires TIDB_HOST, TIDB_USER, TIDB_PASSWORD, TIDB_DATABASE (PORT default 4000).
 * Refuses system schemas (Sys / mysql / INFORMATION_SCHEMA / PERFORMANCE_SCHEMA).
 * Prefer TIDB_DATABASE=vexis — creates the database if missing when connected
 * without a default schema, or when the configured DB is an allowed app name.
 *
 * Usage (never print secrets):
 *   node infra/tidb/migrate-catalog.mjs
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createConnection } from "node:net";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = join(__dirname, "0001_catalog.sql");

const FORBIDDEN = new Set([
  "sys",
  "mysql",
  "information_schema",
  "performance_schema",
  "metrics_schema",
]);

function requireEnv(name) {
  const v = process.env[name]?.trim() ?? "";
  if (!v) {
    console.error(`Missing env ${name}.`);
    process.exit(1);
  }
  return v;
}

function tidbConfig() {
  return {
    host: requireEnv("TIDB_HOST"),
    port: Number(process.env.TIDB_PORT?.trim() || "4000") || 4000,
    user: requireEnv("TIDB_USER"),
    password: requireEnv("TIDB_PASSWORD"),
    database: requireEnv("TIDB_DATABASE"),
  };
}

function assertAppDatabase(name) {
  const n = String(name || "").trim();
  if (!n) {
    console.error("TIDB_DATABASE is empty.");
    process.exit(1);
  }
  if (FORBIDDEN.has(n.toLowerCase())) {
    console.error(
      `TIDB_DATABASE=${n} is a TiDB/MySQL system schema — do not store catalog tables there.`,
    );
    console.error(
      "Jacob action: create app DB `vexis`, then update Worker + Cursor secret TIDB_DATABASE=vexis.",
    );
    console.error(
      "  CREATE DATABASE IF NOT EXISTS vexis;",
      "\n  (TiDB Cloud SQL editor or mysql client as admin user)",
    );
    process.exit(2);
  }
  return n;
}

function probeTcp(host, port, ms = 8000) {
  return new Promise((resolve) => {
    const socket = createConnection({ host, port }, () => {
      socket.end();
      resolve(true);
    });
    socket.setTimeout(ms);
    socket.on("timeout", () => {
      socket.destroy();
      resolve(false);
    });
    socket.on("error", () => resolve(false));
  });
}

function splitSql(sql) {
  return sql
    .split(/;\s*\n/)
    .map((s) =>
      s
        .split("\n")
        .filter((line) => !/^\s*--/.test(line))
        .join("\n")
        .trim(),
    )
    .filter(Boolean);
}

async function main() {
  const cfg = tidbConfig();
  const dbName = assertAppDatabase(cfg.database);

  console.log("Vexis TiDB migrate");
  console.log(`Target database: ${dbName}`);
  console.log(`Host set: yes · Port: ${cfg.port}`);

  const reachable = await probeTcp(cfg.host, cfg.port);
  if (!reachable) {
    console.error(
      `Cannot TCP-reach TiDB host on port ${cfg.port}. Check allowlist / public endpoint.`,
    );
    process.exit(1);
  }

  let mysql;
  try {
    mysql = await import("mysql2/promise");
  } catch {
    console.error("Install mysql2: pnpm add -Dw mysql2 (from apps/web or root).");
    process.exit(1);
  }

  // Connect without database first so we can CREATE DATABASE if needed.
  const bootstrap = await mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    ssl: { rejectUnauthorized: true },
    multipleStatements: false,
  });

  try {
    await bootstrap.execute(
      `CREATE DATABASE IF NOT EXISTS \`${dbName.replace(/`/g, "")}\``,
    );
    console.log(`Ensured database exists: ${dbName}`);
  } finally {
    await bootstrap.end();
  }

  const conn = await mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: dbName,
    ssl: { rejectUnauthorized: true },
  });

  try {
    const sql = readFileSync(SCHEMA_PATH, "utf8");
    const stmts = splitSql(sql);
    for (const stmt of stmts) {
      await conn.execute(stmt);
    }
    console.log(`Applied ${stmts.length} statements from 0001_catalog.sql`);
  } finally {
    await conn.end();
  }

  console.log("Migrate OK. Next: node infra/tidb/seed-catalog.mjs");
}

main().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err);
  // Never dump connection strings / passwords.
  console.error(`Migrate failed: ${msg.replace(/password=[^&\s]+/gi, "password=***")}`);
  process.exit(1);
});
