/**
 * Wikidata fallback for hub text fields (esp. developer when RA leaves it blank).
 * No API key — MediaWiki Action API + EntityData.
 */

export type WikidataMeta = {
  developer: string | null;
  publisher: string | null;
  genre: string | null;
  year: string | null;
};

export type WikidataSearchHit = {
  id?: string;
  label?: string;
  description?: string;
};

/** System / extension → Wikidata platform entity (P400). */
export const WIKIDATA_PLATFORM_BY_SYSTEM: Record<string, string> = {
  n64: "Q184839",
  "nintendo 64": "Q184839",
  nintendo64: "Q184839",
  "ultra 64": "Q184839",
  ultra64: "Q184839",
  nes: "Q172742",
  "nintendo entertainment system": "Q172742",
  snes: "Q183259",
  "super nintendo": "Q183259",
  "super nintendo entertainment system": "Q183259",
  gb: "Q186437",
  "game boy": "Q186437",
  gbc: "Q203992",
  "game boy color": "Q203992",
  gba: "Q188642",
  "game boy advance": "Q188642",
  nds: "Q203597",
  ds: "Q203597",
  "nintendo ds": "Q203597",
  genesis: "Q10677",
  megadrive: "Q10677",
  "mega drive": "Q10677",
  "sega genesis": "Q10677",
  sms: "Q1055850",
  "master system": "Q1055850",
  "game gear": "Q751719",
  gg: "Q751719",
  ps1: "Q170325",
  playstation: "Q170325",
  "playstation 1": "Q170325",
  psp: "Q100892",
};

export const WIKIDATA_PLATFORM_BY_EXT: Record<string, string> = {
  ".z64": "Q184839",
  ".n64": "Q184839",
  ".v64": "Q184839",
  ".nes": "Q172742",
  ".fds": "Q172742",
  ".sfc": "Q183259",
  ".smc": "Q183259",
  ".gb": "Q186437",
  ".gbc": "Q203992",
  ".gba": "Q188642",
  ".nds": "Q203597",
  ".md": "Q10677",
  ".gen": "Q10677",
  ".smd": "Q10677",
  ".sms": "Q1055850",
  ".gg": "Q751719",
  ".cue": "Q170325",
  ".iso": "Q170325",
  ".chd": "Q170325",
  ".pbp": "Q100892",
  ".cso": "Q100892",
};

export function resolveWikidataPlatformId(
  extension: string | null | undefined,
  system: string | null | undefined,
): string | null {
  if (extension) {
    const ext = extension.startsWith(".")
      ? extension.toLowerCase()
      : `.${extension.toLowerCase()}`;
    const byExt = WIKIDATA_PLATFORM_BY_EXT[ext];
    if (byExt) return byExt;
  }
  if (system) {
    const bySys = WIKIDATA_PLATFORM_BY_SYSTEM[system.trim().toLowerCase()];
    if (bySys) return bySys;
  }
  return null;
}

