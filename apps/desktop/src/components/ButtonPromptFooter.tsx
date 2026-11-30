import type { PadFamily } from "@retro-gaming/shared";
import { padHintLabels } from "@retro-gaming/shared";

export type PromptScreen =
  | "home"
  | "library"
  | "detail"
  | "guide"
  | "friends"
  | "settings"
  | "chat"
  | "account"
  | "playing"
  | "wizard"
  | "osk";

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
};

/**
 * Translucent Xbox/PS-style button-prompt bar.
 * Glyphs follow the connected pad family; labels update by shell screen.
 */
export default function ButtonPromptFooter({
  screen,
  padFamily,
  status,
  hidden = false,
}: Props) {
  if (hidden) return null;

  const keys = padHintLabels(padFamily);
  const prompts = promptsForScreen(screen, keys);

  return (
    <footer className="button-prompt-footer" aria-label="Controller prompts">
      <div className="button-prompt-bar">
        {prompts.map((p) => (
          <span key={`${p.glyph}-${p.label}`} className="button-prompt-item">
            <kbd className="button-prompt-glyph" data-pad={padFamily}>
              {p.glyph}
            </kbd>
            <span className="button-prompt-label">{p.label}</span>
          </span>
        ))}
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
): Prompt[] {
  switch (screen) {
    case "detail":
      return [
        { glyph: keys.confirm, label: "Launch" },
        { glyph: keys.back, label: "Back" },
        { glyph: keys.shoulders, label: "Tabs" },
        { glyph: keys.guide, label: "Guide" },
      ];
    case "library":
      return [
        { glyph: keys.confirm, label: "Open" },
        { glyph: keys.back, label: "Back" },
        { glyph: keys.shoulders, label: "Tabs" },
        { glyph: keys.guide, label: "Guide" },
      ];
    case "guide":
      return [
        { glyph: keys.confirm, label: "Select" },
        { glyph: keys.back, label: "Close" },
        { glyph: keys.guide, label: "Close" },
      ];
    case "friends":
      return [
        { glyph: keys.confirm, label: "Chat" },
        { glyph: keys.back, label: "Close" },
        { glyph: keys.shoulders, label: "Tabs" },
        { glyph: keys.guide, label: "Guide" },
      ];
    case "settings":
      return [
        { glyph: keys.confirm, label: "Toggle" },
        { glyph: keys.back, label: "Close" },
        { glyph: keys.shoulders, label: "Tabs" },
      ];
    case "chat":
      return [
        { glyph: keys.confirm, label: "Select" },
        { glyph: keys.back, label: "Home" },
        { glyph: keys.shoulders, label: "Tabs" },
        { glyph: keys.guide, label: "Guide" },
      ];
    case "account":
      return [
        { glyph: keys.confirm, label: "Select" },
        { glyph: keys.back, label: "Home" },
        { glyph: keys.shoulders, label: "Tabs" },
        { glyph: keys.guide, label: "Guide" },
      ];
    case "playing":
      return [
        { glyph: keys.guide, label: "Guide menu" },
        { glyph: "Select+Start", label: "Exit game" },
      ];
    case "wizard":
      return [
        { glyph: keys.confirm, label: "Continue" },
        { glyph: keys.back, label: "Back" },
      ];
    case "osk":
      return [
        { glyph: keys.confirm, label: "Key" },
        { glyph: keys.back, label: "Close" },
      ];
    case "home":
    default:
      return [
        { glyph: keys.confirm, label: "Select" },
        { glyph: keys.back, label: "Back" },
        { glyph: faceY(keys), label: "Friends" },
        { glyph: keys.shoulders, label: "Tabs" },
        { glyph: keys.guide, label: "Guide" },
      ];
  }
}

/** Y / △ face label (Guide fallback also opens Friends via Guide). */
function faceY(keys: ReturnType<typeof padHintLabels>): string {
  // padHintLabels.guide is "Guide / Y" or "PS / △" — extract the face glyph.
  if (keys.guide.includes("△")) return "△";
  if (keys.guide.includes("Y")) return "Y";
  return "Y";
}
