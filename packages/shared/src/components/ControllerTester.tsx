import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { detectPadFamily, type PadFamily } from "../hooks/useGamepad";

/**
 * Live controller tester over pre-rendered sheet slices.
 * CRITICAL: do not draw SVG/path controller outlines — PNG + indigo rings only.
 */

export type ControllerLayout = "standard" | "symmetric";

export type ControllerTesterProps = {
  /** Directory with controller-*.png (web `/controllers`, desktop `./controllers`). */
  basePath?: string;
  /** Force a layout; omit to auto-pick Dual-Stick for PlayStation pads. */
  layout?: ControllerLayout;
  className?: string;
  /** Compact Settings embedding. */
  compact?: boolean;
};

type HotspotId =
  | "a"
  | "b"
  | "x"
  | "y"
  | "lb"
  | "rb"
  | "view"
  | "menu"
  | "guide"
  | "ls"
  | "rs"
  | "du"
  | "dd"
  | "dl"
  | "dr";

type Hotspot = {
  id: HotspotId;
  /** Button index in the Standard Gamepad map, or -1 for sticks-only. */
  button: number;
  x: number;
  y: number;
  /** Ring diameter as % of stage width. */
  r: number;
};

/**
 * Hotspot centers as % of trimmed PNG (from sheet glow analysis).
 * Adjust Alignment nudges these at runtime; defaults match the sliced art.
 */
/** Centers as % of shipped trimmed PNGs (652×473 / 652×466). */
const STANDARD_HOTSPOTS: Hotspot[] = [
  { id: "guide", button: 16, x: 50.0, y: 15.0, r: 8.5 },
  { id: "y", button: 3, x: 76.6, y: 20.2, r: 6.5 },
  { id: "lb", button: 4, x: 25.0, y: 8.0, r: 7.5 },
  { id: "rb", button: 5, x: 75.0, y: 7.5, r: 7.5 },
  { id: "view", button: 8, x: 42.3, y: 29.4, r: 4.5 },
  { id: "menu", button: 9, x: 57.7, y: 29.7, r: 4.5 },
  { id: "x", button: 2, x: 69.6, y: 29.7, r: 6.5 },
  { id: "b", button: 1, x: 83.6, y: 29.8, r: 6.5 },
  { id: "a", button: 0, x: 76.6, y: 39.4, r: 6.5 },
  { id: "ls", button: 10, x: 23.2, y: 29.7, r: 11 },
  { id: "rs", button: 11, x: 63.6, y: 50.4, r: 11 },
  { id: "du", button: 12, x: 36.4, y: 44.0, r: 5.5 },
  { id: "dd", button: 13, x: 36.4, y: 58.6, r: 5.5 },
  { id: "dl", button: 14, x: 29.4, y: 51.3, r: 5.5 },
  { id: "dr", button: 15, x: 43.4, y: 51.3, r: 5.5 },
];

const SYMMETRIC_HOTSPOTS: Hotspot[] = [
  { id: "lb", button: 4, x: 28.1, y: 6.5, r: 7.5 },
  { id: "rb", button: 5, x: 71.8, y: 6.5, r: 7.5 },
  { id: "y", button: 3, x: 78.7, y: 19.3, r: 6.5 },
  { id: "du", button: 12, x: 20.6, y: 22.4, r: 5.5 },
  { id: "x", button: 2, x: 71.9, y: 29.2, r: 6.5 },
  { id: "b", button: 1, x: 85.6, y: 29.2, r: 6.5 },
  { id: "dl", button: 14, x: 15.3, y: 29.9, r: 5.5 },
  { id: "dr", button: 15, x: 26.0, y: 29.9, r: 5.5 },
  { id: "a", button: 0, x: 78.7, y: 38.9, r: 6.5 },
  { id: "dd", button: 13, x: 20.6, y: 37.4, r: 5.5 },
  { id: "view", button: 8, x: 31.9, y: 35.5, r: 4.5 },
  { id: "menu", button: 9, x: 68.0, y: 35.5, r: 4.5 },
  { id: "guide", button: 16, x: 49.9, y: 49.1, r: 8.5 },
  { id: "ls", button: 10, x: 35.2, y: 51.7, r: 11 },
  { id: "rs", button: 11, x: 64.7, y: 51.7, r: 11 },
];

/** LT / RT bar anchors (%). */
const TRIGGER_BARS: Record<
  ControllerLayout,
  { lt: { x: number; y: number }; rt: { x: number; y: number } }
