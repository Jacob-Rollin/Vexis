import { useEffect, useState } from "react";
import { isLocalCachedArtUrl } from "./localArtUrl";

/**
 * Single-layer local banner paint: swap one CSS url() (no A/B dual-decode).
 * Local `*-art://` / `file:` commits immediately — Image() pre-decode can fail
 * on custom protocols and left Home wash-only after freeze harden.
 * Keeps prior paint until the next local URL is ready.
 */
export function usePaintedLocalBanner(url: string | null): string | null {
  const [painted, setPainted] = useState<string | null>(null);

  useEffect(() => {
    if (!url) {
      setPainted(null);
      return;
    }
    // Trusted local disk protocols — paint without off-DOM Image decode.
    if (isLocalCachedArtUrl(url)) {
      setPainted(url);
      return;
    }
    // Non-local should not reach here (displayLocalBannerUrl gates https).
    setPainted((prev) => (prev === url ? null : prev));
  }, [url]);

  return painted;
}
