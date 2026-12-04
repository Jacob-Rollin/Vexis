import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  playUiSfx,
  useGamepadNavigation,
  type GamepadFocusTarget,
} from "@retro-gaming/shared";
import {
  isConsoleFocusCandidate,
  toConsoleFocusTargets,
} from "../lib/consoleFocus";
import { useUpdatePromptBlocksPad } from "../lib/updatePromptPad";
import { AVATAR_POOL, type AvatarOption } from "../lib/avatars";
import AvatarPicker from "./AvatarPicker";

type Props = {
  open: boolean;
  selectedId: string | null;
  disabled?: boolean;
  onClose: () => void;
  /** Persist the chosen pool avatar (Convex). */
  onSelect: (avatar: AvatarOption) => void;
  onUploadCustom: (file: File | undefined) => void;
};

/**
 * Controller-friendly Choose Gamerpic popup (replaces inline Profile expand).
 * Portaled to document.body with its own pad loop — ConsoleShell clears shell
 * targets + marks xbox-shell inert so Profile chrome cannot stay focused.
 *
 * Selection is draft until A on a tile or A·Save applies via {@link onSelect}.
 * Focus harvest stays layout-only (no MutationObserver target re-scan).
 */
export default function AvatarPickerModal({
  open,
  selectedId,
  disabled,
  onClose,
  onSelect,
  onUploadCustom,
}: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [targets, setTargets] = useState<GamepadFocusTarget[]>([]);
  const [draftId, setDraftId] = useState<string | null>(selectedId);
  const [oskOpen, setOskOpen] = useState(false);
  const updateBlocksPad = useUpdatePromptBlocksPad();
  /**
   * Ignore residual A/B from the Profile “Change Avatar” press that opened us —
   * otherwise A re-clicks the already-selected tile and auto-closes, or B
   * dismisses before the user can browse.
   */
  const confirmArmedRef = useRef(false);
  const backArmedRef = useRef(false);
  const ignoreOverlayCloseUntilRef = useRef(0);
  const draftIdRef = useRef(draftId);
  draftIdRef.current = draftId;

  useEffect(() => {
    if (!open) return;
    setDraftId(selectedId);
  }, [open, selectedId]);

  useLayoutEffect(() => {
    if (!open) {
      setTargets([]);
      return;
    }
    const root = panelRef.current;
    if (!root) {
      setTargets([]);
      return;
    }
    const nodes = Array.from(
      root.querySelectorAll<HTMLElement>("[data-console-focus]"),
    ).filter(isConsoleFocusCandidate);
    setTargets(
      toConsoleFocusTargets(
        nodes,
        (el, i) => el.getAttribute("data-console-focus") || `avatar-picker-${i}`,
      ),
    );
    // draftId gates Save disabled → must re-harvest so Save enters pad targets.
  }, [open, disabled, draftId]);

  // OSK presence only — do not re-harvest focus targets via MutationObserver.
  useEffect(() => {
    if (!open) return;
    const check = () =>
      setOskOpen(Boolean(document.querySelector(".osk-overlay")));
    check();
    const mo = new MutationObserver(check);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [open]);

  useEffect(() => {
    if (!open) {
      confirmArmedRef.current = false;
      backArmedRef.current = false;
      return;
    }
    confirmArmedRef.current = false;
    backArmedRef.current = false;
    ignoreOverlayCloseUntilRef.current = Date.now() + 400;
    const t = window.setTimeout(() => {
      confirmArmedRef.current = true;
      backArmedRef.current = true;
    }, 450);
    return () => window.clearTimeout(t);
  }, [open]);

  function applyAvatar(avatar: AvatarOption) {
    if (disabled) return;
    setDraftId(avatar.id);
    onSelect(avatar);
  }

  function applyDraft() {
    const id = draftIdRef.current;
    if (!id || disabled) return;
    const avatar = AVATAR_POOL.find((a) => a.id === id);
    if (avatar) applyAvatar(avatar);
  }

  const preferredFocus =
    draftId != null
      ? `avatar-${draftId}`
      : selectedId != null
        ? `avatar-${selectedId}`
        : "avatar-picker-close";

  useGamepadNavigation({
    targets,
    enabled: open && targets.length > 0 && !updateBlocksPad && !oskOpen,
    mode: "spatial",
    wrap: true,
    // Stable key — do not remount pad when draft selection updates mid-browse.
    focusResetKey: open ? "avatar-picker" : null,
    initialFocusId: preferredFocus,
    onConfirm: (t) => {
      if (!confirmArmedRef.current) return false;
      const focusId = t.id || "";
      // Pad A on a pool tile applies immediately (same as A·Save).
      if (focusId.startsWith("avatar-")) {
        const id = focusId.slice("avatar-".length);
        const avatar = AVATAR_POOL.find((a) => a.id === id);
        if (avatar) applyAvatar(avatar);
        return false;
      }
      if (focusId === "avatar-picker-save") {
        applyDraft();
        return false;
      }
      // Cancel / Close / Upload: allow default .click().
    },
    onBack: () => {
      if (!backArmedRef.current) return false;
      playUiSfx("modalClose");
      onClose();
      return false;
    },
  });

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        if (!backArmedRef.current) return;
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const shell = document.querySelector(".xbox-shell");
    if (!(shell instanceof HTMLElement)) return;
    const prev = shell.inert;
    shell.inert = true;
    return () => {
      shell.inert = prev;
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  const canSave = Boolean(draftId) && !disabled;

  return createPortal(
    <div
      className="avatar-picker-overlay"
      role="presentation"
      data-avatar-picker="true"
      onClick={() => {
        if (Date.now() < ignoreOverlayCloseUntilRef.current) return;
        playUiSfx("modalClose");
        onClose();
      }}
    >
      <div
        className="avatar-picker-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="avatar-picker-title"
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="avatar-picker-top">
          <div>
            <h2 id="avatar-picker-title">Choose gamerpic</h2>
            <p className="avatar-picker-sub">
              Pick a pool avatar, then A · Save — or press A on a tile.
            </p>
          </div>
          <button
            type="button"
            className="settings-close"
            data-console-focus="avatar-picker-close"
            aria-label="Close"
            onClick={() => {
              playUiSfx("modalClose");
              onClose();
            }}
          >
            ×
          </button>
        </header>

        <div className="avatar-picker-body" data-console-scroll-y>
          <div className="avatar-picker-toolbar">
            <label
              className="console-ghost-btn cursor-pointer"
              data-console-focus="avatar-picker-upload"
            >
              Upload custom
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                disabled={disabled}
                onChange={(e) => {
                  onUploadCustom(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          </div>

          <AvatarPicker
            selectedId={draftId}
            disabled={disabled}
            onSelect={(avatar) => {
              // Mouse: select draft (enables Save). Pad A applies via onConfirm.
              setDraftId(avatar.id);
              playUiSfx("confirm");
            }}
          />
        </div>

        <footer className="avatar-picker-actions">
          <button
            type="button"
            className="console-ghost-btn"
            data-console-focus="avatar-picker-cancel"
            onClick={() => {
              playUiSfx("modalClose");
              onClose();
            }}
            disabled={disabled}
          >
            B · Cancel
          </button>
          <button
            type="button"
            className="console-cta"
            data-console-focus="avatar-picker-save"
            onClick={() => {
              playUiSfx("confirm");
              applyDraft();
            }}
            disabled={!canSave}
          >
            A · Save
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