> = {
  standard: { lt: { x: 17.0, y: 6.5 }, rt: { x: 83.0, y: 6.5 } },
  symmetric: { lt: { x: 22.5, y: 5.5 }, rt: { x: 77.5, y: 5.5 } },
};

type PadSnapshot = {
  pressed: Record<number, boolean>;
  values: Record<number, number>;
  axes: [number, number, number, number];
  family: PadFamily;
  id: string | null;
};

const EMPTY_PAD: PadSnapshot = {
  pressed: {},
  values: {},
  axes: [0, 0, 0, 0],
  family: "generic",
  id: null,
};

function resolveSrc(layout: ControllerLayout, basePath: string): string {
  const file =
    layout === "standard"
      ? "controller-standard.png"
      : "controller-symmetric.png";
  return `${basePath.replace(/\/+$/, "")}/${file}`;
}

function shortPadId(id: string): string {
  const cut = id.split("(")[0]?.trim() || id;
  return cut.length > 40 ? `${cut.slice(0, 38)}…` : cut;
}

export function ControllerTester({
  basePath = "/controllers",
  layout: layoutProp,
  className,
  compact,
}: ControllerTesterProps) {
  const [pad, setPad] = useState<PadSnapshot>(EMPTY_PAD);
  const [layoutOverride, setLayoutOverride] = useState<ControllerLayout | null>(
    null,
  );
  const [align, setAlign] = useState(false);
  const [nudge, setNudge] = useState({ x: 0, y: 0 });
  const [dragId, setDragId] = useState<HotspotId | null>(null);
  const [manualOffsets, setManualOffsets] = useState<
    Partial<Record<HotspotId, { x: number; y: number }>>
  >({});
  const stageRef = useRef<HTMLDivElement>(null);

  const autoLayout: ControllerLayout =
    pad.family === "playstation" ? "symmetric" : "standard";
  const layout = layoutProp ?? layoutOverride ?? autoLayout;

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const list = navigator.getGamepads?.() ?? [];
      let next: PadSnapshot = EMPTY_PAD;
      for (let i = 0; i < list.length; i++) {
        const g = list[i];
        if (!g) continue;
        const pressed: Record<number, boolean> = {};
        const values: Record<number, number> = {};
        g.buttons.forEach((btn, idx) => {
          if (btn.pressed || btn.value > 0.08) {
            pressed[idx] = btn.pressed || btn.value > 0.45;
            values[idx] = btn.value;
          }
        });
        next = {
          pressed,
          values,
          axes: [
            g.axes[0] ?? 0,
            g.axes[1] ?? 0,
            g.axes[2] ?? 0,
            g.axes[3] ?? 0,
          ],
          family: detectPadFamily(g),
          id: g.id,
        };
        break;
      }
      setPad(next);
      raf = window.requestAnimationFrame(tick);
    };
    const wake = () => {
      void navigator.getGamepads?.();
    };
    window.addEventListener("gamepadconnected", wake);
    window.addEventListener("gamepaddisconnected", wake);
    raf = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("gamepadconnected", wake);
      window.removeEventListener("gamepaddisconnected", wake);
    };
  }, []);

  const hotspots = useMemo(() => {
    const base = layout === "standard" ? STANDARD_HOTSPOTS : SYMMETRIC_HOTSPOTS;
    return base.map((h) => {
      const manual = manualOffsets[h.id];
      return {
        ...h,
        x: h.x + nudge.x + (manual?.x ?? 0),
        y: h.y + nudge.y + (manual?.y ?? 0),
      };
    });
  }, [layout, nudge, manualOffsets]);

  const triggers = TRIGGER_BARS[layout];
  const lt = pad.values[6] ?? (pad.pressed[6] ? 1 : 0);
  const rt = pad.values[7] ?? (pad.pressed[7] ? 1 : 0);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>, id: HotspotId) => {
    if (!align) return;
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    setDragId(id);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!align || !dragId || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    const base = (layout === "standard" ? STANDARD_HOTSPOTS : SYMMETRIC_HOTSPOTS).find(
      (h) => h.id === dragId,
    );
    if (!base) return;
    setManualOffsets((prev) => ({
      ...prev,
      [dragId]: {
        x: x - base.x - nudge.x,
        y: y - base.y - nudge.y,
      },
    }));
  };

  const onPointerUp = () => setDragId(null);

  const ls = hotspots.find((h) => h.id === "ls");
  const rs = hotspots.find((h) => h.id === "rs");
  const stickTravel = 3.2; // % of stage

  return (
    <div
      className={`vx-ctl-tester${compact ? " is-compact" : ""}${className ? ` ${className}` : ""}`}
    >
      <div className="vx-ctl-toolbar">
        <div className="vx-ctl-seg" role="group" aria-label="Controller layout">
          {(
            [
              ["standard", "Standard"],
              ["symmetric", "Dual-Stick"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={layout === id ? "is-active" : ""}
              data-console-focus={`ctl-layout-${id}`}
              aria-pressed={layout === id}
              onClick={() => setLayoutOverride(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="vx-ctl-meta">
          {pad.id
            ? `${shortPadId(pad.id)} · ${pad.family}`
            : "No pad · press any button"}
          {layoutOverride == null && pad.family === "playstation"
            ? " · PS → Dual-Stick"
            : null}
        </p>
      </div>

      <div
        ref={stageRef}
        className="vx-ctl-stage"
        style={{
          aspectRatio: layout === "standard" ? "652 / 473" : "652 / 466",
        }}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <img
          src={resolveSrc(layout, basePath)}
          alt={
            layout === "standard"
              ? "Standard controller layout"
              : "Dual-stick controller layout"
          }
          draggable={false}
        />
        <div className="vx-ctl-overlay" aria-hidden>
          {hotspots.map((h) => {
            const lit =
              h.button >= 0 ? Boolean(pad.pressed[h.button]) : false;
            return (
              <div
                key={h.id}
                className={`vx-ctl-ring${lit ? " is-lit" : ""}${align ? " is-cal" : ""}`}
                style={{
                  left: `${h.x}%`,
                  top: `${h.y}%`,
                  // CSS custom prop for diameter
                  ["--r" as string]: `${h.r}%`,
                }}
                onPointerDown={(e) => onPointerDown(e, h.id)}
              />
            );
          })}

          {ls ? (
            <span
              className="vx-ctl-stick-dot"
              style={{
                left: `${ls.x + pad.axes[0] * stickTravel}%`,
                top: `${ls.y + pad.axes[1] * stickTravel}%`,
                opacity: Math.hypot(pad.axes[0], pad.axes[1]) > 0.08 ? 1 : 0.35,
              }}
            />
          ) : null}
          {rs ? (
            <span
              className="vx-ctl-stick-dot"
              style={{
                left: `${rs.x + pad.axes[2] * stickTravel}%`,
                top: `${rs.y + pad.axes[3] * stickTravel}%`,
                opacity: Math.hypot(pad.axes[2], pad.axes[3]) > 0.08 ? 1 : 0.35,
              }}
            />
          ) : null}

          <div
            className="vx-ctl-trigger-bar"
            style={{ left: `${triggers.lt.x + nudge.x}%`, top: `${triggers.lt.y + nudge.y}%` }}
            title="LT / L2"
          >
            <span style={{ height: `${Math.round(lt * 100)}%` }} />
          </div>
          <div
            className="vx-ctl-trigger-bar"
            style={{ left: `${triggers.rt.x + nudge.x}%`, top: `${triggers.rt.y + nudge.y}%` }}
            title="RT / R2"
          >
            <span style={{ height: `${Math.round(rt * 100)}%` }} />
          </div>
        </div>
      </div>

      <div className="vx-ctl-footer">
        <label className="vx-ctl-align">
          <input
            type="checkbox"
            checked={align}
            data-console-focus="ctl-adjust-align"
            onChange={(e) => setAlign(e.target.checked)}
          />
          Adjust Alignment
        </label>
        {align ? (
          <div className="vx-ctl-nudge">
            <span>
              nudge {nudge.x.toFixed(1)},{nudge.y.toFixed(1)}
            </span>
            <button
              type="button"
              data-console-focus="ctl-nudge-left"
              onClick={() => setNudge((n) => ({ ...n, x: n.x - 0.5 }))}
            >
              ←
            </button>
            <button
              type="button"
              data-console-focus="ctl-nudge-right"
              onClick={() => setNudge((n) => ({ ...n, x: n.x + 0.5 }))}
            >
              →
            </button>
            <button
              type="button"
              data-console-focus="ctl-nudge-up"
              onClick={() => setNudge((n) => ({ ...n, y: n.y - 0.5 }))}
            >
              ↑
            </button>
            <button
              type="button"
              data-console-focus="ctl-nudge-down"
              onClick={() => setNudge((n) => ({ ...n, y: n.y + 0.5 }))}
            >
              ↓
            </button>
            <button
              type="button"
              data-console-focus="ctl-nudge-reset"
              onClick={() => {
                setNudge({ x: 0, y: 0 });
                setManualOffsets({});
              }}
            >
              Reset
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
