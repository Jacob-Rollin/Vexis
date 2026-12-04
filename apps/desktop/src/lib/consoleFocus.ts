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

/** Visible + enabled filter shared by shell / overlays / wizard / OSK. */
export function isConsoleFocusCandidate(el: HTMLElement): boolean {
  if (el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true") {
    return false;
  }
  if ((el as HTMLButtonElement).disabled) return false;
  // Cheap exits before getComputedStyle — Medals filter-hide + [hidden] are common.
  if (el.hidden || el.classList.contains("is-filter-hidden")) return false;
  if (el.getAttribute("aria-hidden") === "true") return false;
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden") return false;
  if (style.pointerEvents === "none") return false;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  return true;
}
