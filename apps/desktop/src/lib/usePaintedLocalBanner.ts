import { useEffect, useState } from "react";
import { isHeroBannerWorthy } from "./heroBannerFit";
import { isLocalCachedArtUrl } from "./localArtUrl";

export type PaintedLocalBanner = {
  /** Local `*-art://` / file URL when worthy of full-bleed hero paint. */
  url: string | null;
  /**
   * Probe finished (load, error, or soft-reject). Callers must not loop
   * `ensureLocalBanner` while probing; soft-reject should not re-heal.
   */
  settled: boolean;
  /**
   * Decoded but too small / not wide — use CSS wash, keep disk cache for
   * title-screen / Details TITLE uses.
   */
  softRejected: boolean;
};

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
 *
 * Soft-reject (RGU-469): native-res Named_Titles (e.g. KI 256×224) must not
 * paint as object-fit:cover heroes. Callers force-replace from SGDB remotes or
 * fall back to cover-melt ambient (RGU-470) — never blank wash when a cover exists.
 */
export function usePaintedLocalBanner(
  url: string | null,
): PaintedLocalBanner {
  const [state, setState] = useState<PaintedLocalBanner>({
    url: null,
    settled: !url,
    softRejected: false,
  });

  useEffect(() => {
    if (!url || !isLocalCachedArtUrl(url)) {
      setState({ url: null, settled: true, softRejected: false });
      return;
    }
    let cancelled = false;
    setState({ url: null, settled: false, softRejected: false });
    const img = document.createElement("img");
    img.decoding = "async";
    const commitWorthy = () => {
      if (cancelled) return;
      if (isHeroBannerWorthy(img.naturalWidth, img.naturalHeight)) {
        setState({ url, settled: true, softRejected: false });
      } else {
        setState({ url: null, settled: true, softRejected: true });
      }
    };
    const fail = () => {
      if (!cancelled) {
        setState({ url: null, settled: true, softRejected: false });
      }
    };
    img.onload = commitWorthy;
    img.onerror = fail;
    img.src = url;
    return () => {
      cancelled = true;
      img.onload = null;
      img.onerror = null;
      img.removeAttribute("src");
    };
  }, [url]);

  return state;
}
