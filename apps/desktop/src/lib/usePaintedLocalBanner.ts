import { useEffect, useState } from "react";
import { isLocalCachedArtUrl } from "./localArtUrl";

/**
 * Single-layer local banner paint for Home/Library ambient.
 *
 * Prior v0.2.65–0.2.66 path set CSS `background-image: url(*-art://…)`
 * immediately. Stale/missing disk files (or CSS failing the custom protocol)
 * kept `--photo` with a transparent fill → solid black hero while wash was
 * skipped. Probe with a real `<img>` (same path as cover tiles) and only
 * commit the URL when it loads; onerror → wash (null).
 *
 * Still one layer — never dual-decode / blur / https ambient.
 */
export function usePaintedLocalBanner(url: string | null): string | null {
  const [painted, setPainted] = useState<string | null>(null);

  useEffect(() => {
    if (!url || !isLocalCachedArtUrl(url)) {
      setPainted(null);
      return;
    }
    let cancelled = false;
    const img = document.createElement("img");
    img.decoding = "async";
    const commit = () => {
      if (!cancelled) setPainted(url);
    };
    const fail = () => {
      if (!cancelled) setPainted(null);
    };
    img.onload = commit;
    img.onerror = fail;
    img.src = url;
    return () => {
      cancelled = true;
      img.onload = null;
      img.onerror = null;
      img.removeAttribute("src");
    };
  }, [url]);

  return painted;
}
