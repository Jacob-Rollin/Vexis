import { useEffect, useMemo, useRef, useState } from "react";
import { QUICK_CHAT_SLOT_COUNT } from "../lib/quickChat";

type Props = {
  open: boolean;
  slots: string[];
  onSend: (text: string) => void;
  onClose: () => void;
};

/**
 * Steam BPM Quick Chat radial — hold Select/View to open, stick/D-pad to aim,
 * release or A to send the highlighted slot.
 */
export default function QuickChatRadial({
  open,
  slots,
  onSend,
  onClose,
}: Props) {
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  activeRef.current = active;

  const items = useMemo(() => {
    const list = Array.from({ length: QUICK_CHAT_SLOT_COUNT }, (_, i) => {
      const text = slots[i]?.trim() || `Slot ${i + 1}`;
      const angle = (i / QUICK_CHAT_SLOT_COUNT) * Math.PI * 2 - Math.PI / 2;
      return { i, text, angle };
    });
    return list;
  }, [slots]);

  useEffect(() => {
    if (!open) return;
    setActive(0);
  }, [open]);

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    let raf = 0;
    let prevSelect = true; // already held when opened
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
        const confirm = Boolean(buttons[0]?.pressed);
        const back = Boolean(buttons[1]?.pressed);
        const stickX = axes[0] ?? 0;
        const stickY = axes[1] ?? 0;
        const mag = Math.hypot(stickX, stickY);

        if (mag > 0.45) {
          let angle = Math.atan2(stickY, stickX); // -PI..PI, 0 = east
          // Convert to UI angle (0 = north, clockwise).
          angle = angle + Math.PI / 2;
          if (angle < 0) angle += Math.PI * 2;
          const slot = Math.round((angle / (Math.PI * 2)) * QUICK_CHAT_SLOT_COUNT) %
            QUICK_CHAT_SLOT_COUNT;
          setActive(slot);
        } else {
          const up = Boolean(buttons[12]?.pressed) || stickY < -0.55;
          const down = Boolean(buttons[13]?.pressed) || stickY > 0.55;
          const left = Boolean(buttons[14]?.pressed) || stickX < -0.55;
          const right = Boolean(buttons[15]?.pressed) || stickX > 0.55;
          const step = (dir: "up" | "down" | "left" | "right") => {
            const map = { up: -1, down: 1, left: -1, right: 1 } as const;
            setActive(
              (cur) =>
                (cur + map[dir] + QUICK_CHAT_SLOT_COUNT) % QUICK_CHAT_SLOT_COUNT,
            );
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

        // Release Select → send highlighted slot (Steam BPM behavior).
        if (!selectHeld && prevSelect) {
          const text = slots[activeRef.current]?.trim();
          if (text) onSend(text);
          else onClose();
          return;
        }
        if (confirm && !prevConfirm) {
          const text = slots[activeRef.current]?.trim();
          if (text) onSend(text);
          else onClose();
          return;
        }
        if (back && !prevBack) {
          onClose();
          return;
        }
        prevSelect = selectHeld;
        prevConfirm = confirm;
        prevBack = back;
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [open, slots, onSend, onClose]);

  if (!open) return null;

  return (
    <div
      className="quick-chat-radial"
      role="dialog"
      aria-modal="true"
      aria-label="Quick Chat"
      data-quick-chat="true"
    >
      <div className="quick-chat-radial-ring" aria-hidden>
        {items.map((item) => {
          const radius = 7.2;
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
            >
              {item.text}
            </button>
          );
        })}
        <div className="quick-chat-hub">
          <span>Quick Chat</span>
          <span className="quick-chat-hub-hint">Release to send</span>
        </div>
      </div>
    </div>
  );
}
