import type { PadFamily } from "@retro-gaming/shared";
import { padHintLabels, VexisLogo } from "@retro-gaming/shared";
import { VEXIS_BRAND_BASE } from "../lib/assets";

export type PromptScreen =
  | "home"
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
};

type Props = {
  screen: PromptScreen;
  padFamily: PadFamily;
  /** Optional live status line (screen reader + quiet meta). */
  status?: string;
  hidden?: boolean;
  /** When false, omit X Host Co-Op on home/detail (non-allowlisted). */
  hostCoOpAvailable?: boolean;
};

/**
 * Persistent BPM-style prompt bar: Guide/MENU left, brand mark center,
 * face buttons right. Mark is branding only (not interactive).
 * Labels must match real shell bindings — never invent actions.
 */
export default function ButtonPromptFooter({
  screen,
  padFamily,
  status,
  hidden = false,
  hostCoOpAvailable = false,
}: Props) {
  if (hidden) return null;

  const keys = padHintLabels(padFamily);
  const { left, right } = promptsForScreen(screen, keys, {
    hostCoOpAvailable,
  });

  return (
    <footer className="button-prompt-footer is-bpm" aria-label="Controller prompts">
      <div className="button-prompt-bar is-bpm">
        <div className="button-prompt-cluster is-left">
          {left.map((p) => (
            <span key={`${p.glyph}-${p.label}`} className="button-prompt-item">
              <kbd className="button-prompt-glyph" data-pad={padFamily}>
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
              <kbd className="button-prompt-glyph" data-pad={padFamily}>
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
  opts: { hostCoOpAvailable: boolean },
): { left: Prompt[]; right: Prompt[] } {
  const menu: Prompt = { glyph: keys.guide, label: "Menu" };

  switch (screen) {
    case "detail": {
      const right: Prompt[] = [
        { glyph: keys.confirm, label: "Launch" },
        { glyph: keys.faceNorth, label: "Favorite" },
      ];
      if (opts.hostCoOpAvailable) {
        right.push({ glyph: keys.faceWest, label: "Host Co-Op" });
      }
      right.push({ glyph: keys.back, label: "Back" });
      return { left: [menu], right };
    }
    case "library":
      return {
        left: [
          menu,
          { glyph: keys.shoulders, label: "Tabs" },
          { glyph: keys.triggers, label: "Filter" },
        ],
        right: [
          { glyph: keys.faceWest, label: "Filter" },
          { glyph: keys.faceNorth, label: "Sort by" },
          { glyph: keys.confirm, label: "Confirm" },
          { glyph: keys.back, label: "Back" },
        ],
      };
    case "system":
      return {
        left: [menu],
        right: [
          { glyph: keys.confirm, label: "Select" },
          { glyph: keys.back, label: "Cancel" },
        ],
      };
    case "guide":
    case "notifications":
      return {
        left: [menu],
        right: [
          { glyph: keys.confirm, label: "Select" },
          { glyph: keys.back, label: "Back" },
        ],
      };
    case "friends":
      return {
        left: [
          menu,
          { glyph: keys.shoulders, label: "Tabs" },
          { glyph: keys.triggers, label: "Sections" },
        ],
        right: [
          { glyph: keys.faceWest, label: "Options" },
          { glyph: keys.confirm, label: "Options" },
          { glyph: keys.back, label: "Back" },
        ],
      };
    case "settings":
      return {
        left: [menu],
        right: [
          { glyph: keys.confirm, label: "Select" },
          { glyph: keys.back, label: "Close" },
        ],
      };
    case "chat":
      return {
        left: [
          menu,
          { glyph: keys.shoulders, label: "Tabs" },
          { glyph: keys.triggers, label: "Sections" },
        ],
        right: [
          { glyph: "D-pad", label: "Scroll" },
          { glyph: "Select", label: "Hold Quick Chat" },
          { glyph: keys.confirm, label: "Keyboard" },
          { glyph: keys.start, label: "Send" },
          { glyph: keys.back, label: "Back" },
        ],
      };
    case "account":
      return {
        left: [menu],
        right: [
          { glyph: keys.confirm, label: "Select" },
          { glyph: keys.back, label: "Back" },
        ],
      };
    case "playing":
      return {
        left: [menu],
        right: [
          { glyph: keys.guide, label: "Guide" },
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
          { glyph: keys.faceNorth, label: "Caps" },
          { glyph: keys.shoulders, label: "Caret" },
        ],
        right: [
          { glyph: keys.faceWest, label: "Backspace" },
          { glyph: keys.confirm, label: "Type" },
          { glyph: keys.back, label: "Close" },
        ],
      };
    case "home": {
      // Resume CTA launches; Jump Back In / Library tiles open Details.
      const right: Prompt[] = [
        { glyph: keys.confirm, label: "Select" },
        { glyph: keys.faceNorth, label: "Favorite" },
      ];
      if (opts.hostCoOpAvailable) {
        right.push({ glyph: keys.faceWest, label: "Host Co-Op" });
      }
      right.push({ glyph: keys.back, label: "Back" });
      return { left: [menu], right };
    }
    default:
      return {
        left: [menu, { glyph: keys.shoulders, label: "Tabs" }],
        right: [
          { glyph: keys.confirm, label: "Select" },
          { glyph: keys.back, label: "Back" },
        ],
      };
  }
}
