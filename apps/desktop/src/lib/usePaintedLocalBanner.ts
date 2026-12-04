import { useEffect, useState } from "react";

/**
 * Single-layer local banner paint: decode off-DOM, then swap one CSS url().
 * Avoids dual-layer A/B crossfade freezes; keeps prior paint until next loads.
 */
export function usePaintedLocalBanner(url: string | null): string | null {
  const [painted, setPainted] = useState<string | null>(null);

  useEffect(() => {
    if (!url) {
      setPainted(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.decoding = "async";
    const commit = () => {
      if (!cancelled) setPainted(url);
    };
    const fail = () => {
      if (!cancelled) setPainted((prev) => (prev === url ? null : prev));
    };
    img.onload = commit;
    img.onerror = fail;
    img.src = url;
    if (typeof img.decode === "function") {
      void img.decode().then(commit).catch(() => {
        /* onload / onerror still fire */
      });
    }
    return () => {
      cancelled = true;
    };
  }, [url]);

  return painted;
}
