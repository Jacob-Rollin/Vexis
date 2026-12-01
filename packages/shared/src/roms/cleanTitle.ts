/**
 * Clean dump-style ROM / ISO filenames into living-room display titles.
 * Launch path stays the original file — this is UI-only.
 *
 * Examples:
 *   Super_Mario_64_(U)_[!].z64 → Super Mario 64
 *   Sonic The Hedgehog (USA) (Rev 1).md → Sonic The Hedgehog
 */

/** Region / language / proto tags commonly found in No-Intro / GoodTools dumps. */
const PAREN_TAG =
  /^\s*(?:USA|U|Europe|EUR|E|Japan|JPN|J|World|W|Brazil|B|Korea|K|China|C|Australia|A|Asia|As|France|F|Germany|G|Italy|I|Spain|S|Netherlands|NL|Sweden|SW|Denmark|DK|Norway|NO|Finland|FN|Canada|CA|Taiwan|TW|Hong Kong|HK|Russia|R|UK|Unl|PD|Proto|Beta|Sample|Demo|Promo|Rev(?:ision)?\s*[A-Z0-9.]*|v?\d+(?:\.\d+)*|Disc\s*\d+|Disk\s*\d+|Track\s*\d+|Side\s*[AB]|En|Fr|De|Es|It|Nl|Pt|Sv|No|Da|Fi|Ja|Zh|Ko|En\,Fr|En\,De)\s*$/i;

/** GoodTools / No-Intro bracket dump status tags: [!], [b1], [f1], [hIRC], [T+Eng], … */
const BRACKET_TAG =
  /^\s*(?:!|b\d*|f\d*|h[^]]*|o\d*|p\d*|a\d*|t\d*|T[\+\-][^]]*|tr[^]]*|!p|BF|M\d*)\s*$/i;

/**
 * Strip region/version/dump tags and normalize separators for display.
 * Accepts a bare filename, basename, or full path — extension is removed.
 */
export function cleanRomTitle(filenameOrPath: string): string {
  if (!filenameOrPath || typeof filenameOrPath !== "string") return "";

  let base = filenameOrPath.replace(/\\/g, "/");
  const slash = base.lastIndexOf("/");
  if (slash >= 0) base = base.slice(slash + 1);

  // Drop extension (.z64, .nes, .tar.gz-style last segment)
  base = base.replace(/\.[^.]+$/i, "");

  // Underscores and runs of dots → spaces (keep single mid-title periods out of bands)
  base = base.replace(/_+/g, " ").replace(/\.{2,}/g, " ");

  // Iteratively strip trailing / interleaved (...) and [...] dump tags
  let prev = "";
  while (prev !== base) {
    prev = base;
    base = base
      .replace(/\s*\(([^)]*)\)\s*/g, (full, inner: string) =>
        PAREN_TAG.test(inner.trim()) ? " " : full,
      )
      .replace(/\s*\[([^\]]*)\]\s*/g, (full, inner: string) =>
        BRACKET_TAG.test(inner.trim()) || inner.trim() === "" ? " " : full,
      );
  }

  // Leftover empty paren/bracket pairs from nested cleanup
  base = base.replace(/\(\s*\)/g, " ").replace(/\[\s*\]/g, " ");

  // If anything still looks like a pure dump parenthetical at the end, strip remaining
  // common region shorthand glued without spaces: "Game(U)" / "Game[!]".
  base = base
    .replace(/\((?:U|E|J|W|USA|EUR|JPN|Europe|Japan|World)\)/gi, " ")
    .replace(/\[(?:!|b\d+|f\d+|o\d+|p\d+|a\d+|t\d+)\]/gi, " ");

  // Collapse whitespace; trim dangling separators
  base = base
    .replace(/[.\-]+$/g, "")
    .replace(/^[.\-]+/g, "")
    .replace(/\s+/g, " ")
    .trim();

  base = reorderTitleArticle(base);

  return base || filenameOrPath.replace(/\\/g, "/").split("/").pop() || filenameOrPath;
}

/**
 * No-Intro / DAT style: "Legend of Zelda, The" → "The Legend of Zelda".
 * Safe on already-display titles (no-op when no trailing article).
 */
export function reorderTitleArticle(title: string): string {
  if (!title || typeof title !== "string") return "";
  const trimmed = title.trim();
  const match = trimmed.match(/^(.+),\s*(The|An|A)$/i);
  if (!match) return trimmed;
  const body = (match[1] ?? "").trim();
  const article = match[2] ?? "";
  if (!body || !article) return trimmed;
  return `${article} ${body}`.replace(/\s+/g, " ").trim();
}

/** Living-room display title for any stored / scraped name. */
export function formatDisplayTitle(title: string): string {
  return reorderTitleArticle(title);
}

/**
 * True when a stored title still looks like a raw dump name and should be
 * re-cleaned from the on-disk basename (listing / migration).
 */
export function looksLikeDumpTitle(title: string): boolean {
  if (!title) return true;
  if (/_/.test(title)) return true;
  if (/\[[^\]]*\]/.test(title)) return true;
  if (
    /\((?:USA|Europe|Japan|World|Rev|U|E|J|EUR|JPN|Proto|Beta|Demo)(?:[^)]*)\)/i.test(
      title,
    )
  ) {
    return true;
  }
  return false;
}
