import { useEffect, useState } from "react";

export const UPDATE_PROMPT_EVENT = "vexis:update-prompt";

/**
 * Module flag so late subscribers (e.g. ConsoleShell mounting while the update
 * toast is already interactive) adopt the current block state — the custom
 * event alone only fires on transitions.
 */
let updatePromptBlocking = false;

export function getUpdatePromptBlocking(): boolean {
  return updatePromptBlocking;
}

export function setUpdatePromptBlocking(blocking: boolean): void {
  updatePromptBlocking = blocking;
}

export function dispatchUpdatePromptBlocking(blocking: boolean): void {
  setUpdatePromptBlocking(blocking);
  window.dispatchEvent(
    new CustomEvent(UPDATE_PROMPT_EVENT, {
      detail: { blocking },
    }),
  );
}

/**
 * True while UpdatePrompt owns pad (available / ready / error actions).
 * Disables shell / Who's Playing / auth spatial nav underneath.
 */
export function useUpdatePromptBlocksPad(): boolean {
  const [blocks, setBlocks] = useState(getUpdatePromptBlocking);

  useEffect(() => {
    setBlocks(getUpdatePromptBlocking());
    const onUpdatePrompt = (e: Event) => {
      const detail = (e as CustomEvent<{ blocking?: boolean }>).detail;
      const next = Boolean(detail?.blocking);
      setUpdatePromptBlocking(next);
      setBlocks(next);
    };
    window.addEventListener(UPDATE_PROMPT_EVENT, onUpdatePrompt);
    return () =>
      window.removeEventListener(UPDATE_PROMPT_EVENT, onUpdatePrompt);
  }, []);

  return blocks;
}
