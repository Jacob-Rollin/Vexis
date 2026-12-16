import { useEffect, useState } from "react";
import { isLocalCachedArtUrl } from "./localArtUrl";
import { microCoverWashUrl } from "./microCoverWash";

/**
 * Cached tiny-cover wash URL for letterbox fills and Home/Library cover-melt
 * ambient when a wide hero is soft-rejected / missing (RGU-470).
 * Prefer `microCoverFromImage` from an already-decoded cover `<img>`.
 * Returns null while decoding / idle-queued encode, or when non-local.
 *
 * `microCoverWashUrl` routes JPEG encode through `scheduleMicroCoverIdle`
 * (same global max-2 batch as CoverArtImage) — do not call sync encode here.
 */
export function useMicroCoverWash(sourceUrl: string | null): string | null {
  const [wash, setWash] = useState<string | null>(null);

  useEffect(() => {
    if (!sourceUrl || !isLocalCachedArtUrl(sourceUrl)) {
      setWash(null);
      return;
    }
    let cancelled = false;
    void microCoverWashUrl(sourceUrl)
      .then((url) => {
        if (!cancelled) setWash(url);
      })
      .catch(() => {
        if (!cancelled) setWash(null);
      });
    return () => {
      cancelled = true;
    };
  }, [sourceUrl]);

  return wash;
}
