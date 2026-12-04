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
 * Dense grid tiles — layout visibility is enough; skip getComputedStyle.
 * (Filter-hidden medals already exit via `.is-filter-hidden` / `hidden`.)
 */
const TRUST_LAYOUT_FOCUS_ID =
  /^(library-card-|home-recent-|home-feat-|home-resume|home-host-|home-open-|store-card-|medal-)/;

/** Visible + enabled filter shared by shell / overlays / wizard / OSK. */
export function isConsoleFocusCandidate(el: HTMLElement): boolean {
  if (el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true") {
    return false;
  }
  if ((el as HTMLButtonElement).disabled) return false;
  // Cheap exits before getComputedStyle — Medals filter-hide + [hidden] are common.
  if (el.hidden || el.classList.contains("is-filter-hidden")) return false;
  if (el.getAttribute("aria-hidden") === "true") return false;

  const focusId = el.getAttribute("data-console-focus") || "";
  if (TRUST_LAYOUT_FOCUS_ID.test(focusId)) {
    // Library/Home/Store/Medals tiles: rect only. getComputedStyle × hundreds of
    // cards on every LB/RB harvest was the page-cycle lag → black-screen thrash.
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden") return false;
  if (style.pointerEvents === "none") return false;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  return true;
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
 * Whether a MutationObserver batch should re-run shell focus harvest.
 *
 * Cover scrape fills mount/unmount `<img>` inside already-harvested cards.
 * Those childList records must be ignored — otherwise every art patch
 * re-queries getComputedStyle across the whole Library/Home grid and freezes.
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
