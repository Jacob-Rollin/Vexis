/**
 * Worker-local helpers. Prefer relative imports so wrangler esbuild
 * can bundle without pnpm workspace resolution at deploy time.
 */

export {
  cleanRomTitle,
} from "../../../packages/shared/src/roms/cleanTitle";

export type GameMetadataResponse = {
  title: string | null;
  system: string | null;
  developer: string | null;
  publisher: string | null;
  genre: string | null;
  year: string | null;
  description: string | null;
  coverUrl: string | null;
  bannerUrl: string | null;
  /** True title-screen asset (Named_Titles / RA ImageTitle); not an SGDB hero. */
  titleScreenUrl: string | null;
  screenshots: string[];
  raGameId: number | null;
  sources: string[];
  enriched: boolean;
  cached: boolean;
};

export function emptyGameMetadata(
  partial?: Partial<GameMetadataResponse>,
): GameMetadataResponse {
  return {
    title: null,
    system: null,
    developer: null,
    publisher: null,
    genre: null,
    year: null,
    description: null,
    coverUrl: null,
    bannerUrl: null,
    titleScreenUrl: null,
    screenshots: [],
    raGameId: null,
    sources: [],
    enriched: false,
    cached: false,
    ...partial,
  };
}
