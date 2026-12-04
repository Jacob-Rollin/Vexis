/**
 * Auto-update corner toast / centered modal — disabled.
 * Updates are driven from System → About (check / download / Restart & install).
 * Keep this module so App can stop mounting without chasing leftover imports;
 * pad-block hooks in updatePromptPad stay inert while nothing dispatches.
 */
export { UPDATE_PROMPT_EVENT } from "./lib/updatePromptPad";

export default function UpdatePrompt() {
  return null;
}
