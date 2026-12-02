import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { QUICK_CHAT_SLOT_COUNT } from "../lib/quickChat";

type Props = {
  open: boolean;
  slots: string[];
  onSend: (text: string) => void;
  onClose: () => void;
};

/**
 * Steam BPM–style Quick Chat radial — press/toggle to open (Y or Select),
 * RIGHT stick / D-pad to aim, A to send, Select again or B to close.
 * Hold-to-open was racing Select release and flashing the popup closed.
 */
export default function QuickChatRadial({
  open,
  slots,
  onSend,
  onClose,
}: Props) {
  /** null = no hover until right stick / D-pad aims. */
  const [active, setActive] = useState<number | null>(null);
  const activeRef = useRef<number | null>(null);
  activeRef.current = active;

  const items = useMemo(() => {
    return Array.from({ length: QUICK_CHAT_SLOT_COUNT }, (_, i) => {
      const text = slots[i]?.trim() || `Slot ${i + 1}`;
      const angle = (i / QUICK_CHAT_SLOT_COUNT) * Math.PI * 2 - Math.PI / 2;
      return { i, text, angle };
    });
  }, [slots]);

  useEffect(() => {
    if (!open) return;
    setActive(null);
  }, [open]);

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    let raf = 0;
    // Opening press (Y / Select) may still be down — ignore until release so
    // the same physical press cannot instantly toggle closed.
    let armCloseButtons = false;
    let prevSelect = true;
    let prevY = true;
    let prevConfirm = false;
    let prevBack = false;
    const prevDirs = { up: false, down: false, left: false, right: false };

    const tick = () => {
      const pads = navigator.getGamepads?.() ?? [];
      const pad = Array.from(pads).find((p) => p != null) ?? null;
      if (pad) {
        const buttons = pad.buttons;
        const axes = pad.axes;
        const selectHeld = Boolean(buttons[8]?.pressed);
        const yHeld = Boolean(buttons[3]?.pressed);
        const confirm = Boolean(buttons[0]?.pressed);
        const back = Boolean(buttons[1]?.pressed);
        // RIGHT stick (axes 2/3) — not left stick.
        const stickX = axes[2] ?? 0;
        const stickY = axes[3] ?? 0;
        const mag = Math.hypot(stickX, stickY);

        if (!armCloseButtons) {
          // Wait until the open chord is fully released.
          if (!selectHeld && !yHeld) {
            armCloseButtons = true;
            prevSelect = false;
            prevY = false;
          }
        } else {
          if (mag > 0.45) {
            let angle = Math.atan2(stickY, stickX);
            angle = angle + Math.PI / 2;
            if (angle < 0) angle += Math.PI * 2;
            const slot =
              Math.round((angle / (Math.PI * 2)) * QUICK_CHAT_SLOT_COUNT) %
              QUICK_CHAT_SLOT_COUNT;
            setActive(slot);
          } else {
            const up = Boolean(buttons[12]?.pressed);
            const down = Boolean(buttons[13]?.pressed);
            const left = Boolean(buttons[14]?.pressed);
            const right = Boolean(buttons[15]?.pressed);
            const step = (dir: "up" | "down" | "left" | "right") => {
              const map = { up: -1, down: 1, left: -1, right: 1 } as const;
              setActive((cur) => {
                const base = cur ?? 0;
                return (
                  (base + map[dir] + QUICK_CHAT_SLOT_COUNT) % QUICK_CHAT_SLOT_COUNT
                );
              });
            };
            if (up && !prevDirs.up) step("up");
            if (down && !prevDirs.down) step("down");
            if (left && !prevDirs.left) step("left");
            if (right && !prevDirs.right) step("right");
            prevDirs.up = up;
            prevDirs.down = down;
            prevDirs.left = left;
            prevDirs.right = right;
          }

          // Select or Y press again → close (toggle). Do not send on release.
          if ((selectHeld && !prevSelect) || (yHeld && !prevY)) {
            onClose();
            return;
          }
          if (confirm && !prevConfirm) {
            const idx = activeRef.current;
            const text = idx != null ? slots[idx]?.trim() : "";
            if (text) onSend(text);
            else onClose();
            return;
          }
          if (back && !prevBack) {
            onClose();
            return;
          }
          prevSelect = selectHeld;
          prevY = yHeld;
          prevConfirm = confirm;
          prevBack = back;
        }
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [open, slots, onSend, onClose]);

  if (!open || typeof document === "undefined") return null;

  /* Portal out of Friends page animate-fade-up transform so fixed overlay
     covers full chrome instead of the content box only. */
  return createPortal(
    <div
      className="quick-chat-radial"
      role="dialog"
      aria-modal="true"
      aria-label="Quick Chat"
      data-quick-chat="true"
    >
      <div className="quick-chat-radial-ring" aria-hidden>
        {items.map((item) => {
          const radius = 10.2;
          const x = Math.cos(item.angle) * radius;
          const y = Math.sin(item.angle) * radius;
          return (
            <button
              key={item.i}
              type="button"
              className={`quick-chat-slot ${active === item.i ? "is-active" : ""}`}
              style={{
                transform: `translate(calc(-50% + ${x}rem), calc(-50% + ${y}rem))`,
              }}
              data-console-focus={`quick-chat-${item.i}`}
              tabIndex={0}
              onClick={() => onSend(item.text)}
              onMouseEnter={() => setActive(item.i)}
            >
              {item.text}
            </button>
          );
        })}
        <div className="quick-chat-hub">
          <span>Quick Chat</span>
          <span className="quick-chat-hub-hint">
            {active == null
              ? "Aim · A send · Select/B close"
              : "A send · Select/B close"}
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
