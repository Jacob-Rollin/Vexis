/**
 * Pure medals_catalog mapping / query builders (no D1 / fetch imports).
 * Kept separate so node:test can import with `.ts` without pulling leaderboard.
 */

/** Same encoding as leaderboard.awQuery — duplicated to avoid import cycles in tests. */
export function catalogAwQuery(
  method: string,
  attribute?: string,
  values?: unknown,
): string {
  const body: {
    method: string;
    attribute?: string;
    values?: unknown[];
  } = { method };
  if (attribute !== undefined) body.attribute = attribute;
  if (values !== undefined) {
    body.values = Array.isArray(values) ? values : [values];
  }
  return JSON.stringify(body);
}

export type CatalogEntry = {
  id: string;
  unlock_type: "system" | "game";
  game_id: string | null;
  title: string;
  description: string;
  tier: string;
  vx_value: number;
  icon_name: string;
  is_secret: boolean;
};

export type AppwriteCatalogDoc = {
  $id: string;
  unlock_type?: string;
  game_id?: string | null;
  title?: string;
  description?: string;
  tier?: string;
  vx_value?: number | null;
  icon_name?: string;
  is_secret?: boolean | number | null;
};

const CATALOG_SELECT = [
  "unlock_type",
  "game_id",
  "title",
  "description",
  "tier",
  "vx_value",
  "icon_name",
  "is_secret",
] as const;

export const MEDALS_CATALOG_SNAPSHOT_LIMIT = 500;

export function buildMedalsCatalogListQueries(
  limit = MEDALS_CATALOG_SNAPSHOT_LIMIT,
): string[] {
  return [
    catalogAwQuery("select", undefined, [...CATALOG_SELECT]),
    catalogAwQuery("limit", undefined, limit),
  ];
}

export function mapAppwriteCatalogDoc(
  doc: AppwriteCatalogDoc,
): CatalogEntry | null {
  const id = String(doc.$id || "").trim();
  const title = String(doc.title ?? "").trim();
  if (!id || !title) return null;
  const unlock =
    doc.unlock_type === "game" ? ("game" as const) : ("system" as const);
  return {
    id,
    unlock_type: unlock,
    game_id:
      typeof doc.game_id === "string" && doc.game_id.trim()
        ? doc.game_id.trim()
        : null,
    title,
    description: String(doc.description ?? ""),
    tier: String(doc.tier || "standard"),
    vx_value: Math.max(0, Math.floor(Number(doc.vx_value ?? 0))),
    icon_name: String(doc.icon_name || "medal"),
    is_secret: Boolean(doc.is_secret),
  };
}
