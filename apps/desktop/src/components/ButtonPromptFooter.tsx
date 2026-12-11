import type { PadFamily } from "@retro-gaming/shared";
import { padHintLabels, VexisLogo } from "@retro-gaming/shared";
import { VEXIS_BRAND_BASE } from "../lib/assets";

export type PromptScreen =
  | "home"
  | "store"
  | "storeDetail"
  | "library"
  | "detail"
  | "guide"
  | "friends"
  | "settings"
  | "system"
  | "chat"
  | "account"
  | "playing"
  | "wizard"
  | "osk"
  | "notifications";

type Prompt = {
  glyph: string;
  label: string;
  /** Optional glyph family for CSS (view / guide marks). */
  kind?: "view" | "guide";
};

type Props = {
  screen: PromptScreen;
  padFamily: PadFamily;
  /** Optional live status line (screen reader + quiet meta). */
  status?: string;
  hidden?: boolean;
};

/**
 * Persistent BPM-style prompt bar: View Account + Guide/Menu left, brand
 * mark center, face buttons right. Mark is branding only (not interactive).
 * Labels must match real shell bindings — never invent actions.
 */
export default function ButtonPromptFooter({
  screen,
  padFamily,
  status,
  hidden = false,
}: Props) {
  if (hidden) return null;

  const keys = padHintLabels(padFamily);
  const { left, right } = promptsForScreen(screen, keys);

  return (
    <footer className="button-prompt-footer is-bpm" aria-label="Controller prompts">
      <div className="button-prompt-bar is-bpm">
        <div className="button-prompt-cluster is-left">
          {left.map((p) => (
            <span key={`${p.glyph}-${p.label}`} className="button-prompt-item">
              <kbd
                className="button-prompt-glyph"
                data-pad={padFamily}
                data-glyph={p.kind ?? undefined}
              >
                {p.glyph}
              </kbd>
              <span className="button-prompt-label">{p.label}</span>
            </span>
          ))}
        </div>
        <div className="button-prompt-brand" aria-hidden="true">
          <VexisLogo
            variant="dark"
            layout="mark"
            size="sm"
            basePath={VEXIS_BRAND_BASE}
            alt=""
          />
        </div>
        <div className="button-prompt-cluster is-right">
          {right.map((p) => (
            <span key={`${p.glyph}-${p.label}`} className="button-prompt-item">
              <kbd
                className="button-prompt-glyph"
                data-pad={padFamily}
                data-glyph={p.kind ?? undefined}
              >
                {p.glyph}
              </kbd>
              <span className="button-prompt-label">{p.label}</span>
            </span>
          ))}
        </div>
      </div>
      {status ? (
        <p className="sr-only" aria-live="polite">
          {status}
        </p>
      ) : null}
    </footer>
  );
}

