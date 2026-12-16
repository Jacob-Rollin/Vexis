import { useEffect } from "react";
import { createPortal } from "react-dom";

export type DiscSelectItem = {
  id: string;
  label: string;
  subtitle?: string;
};

type Props = {
  open: boolean;
  title?: string;
  discs: DiscSelectItem[];
  busy?: boolean;
  onPick: (id: string) => void;
  onClose: () => void;
};

/**
 * Pad-friendly multi-disc picker for Game Details Play.
 * Lists Disc 1…N; B / Cancel dismisses without launching.
 */
export default function DiscSelectModal({
  open,
  title = "Select disc",
  discs,
  busy = false,
  onPick,
  onClose,
}: Props) {
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="disc-select-backdrop"
      data-disc-select-modal
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="disc-select-modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="disc-select-head">
          <div className="disc-select-titles">
            <h2>{title}</h2>
            <p className="disc-select-hint">Choose which disc to launch</p>
          </div>
          <button
            type="button"
            className="disc-select-close console-focusable"
            data-console-focus="disc-select-cancel"
            onClick={() => {
              if (!busy) onClose();
            }}
          >
            Cancel
          </button>
        </div>
        <div className="disc-select-list" role="list">
          {discs.map((d) => (
            <button
              key={d.id}
              type="button"
              role="listitem"
              className="disc-select-item console-focusable"
              data-console-focus={`disc-select-${d.id}`}
              disabled={busy}
              onClick={() => {
                if (!busy) onPick(d.id);
              }}
            >
              <span className="disc-select-item-label">{d.label}</span>
              {d.subtitle ? (
                <span className="disc-select-item-meta">{d.subtitle}</span>
              ) : null}
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
