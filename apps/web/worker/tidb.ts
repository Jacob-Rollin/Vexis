/**
 * TiDB Cloud edge client for cold catalog reads.
 * Uses @tidbcloud/serverless (HTTP) — Workers cannot open raw MySQL TCP.
 * Gated on TIDB_* secrets; callers fall back to D1 when absent / errors.
 */

import { connect } from "@tidbcloud/serverless";
import {
  hasTidbConfig,
  readTidbConfig,
  tidbConnectionUrl,
  type TidbEnv,
} from "./tidbConfig";

export {
  hasTidbConfig,
  readTidbConfig,
  tidbConnectionUrl,
  type TidbConfig,
  type TidbEnv,
} from "./tidbConfig";

type TidbConnection = ReturnType<typeof connect>;

export function tidbConnect(env: TidbEnv): TidbConnection | null {
  const cfg = readTidbConfig(env);
  if (!cfg) return null;
  try {
    return connect({ url: tidbConnectionUrl(cfg) });
  } catch {
    return null;
  }
}

export type TidbRow = Record<string, unknown>;

export async function tidbExecute<T extends TidbRow = TidbRow>(
  env: TidbEnv,
  sql: string,
  args: unknown[] = [],
): Promise<T[] | null> {
  const conn = tidbConnect(env);
  if (!conn) return null;
  try {
    const result = await conn.execute(sql, args);
    if (Array.isArray(result)) return result as T[];
    // Driver may return { rows: [...] } depending on version / options.
    if (
      result &&
      typeof result === "object" &&
      Array.isArray((result as { rows?: unknown }).rows)
    ) {
      return (result as { rows: T[] }).rows;
    }
    return [];
  } catch {
    return null;
  }
}