function normalizeLabel(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Prefer exact title video-game hits; avoid remakes (e.g. SM64 DS) when the
 * query is the base title. Platform filtering happens after entity fetch.
 */
export function pickWikidataSearchHit(
  hits: WikidataSearchHit[],
  queryTitle: string,
): WikidataSearchHit | null {
  const q = normalizeLabel(queryTitle);
  if (!q || !hits.length) return null;

  const scored: Array<{ hit: WikidataSearchHit; score: number }> = [];
  for (const hit of hits) {
    const id = hit.id?.trim();
    const label = hit.label?.trim() || "";
    if (!id || !label) continue;
    const nl = normalizeLabel(label);
    const desc = (hit.description || "").toLowerCase();
    if (desc && !/video\s*game|platform|rpg|shooter|adventure/.test(desc)) {
      // Soft prefer games; still allow empty descriptions.
      if (/film|album|song|novel|character|company/.test(desc)) continue;
    }

    let score = 0;
    if (nl === q) score = 1000;
    else if (nl.startsWith(`${q} `)) score = 400; // remake / subtitle
    else if (q.startsWith(`${nl} `)) score = 350;
    else if (nl.includes(q) && q.length >= 6) score = 200;
    else continue;

    // Prefer "1996 … video game" style over remaster/DS when labels equal-ish.
    if (/video game/.test(desc)) score += 50;
    if (/\bds\b|\b3ds\b|remake|remaster|deluxe/.test(nl) && !/\bds\b|remake|remaster|deluxe/.test(q)) {
      score -= 300;
    }
    scored.push({ hit, score });
  }
  if (!scored.length) return null;
  scored.sort((a, b) => b.score - a.score);
  return scored[0]!.hit;
}

export function yearFromWikidataTime(time: string | undefined | null): string | null {
  if (!time) return null;
  const m = String(time).match(/(19|20)\d{2}/);
  return m ? m[0]! : null;
}

type WdClaim = {
  mainsnak?: {
    datavalue?: {
      type?: string;
      value?:
        | { id?: string; time?: string }
        | string;
    };
  };
};

function claimEntityIds(claims: Record<string, WdClaim[] | undefined>, pid: string): string[] {
  const out: string[] = [];
  for (const c of claims[pid] || []) {
    const dv = c.mainsnak?.datavalue;
    if (dv?.type === "wikibase-entityid" && typeof dv.value === "object" && dv.value?.id) {
      out.push(dv.value.id);
    }
  }
  return out;
}

function claimTimes(claims: Record<string, WdClaim[] | undefined>, pid: string): string[] {
  const out: string[] = [];
  for (const c of claims[pid] || []) {
    const dv = c.mainsnak?.datavalue;
    if (dv?.type === "time" && typeof dv.value === "object" && dv.value?.time) {
      out.push(dv.value.time);
    }
  }
  return out;
}

async function wdJson(url: string, ua: string): Promise<unknown | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": ua, Accept: "application/json" },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Best-effort Wikidata fill for missing hub text fields.
 * Uses search + EntityData; resolves P178/P123/P136 labels.
 */
export async function fetchWikidataMeta(
  title: string,
  system: string | null | undefined,
  extension: string | null | undefined,
  ua: string,
): Promise<WikidataMeta | null> {
  const q = title.trim();
  if (!q) return null;

  const searchUrl =
    `https://www.wikidata.org/w/api.php` +
    `?action=wbsearchentities&search=${encodeURIComponent(q)}` +
    `&language=en&uselang=en&type=item&limit=8&format=json&origin=*`;
  const searchJson = (await wdJson(searchUrl, ua)) as {
    search?: WikidataSearchHit[];
  } | null;
  if (!searchJson?.search?.length) return null;

  const hit = pickWikidataSearchHit(searchJson.search, q);
  if (!hit?.id) return null;

  const entityUrl = `https://www.wikidata.org/wiki/Special:EntityData/${encodeURIComponent(hit.id)}.json`;
  const entityJson = (await wdJson(entityUrl, ua)) as {
    entities?: Record<
      string,
      { claims?: Record<string, WdClaim[] | undefined> }
    >;
  } | null;
  const entity = entityJson?.entities?.[hit.id];
  if (!entity?.claims) return null;

  const platformWanted = resolveWikidataPlatformId(extension, system);
  if (platformWanted) {
    const platforms = claimEntityIds(entity.claims, "P400");
    // If the item lists platforms and ours isn't among them, try next exact-ish hit.
    if (platforms.length && !platforms.includes(platformWanted)) {
      const alt = pickWikidataSearchHit(
        searchJson.search.filter((h) => h.id !== hit.id),
        q,
      );
      if (alt?.id) {
        const altJson = (await wdJson(
          `https://www.wikidata.org/wiki/Special:EntityData/${encodeURIComponent(alt.id)}.json`,
          ua,
        )) as {
          entities?: Record<
            string,
            { claims?: Record<string, WdClaim[] | undefined> }
          >;
        } | null;
        const altEnt = altJson?.entities?.[alt.id];
        if (altEnt?.claims) {
          const altPlatforms = claimEntityIds(altEnt.claims, "P400");
          if (!altPlatforms.length || altPlatforms.includes(platformWanted)) {
            return await metaFromClaims(altEnt.claims, ua);
          }
        }
      }
      // Keep original if rematch failed — better a slightly wrong studio than null.
    }
  }

  return metaFromClaims(entity.claims, ua);
}

async function metaFromClaims(
  claims: Record<string, WdClaim[] | undefined>,
  ua: string,
): Promise<WikidataMeta> {
  const developerIds = claimEntityIds(claims, "P178").slice(0, 3);
  const publisherIds = claimEntityIds(claims, "P123").slice(0, 3);
  const genreIds = claimEntityIds(claims, "P136").slice(0, 3);
  const year = yearFromWikidataTime(claimTimes(claims, "P577")[0] || null);

  const ids = [...new Set([...developerIds, ...publisherIds, ...genreIds])];
  const labels = new Map<string, string>();
  if (ids.length) {
    const labelUrl =
      `https://www.wikidata.org/w/api.php?action=wbgetentities` +
      `&ids=${ids.map(encodeURIComponent).join("|")}` +
      `&props=labels&languages=en&format=json&origin=*`;
    const labelJson = (await wdJson(labelUrl, ua)) as {
      entities?: Record<string, { labels?: { en?: { value?: string } } }>;
    } | null;
    for (const id of ids) {
      const name = labelJson?.entities?.[id]?.labels?.en?.value?.trim();
      if (name) labels.set(id, name);
    }
  }

  const joinLabels = (entityIds: string[]) => {
    const names = entityIds.map((id) => labels.get(id)).filter(Boolean) as string[];
    return names.length ? names.join(", ") : null;
  };

  return {
    developer: joinLabels(developerIds),
    publisher: joinLabels(publisherIds),
    genre: joinLabels(genreIds),
    year,
  };
}
