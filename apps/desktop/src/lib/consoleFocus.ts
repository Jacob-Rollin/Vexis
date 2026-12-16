import type { GamepadFocusTarget } from "@retro-gaming/shared";

/**
 * Prepare DOM nodes tagged with `data-console-focus` / `data-osk-key` for
 * pad navigation: ensure they are programmatically focusable (tabIndex 0)
 * unless an author already set an explicit tabindex (e.g. -1 menus), and
 * stamp `console-focusable` for the shared focus-ring styles.
 */
export function ensureConsoleFocusTabIndex(el: HTMLElement): void {
  if (!el.hasAttribute("tabindex") && !el.hasAttribute("tabIndex")) {
    // Native focusable form controls already participate; still set 0 so
    // Electron + gamepad .focus() is consistent across custom-styled buttons.
    el.tabIndex = 0;
  }
  if (!el.classList.contains("console-focusable")) {
    el.classList.add("console-focusable");
  }
}

export function toConsoleFocusTargets(
  nodes: ReadonlyArray<HTMLElement>,
  idFallback: (el: HTMLElement, index: number) => string,
): GamepadFocusTarget[] {
  return nodes.map((el, i) => {
    ensureConsoleFocusTabIndex(el);
    return {
      id: idFallback(el, i),
      element: el,
    };
  });
}

/** True when two harvest results point at the same ids + elements in order. */
export function sameConsoleFocusTargets(
  a: ReadonlyArray<GamepadFocusTarget>,
  b: ReadonlyArray<GamepadFocusTarget>,
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const left = a[i]!;
    const right = b[i]!;
    if (left.id !== right.id || left.element !== right.element) return false;
  }
  return true;
}

/**
 * v0.2.58 nuclear gate — shell must NOT re-harvest from MutationObserver.
 * Cover fills / React commits / attr noise were still able to schedule
 * sync layout work that locked the main thread (~1 min in-app black screen
 * after #238/#240/#242). Portal/compare watchers stay; focusTick MO is off.
 *
 * Pad-on-launch recovery must NOT flip this back on. Use post-paint harvest
 * + Electron soft claimFocus / useGamepad wakePad instead (click-to-focus class).
 */
export const FOCUS_HARVEST_MO_ENABLED = false;

/**
 * Soft budget per harvest slice (production + tests).
 * Shell harvest chunks candidate filter across rAF frames when a dense
 * Library would exceed this — keeps nav from tripping Windows Not Responding.
 * Production harvest still starts after paint (double-rAF); this caps the
 * sync filter body per frame only.
 */
/** Tighter slice for mid-PC dogfood — harvest still completes across rAFs. */
export const FOCUS_HARVEST_BUDGET_MS = 5;

export type FocusHarvestSlice = {
  /** Candidates accepted in this slice (append across slices). */
  accepted: HTMLElement[];
  /** Next index into `nodes` to resume from. */
  nextIndex: number;
  /** True when every node has been visited. */
  done: boolean;
};

/**
 * Filter harvest nodes under a time budget. Call repeatedly with `nextIndex`
 * until `done` — never one giant sync pass over hundreds of Library tiles.
 */
export function filterConsoleFocusCandidatesBudgeted(
  nodes: ReadonlyArray<HTMLElement>,
  accept: (el: HTMLElement) => boolean,
  options: {
    startIndex?: number;
    budgetMs?: number;
    now?: () => number;
  } = {},
): FocusHarvestSlice {
  const startIndex = Math.max(0, options.startIndex ?? 0);
  const budgetMs = options.budgetMs ?? FOCUS_HARVEST_BUDGET_MS;
  const now =
    options.now ??
    (() =>
      typeof performance !== "undefined" ? performance.now() : Date.now());
  const t0 = now();
  const accepted: HTMLElement[] = [];
  let i = startIndex;
  for (; i < nodes.length; i++) {
    // Yield after at least one node when budget exhausted — never spin forever.
    if (i > startIndex && now() - t0 >= budgetMs) {
      break;
    }
    const el = nodes[i]!;
    if (accept(el)) accepted.push(el);
  }
  return {
    accepted,
    nextIndex: i,
    done: i >= nodes.length,
  };
}

/**
 * Visible + enabled filter shared by shell / overlays / wizard / OSK.
 *
 * ALWAYS rect + attr only — never `getComputedStyle`. Style reads across
 * hundreds of Library/Medal tiles in useLayoutEffect were the black-screen
 * thrash (#242 cheapened dense ids; 0.2.58 removes style for every candidate).
 */
export function isConsoleFocusCandidate(el: HTMLElement): boolean {
  if (el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true") {
    return false;
  }
  if ((el as HTMLButtonElement).disabled) return false;
  // Cheap exits — Medals filter-hide + [hidden] are common.
  if (el.hidden || el.classList.contains("is-filter-hidden")) return false;
  if (el.getAttribute("aria-hidden") === "true") return false;
  // Keep-alive inactive panes stay mounted — never pad-harvest them.
  if (typeof el.closest === "function") {
    const pane = el.closest("[data-console-pane]");
    if (pane && !pane.classList.contains("is-active")) return false;
    if (el.closest("[inert]")) return false;
  }

  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

/**
 * Collect harvest candidates under `root` without style thrash.
 * Returns nodes only — callers apply shell trap filters.
 */
export function queryConsoleFocusNodes(root: ParentNode): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>("[data-console-focus]"));
}

/**
 * Timed harvest body for proofs / diagnostics. Does not mutate React state.
 * Returns elapsed ms and candidate count after rect-only filtering.
 */