function promptsForScreen(
  screen: PromptScreen,
  keys: ReturnType<typeof padHintLabels>,
): { left: Prompt[]; right: Prompt[] } {
  // View (Select) alone → Account; View+Menu chord → Guide (same as Y).
  const view: Prompt = { glyph: keys.view, label: "Account", kind: "view" };
  const menu: Prompt = { glyph: keys.guide, label: "Menu", kind: "guide" };
  const chromeLeft = [view, menu];

  switch (screen) {
    case "detail":
      // Favorite + Host Co-Op are on-screen CTAs on Game Details (A Select).
      // Y falls through to Menu; X is not a Host Co-Op chord.
      return {
        left: chromeLeft,
        right: [
          { glyph: keys.confirm, label: "Launch" },
          { glyph: keys.back, label: "Back" },
        ],
      };
    case "store":
      // A / Select → Details; X → quick Install/Play (matches Library open-on-A).
      return {
        left: [
          ...chromeLeft,
          { glyph: keys.shoulders, label: "Tabs" },
          { glyph: keys.triggers, label: "Filter" },
        ],
        right: [
          { glyph: keys.confirm, label: "Details" },
          { glyph: keys.faceWest, label: "Install/Play" },
          { glyph: keys.back, label: "Back" },
        ],
      };
    case "storeDetail":
      return {
        left: chromeLeft,
        right: [
          { glyph: keys.confirm, label: "Select" },
          { glyph: keys.back, label: "Back" },
        ],
      };
    case "library":
      // Filters = LT/RT only; X = Sort By; Y falls through to Menu (left).
      return {
        left: [
          ...chromeLeft,
          { glyph: keys.shoulders, label: "Tabs" },
          { glyph: keys.triggers, label: "Filter" },
        ],
        right: [
          { glyph: keys.faceWest, label: "Sort by" },
          { glyph: keys.confirm, label: "Confirm" },
          { glyph: keys.back, label: "Back" },
        ],
      };
    case "system":
      return {
        left: chromeLeft,
        right: [
          { glyph: keys.confirm, label: "Select" },
          { glyph: keys.back, label: "Cancel" },
        ],
      };
    case "guide":
    case "notifications":
      return {
        left: chromeLeft,
        right: [
          { glyph: keys.confirm, label: "Select" },
          { glyph: keys.back, label: "Back" },
        ],
      };
    case "friends":
      // No DM open yet — A Select / X Options once a friend is highlighted
      // (highlight previews the thread and switches footer to `chat`).
      return {
        left: [
          ...chromeLeft,
          { glyph: keys.shoulders, label: "Tabs" },
          { glyph: keys.triggers, label: "Sections" },
        ],
        right: [
          { glyph: keys.confirm, label: "Select" },
          { glyph: keys.faceWest, label: "Options" },
          { glyph: keys.back, label: "Back" },
        ],
      };
    case "settings":
      // Left nav previews on focus; A (Select) / X / Right enter the right pane.
      return {
        left: chromeLeft,
        right: [
          { glyph: keys.confirm, label: "Select" },
          { glyph: keys.faceWest, label: "Enter" },
          { glyph: "D-pad →", label: "Enter" },
          { glyph: keys.back, label: "Close" },
        ],
      };
    case "chat":
      // DM open: A Message/OSK · Y Quick Chat · RS Scroll (highlight history) · X Options
      return {
        left: [
          ...chromeLeft,
          { glyph: keys.shoulders, label: "Tabs" },
          { glyph: keys.triggers, label: "Sections" },
        ],
        right: [
          { glyph: keys.confirm, label: "Message" },
          { glyph: keys.faceNorth, label: "Quick Chat" },
          { glyph: "RS", label: "Scroll" },
          { glyph: keys.faceWest, label: "Options" },
          { glyph: keys.back, label: "Back" },
        ],
      };
    case "account":
      return {
        left: chromeLeft,
        right: [
          { glyph: keys.confirm, label: "Select" },
          { glyph: keys.back, label: "Back" },
        ],
      };
    case "playing":
      return {
        left: chromeLeft,
        right: [
          { glyph: keys.guide, label: "Guide", kind: "guide" },
          { glyph: "Start+Select", label: "Fallback" },
          { glyph: "Ctrl+Shift+G", label: "Guide" },
        ],
      };
    case "wizard":
      return {
        left: [],
        right: [
          { glyph: keys.confirm, label: "Next" },
          { glyph: keys.back, label: "Back" },
        ],
      };
    case "osk":
      return {
        left: [
          { glyph: keys.start, label: "Done" },
          { glyph: keys.faceNorth, label: "Space" },
          { glyph: keys.triggerRight, label: "Symbols" },
          { glyph: keys.shoulders, label: "Caret" },
        ],
        right: [
          { glyph: keys.faceWest, label: "Backspace" },
          { glyph: keys.confirm, label: "Type" },
          { glyph: keys.back, label: "Close" },
        ],
      };
    case "home":
      // Resume CTA launches; Jump Back In tiles open Details.
      // View → Account; Y / Guide → Menu. Favorite / Host Co-Op on Details.
      return {
        left: chromeLeft,
        right: [
          { glyph: keys.confirm, label: "Select" },
          { glyph: keys.back, label: "Back" },
        ],
      };
    default:
      return {
        left: [...chromeLeft, { glyph: keys.shoulders, label: "Tabs" }],
        right: [
          { glyph: keys.confirm, label: "Select" },
          { glyph: keys.back, label: "Back" },
        ],
      };
  }
}
