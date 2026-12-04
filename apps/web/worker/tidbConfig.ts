/**
 * Pure TiDB env helpers (no driver import — safe for node:test).
 * Secrets: TIDB_HOST, TIDB_PORT, TIDB_USER, TIDB_PASSWORD, TIDB_DATABASE.
 * Clients never see these; only the Worker / seed script.
 */

export type TidbEnv = {
  TIDB_HOST?: string;
  TIDB_PORT?: string;
  TIDB_USER?: string;
  TIDB_PASSWORD?: string;
  TIDB_DATABASE?: string;
};

export type TidbConfig = {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
};

export function readTidbConfig(env: TidbEnv): TidbConfig | null {
  const host = env.TIDB_HOST?.trim() ?? "";
  const username = env.TIDB_USER?.trim() ?? "";
  const password = env.TIDB_PASSWORD?.trim() ?? "";
  const database = env.TIDB_DATABASE?.trim() ?? "";
  if (!host || !username || !password || !database) return null;

  const rawPort = Number(env.TIDB_PORT?.trim() || "4000");
  const port =
    Number.isFinite(rawPort) && rawPort > 0 && rawPort < 65536
      ? Math.floor(rawPort)
      : 4000;

  return { host, port, username, password, database };
}

export function hasTidbConfig(env: TidbEnv): boolean {
  return readTidbConfig(env) != null;
}

/** mysql:// URL for @tidbcloud/serverless (HTTP edge driver). */
export function tidbConnectionUrl(cfg: TidbConfig): string {
  const user = encodeURIComponent(cfg.username);
  const pass = encodeURIComponent(cfg.password);
  const db = encodeURIComponent(cfg.database);
  // Serverless driver talks HTTPS to the gateway; host is the TiDB Cloud hostname.
  // Port is kept for seed/TCP clients; omitted from the edge URL path.
  return `mysql://${user}:${pass}@${cfg.host}/${db}`;
}