export function measureConsoleFocusHarvest(
  root: ParentNode,
  now: () => number = () =>
    typeof performance !== "undefined" ? performance.now() : Date.now(),
): { elapsedMs: number; total: number; candidates: number } {
  const t0 = now();
  const nodes = queryConsoleFocusNodes(root);
  let candidates = 0;
  for (const el of nodes) {
    if (isConsoleFocusCandidate(el)) candidates += 1;
  }
  return {
    elapsedMs: now() - t0,
    total: nodes.length,
    candidates,
  };
}

function nodeTouchesConsoleFocus(node: Node): boolean {
  if (node.nodeType !== 1) return false;
  const el = node as Element;
  if (el.hasAttribute("data-console-focus")) return true;
  // Cover img / blur mounts are descendants of a focusable card — they must
  // NOT count (that re-harvested every tile during scrape cover-fill).
  return Boolean(el.querySelector?.("[data-console-focus]"));
}

function nodesTouchConsoleFocus(nodes: NodeList | ReadonlyArray<Node>): boolean {
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (n && nodeTouchesConsoleFocus(n)) return true;
  }
  return false;
}

/**
 * Attribute MO records that should re-run focus harvest.
 * tabindex stamps from ensureConsoleFocusTabIndex are ignored — they are
 * harvest feedback, not real focus-set changes.
 *
 * Kept for unit tests + any non-shell callers. Shell harvest MO is disabled
 * via `FOCUS_HARVEST_MO_ENABLED`.
 */
export function attributeMutationAffectsConsoleFocus(
  rec: MutationRecord,
): boolean {
  if (rec.type !== "attributes") return false;
  const name = rec.attributeName;
  if (!name || name === "tabindex" || name === "tabIndex") return false;
  const target = rec.target;
  // Duck-type Element (Node strip-types tests have no DOM globals).
  if (!target || target.nodeType !== 1) return false;
  const el = target as Element;
  if (name === "data-console-focus") return true;
  if (el.hasAttribute("data-console-focus")) return true;
  // hidden / disabled on a wrapper around a focusable (rare).
  return Boolean(el.querySelector?.("[data-console-focus]"));
}

/**
 * Home Game Details B leave-off — land on the opened Jump Back In / Library
 * tile (`home-recent-*` / `home-feat-*`), never hero Resume (`home-resume`).
 *
 * Call while Home tiles are still mounted (before Details replaces the page).
 * `focusedId` is the pad ring id at A/click; `hasFocusId` probes the live DOM.
 */
export function resolveHomeGameLeaveOffFocusId(
  gameId: string,
  focusedId: string | null | undefined,
  hasFocusId: (id: string) => boolean = () => false,
): string {
  const recent = `home-recent-${gameId}`;
  const feat = `home-feat-${gameId}`;
  if (focusedId === recent || focusedId === feat) return focusedId;
  if (hasFocusId(recent)) return recent;
  if (hasFocusId(feat)) return feat;
  return recent;
}

/**
 * Store Game Details B leave-off — land on the opened catalog tile
 * (`store-card-*`), never hero Install (`store-hero-primary`, upper-left).
 *
 * Call while Store tiles are still mounted (before Details replaces the page).
 * `focusedId` is the pad ring id at A/click; hero Details/Install map to the
 * matching grid card when present.
 */
export function resolveStoreGameLeaveOffFocusId(
  entryId: string,
  focusedId: string | null | undefined,
  // Kept for Home-parity call sites (probe live DOM while Store is mounted).
  _hasFocusId: (id: string) => boolean = () => false,
): string {
  const card = `store-card-${entryId}`;
  // Prefer the focused grid tile; hero Install/Details map to the same card
  // so B never snaps to store-hero-primary (upper-left).
  if (focusedId === card) return focusedId;
  return card;
}

/**
 * Game Details Highlights lightbox B leave-off — land on the opened feature /
 * rail shot thumb (`detail-shot-*` / `detail-shot-rail-*`), never lightbox
 * chrome (`detail-shot-close|prev|next`) or hero Play (`detail-play`).
 *
 * Call when opening a shot (while the thumb still owns the pad ring). Closing
 * the lightbox with MO off must re-harvest + prefer this id, or pad stays on
 * detached lightbox targets until leave/reopen (Store/Home leave-off class).
 */
export function resolveDetailShotLeaveOffFocusId(
  focusedId: string | null | undefined,
): string | null {
  if (!focusedId) return null;
  if (
    focusedId === "detail-shot-close" ||
    focusedId === "detail-shot-prev" ||
    focusedId === "detail-shot-next" ||
    focusedId === "detail-play"
  ) {
    return null;
  }
  if (
    focusedId.startsWith("detail-shot-rail-") ||
    /^detail-shot-\d+$/.test(focusedId)
  ) {
    return focusedId;
  }
  return null;
}

/**
 * Whether a MutationObserver batch should re-run shell focus harvest.
 *
 * Cover scrape fills mount/unmount `<img>` inside already-harvested cards.
 * Those childList records must be ignored — otherwise every art patch
 * re-queries across the whole Library/Home grid and freezes.
 *
 * Shell no longer consults this for focusTick (`FOCUS_HARVEST_MO_ENABLED`).
 */
export function mutationsAffectConsoleFocus(
  records: ReadonlyArray<MutationRecord>,
): boolean {
  for (const rec of records) {
    if (rec.type === "attributes") {
      if (attributeMutationAffectsConsoleFocus(rec)) return true;
      continue;
    }
    if (rec.type === "childList") {
      if (
        nodesTouchConsoleFocus(rec.addedNodes) ||
        nodesTouchConsoleFocus(rec.removedNodes)
      ) {
        return true;
      }
    }
  }
  return false;
}
