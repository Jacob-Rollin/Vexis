import { useEffect, useMemo, useState } from "react";
import {
  detectPadFamily,
  padHintLabels,
  type PadFamily,
} from "@retro-gaming/shared";

type PadInfo = {
  index: number;
  id: string;
  mapping: string;
  buttons: number;
  axes: number;
  family: PadFamily;
};

type PressedMap = Record<number, boolean>;

const LABEL_PREF_KEY = "vexis.controllerLabelPref";
type LabelPref = "auto" | "xbox" | "playstation";

type Props = {
  compact?: boolean;
};

/** Console-shell bindings shown in the Warframe-style mapping layout. */
const SHELL_MAP = {
  leftStick: "Navigate",
  rightStick: "—",
  dpad: {
    up: "Focus up",
    down: "Focus down",
    left: "Focus left",
    right: "Focus right",
  },
  face: {
    a: { action: "Confirm / Play", detail: "Activate tile · open OSK on text" },
    b: { action: "Back / Close", detail: "Close overlay or OSK" },
    x: { action: "—", detail: "Reserved" },
    y: { action: "Quick Access (fallback)", detail: "Guide / PS when OS hides Guide" },
  },
  shoulders: {
    lb: { action: "Previous menu", detail: "Cycle primary tabs left" },
    rb: { action: "Next menu", detail: "Cycle primary tabs right" },
    lt: { action: "—", detail: "Unused in shell" },
    rt: { action: "—", detail: "Unused in shell" },
  },
  misc: {
    view: { action: "—", detail: "Unused in shell" },
    menu: { action: "—", detail: "Unused in shell" },
    guide: {
      action: "Quick Access",
      detail: "Xbox Guide / PS — Vexis owns Guide when enabled",
    },
  },
} as const;

export default function ControllersPanel({ compact }: Props) {
  const [pads, setPads] = useState<PadInfo[]>([]);
  const [pressed, setPressed] = useState<PressedMap>({});
  const [lastInput, setLastInput] = useState<string>("—");
  const [labelPref, setLabelPref] = useState<LabelPref>(() => {
    try {
      const v = localStorage.getItem(LABEL_PREF_KEY);
      if (v === "xbox" || v === "playstation" || v === "auto") return v;
    } catch {
      // ignore
    }
    return "auto";
  });
  const [focusBind, setFocusBind] = useState<string | null>("lb");

  useEffect(() => {
    let raf = 0;

    const refresh = () => {
      const list = navigator.getGamepads?.() ?? [];
      const next: PadInfo[] = [];
      const press: PressedMap = {};
      let hit: string | null = null;

      Array.from(list).forEach((pad, index) => {
        if (!pad) return;
        next.push({
          index,
          id: pad.id,
          mapping: pad.mapping || "standard",
          buttons: pad.buttons.length,
          axes: pad.axes.length,
          family: detectPadFamily(pad),
        });
        pad.buttons.forEach((btn, i) => {
          if (btn.pressed) {
            press[i] = true;
            hit = `P${index + 1} · Button ${i}`;
          }
        });
        pad.axes.forEach((axis, i) => {
          if (Math.abs(axis) > 0.55) {
            hit = `P${index + 1} · Axis ${i} (${axis.toFixed(2)})`;
          }
        });
      });

      setPads(next);
      setPressed(press);
      if (hit) setLastInput(hit);
      raf = window.requestAnimationFrame(refresh);
    };

    const onConnect = () => setLastInput("Controller connected");
    const onDisconnect = () => setLastInput("Controller disconnected");
    window.addEventListener("gamepadconnected", onConnect);
    window.addEventListener("gamepaddisconnected", onDisconnect);
    raf = window.requestAnimationFrame(refresh);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("gamepadconnected", onConnect);
      window.removeEventListener("gamepaddisconnected", onDisconnect);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LABEL_PREF_KEY, labelPref);
    } catch {
      // ignore
    }
  }, [labelPref]);

  const detectedFamily: PadFamily = pads[0]?.family ?? "generic";
  const viewFamily: PadFamily =
    labelPref === "auto"
      ? detectedFamily === "generic"
        ? "xbox"
        : detectedFamily
      : labelPref;

  const hints = padHintLabels(viewFamily);
  const isPs = viewFamily === "playstation";

  const faceGlyph = useMemo(
    () =>
      isPs
        ? { a: "×", b: "○", x: "□", y: "△" }
        : { a: "A", b: "B", x: "X", y: "Y" },
    [isPs],
  );

  const shoulderGlyph = {
    lb: isPs ? "L1" : "LB",
    rb: isPs ? "R1" : "RB",
    lt: isPs ? "L2" : "LT",
    rt: isPs ? "R2" : "RT",
  };

  return (
    <div className={compact ? "cmap-root is-compact" : "cmap-root screen-pad animate-fade-up"}>
      {!compact && (
        <div className="cmap-intro">
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
            Controllers
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">
            Pads & mapping
          </h1>
        </div>
      )}

      <div className="cmap-toolbar">
        <p className="cmap-config-label">Official configuration · Console UI</p>
        <div className="controllers-seg" role="group" aria-label="Button label style">
          {(
            [
              ["auto", "Auto"],
              ["xbox", "Xbox"],
              ["playstation", "PlayStation"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={labelPref === id ? "is-active" : ""}
              onClick={() => setLabelPref(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* —— Warframe-style: callouts + central line-art pad —— */}
      <div className="cmap-stage">
        <aside className="cmap-callouts is-left" aria-label="Left shoulder bindings">
          <CalloutRow
            glyph={shoulderGlyph.lb}
            action={SHELL_MAP.shoulders.lb.action}
            active={focusBind === "lb" || pressed[4]}
            lit={pressed[4]}
            onFocus={() => setFocusBind("lb")}
          />
          <CalloutRow
            glyph={shoulderGlyph.lt}
            action={SHELL_MAP.shoulders.lt.action}
            active={focusBind === "lt" || pressed[6]}
            lit={pressed[6]}
            onFocus={() => setFocusBind("lt")}
          />
          <CalloutRow
            glyph={isPs ? "Share" : "⧉"}
            action={SHELL_MAP.misc.view.action}
            active={focusBind === "view" || pressed[8]}
            lit={pressed[8]}
            onFocus={() => setFocusBind("view")}
          />
        </aside>

        <div className="cmap-diagram">
          <GenericPadDiagram
            pressed={pressed}
            face={faceGlyph}
            shoulders={shoulderGlyph}
            highlight={focusBind}
          />
          <p className="cmap-diagram-caption">
            Generic pad · no trademark logos
            {pads[0] ? ` · ${pads[0].family}` : " · no pad detected"}
          </p>
        </div>

        <aside className="cmap-callouts is-right" aria-label="Right shoulder bindings">
          <CalloutRow
            glyph={shoulderGlyph.rb}
            action={SHELL_MAP.shoulders.rb.action}
            active={focusBind === "rb" || pressed[5]}
            lit={pressed[5]}
            onFocus={() => setFocusBind("rb")}
            align="right"
          />
          <CalloutRow
            glyph={shoulderGlyph.rt}
            action={SHELL_MAP.shoulders.rt.action}
            active={focusBind === "rt" || pressed[7]}
            lit={pressed[7]}
            onFocus={() => setFocusBind("rt")}
            align="right"
          />
          <CalloutRow
            glyph={isPs ? "Options" : "☰"}
            action={SHELL_MAP.misc.menu.action}
            active={focusBind === "menu" || pressed[9]}
            lit={pressed[9]}
            onFocus={() => setFocusBind("menu")}
            align="right"
          />
        </aside>
      </div>

      {/* —— Bottom columns: sticks / D-pad / face —— */}
      <div className="cmap-columns">
        <section className="cmap-col">
          <h2>Left joystick</h2>
          <p className="cmap-col-action">{SHELL_MAP.leftStick}</p>
          <p className="cmap-col-hint">L3 unused</p>
        </section>

        <section className="cmap-col">
          <h2>Directional pad</h2>
          <ul className="cmap-dpad-list">
            {(
              [
                ["↑", SHELL_MAP.dpad.up, 12],
                ["↓", SHELL_MAP.dpad.down, 13],
                ["←", SHELL_MAP.dpad.left, 14],
                ["→", SHELL_MAP.dpad.right, 15],
              ] as const
            ).map(([arrow, label, btn]) => (
              <li key={arrow} className={pressed[btn] ? "is-lit" : ""}>
                <span className="cmap-dpad-arrow" aria-hidden>
                  {arrow}
                </span>
                <span>{label}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="cmap-col">
          <h2>Right joystick</h2>
          <p className="cmap-col-action">{SHELL_MAP.rightStick}</p>
          <p className="cmap-col-hint">R3 unused</p>
        </section>

        <section className="cmap-col">
          <h2>
            {faceGlyph.a}, {faceGlyph.b}, {faceGlyph.x}, {faceGlyph.y}
          </h2>
          <ul className="cmap-face-list">
            {(
              [
                ["a", 0, "is-a"],
                ["b", 1, "is-b"],
                ["x", 2, "is-x"],
                ["y", 3, "is-y"],
              ] as const
            ).map(([key, btn, tone]) => {
              const row = SHELL_MAP.face[key];
              return (
                <li key={key}>
                  <button
                    type="button"
                    className={`cmap-face-row ${pressed[btn] ? "is-lit" : ""} ${
                      focusBind === key ? "is-active" : ""
                    }`}
                    onClick={() => setFocusBind(key)}
                  >
                    <span className={`cmap-face-dot ${tone}`} aria-hidden>
                      {faceGlyph[key]}
                    </span>
                    <span className="cmap-face-text">
                      <span className="cmap-face-action">{row.action}</span>
                      <span className="cmap-face-detail">{row.detail}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <div className="cmap-footer">
        <div className="cmap-detected">
          {pads.length === 0 ? (
            <span>No controller · press any button to wake</span>
          ) : (
            pads.map((pad) => (
              <span key={`${pad.index}-${pad.id}`}>
                P{pad.index + 1}: {shortPadId(pad.id)} ({pad.family})
              </span>
            ))
          )}
        </div>
        <div className="cmap-hints">
          <span>
            <kbd>{hints.confirm}</kbd> Select
          </span>
          <span>
            <kbd>{hints.back}</kbd> Back
          </span>
          <span>
            <kbd>
              {hints.shoulderLeft}/{hints.shoulderRight}
            </kbd>{" "}
            Menu
          </span>
          <span className="cmap-live">Live: {lastInput}</span>
        </div>
      </div>

      <div className="cmap-help">
        <p>
          Shell actions use the Standard Gamepad map. In-game remaps: RetroArch →
          Settings → Input → Port 1 Controls.
        </p>
        <div className="cmap-help-actions">
          <button
            type="button"
            className="console-ghost-btn"
            onClick={() =>
              void window.retroConsole?.shell?.openRetroArchDownload()
            }
          >
            RetroArch download
          </button>
          <button
            type="button"
            className="console-ghost-btn"
            onClick={() => setLabelPref("auto")}
          >
            Reset labels
          </button>
        </div>
      </div>
    </div>
  );
}

function CalloutRow({
  glyph,
  action,
  active,
  lit,
  onFocus,
  align = "left",
}: {
  glyph: string;
  action: string;
  active?: boolean;
  lit?: boolean;
  onFocus: () => void;
  align?: "left" | "right";
}) {
  return (
    <button
      type="button"
      className={`cmap-callout ${align === "right" ? "is-right" : ""} ${
        active ? "is-active" : ""
      } ${lit ? "is-lit" : ""}`}
      onClick={onFocus}
    >
      {align === "left" ? (
        <>
          <span className="cmap-callout-glyph">{glyph}</span>
          <span className="cmap-callout-dots" aria-hidden />
          <span className="cmap-callout-action">{action}</span>
        </>
      ) : (
        <>
          <span className="cmap-callout-action">{action}</span>
          <span className="cmap-callout-dots" aria-hidden />
          <span className="cmap-callout-glyph">{glyph}</span>
        </>
      )}
    </button>
  );
}

function GenericPadDiagram({
  pressed,
  face,
  shoulders,
  highlight,
}: {
  pressed: PressedMap;
  face: { a: string; b: string; x: string; y: string };
  shoulders: { lb: string; rb: string; lt: string; rt: string };
  highlight: string | null;
}) {
  const on = (btn: number, key?: string) =>
    Boolean(pressed[btn]) || highlight === key ? "is-on" : "";

  return (
    <svg
      className="cmap-svg"
      viewBox="0 0 480 280"
      role="img"
      aria-label="Generic game controller diagram"
    >
      {/* Soft ground glow */}
      <ellipse cx="240" cy="248" rx="150" ry="14" className="cmap-svg-glow" />

      {/* Body — thin line-art silhouette */}
      <path
        className="cmap-svg-body"
        d="M95 95c22-40 62-58 115-58h60c53 0 93 18 115 58l32 58c14 26 10 58-16 74-20 12-44 8-58-10l-20-26H157l-20 26c-14 18-38 22-58 10-26-16-30-48-16-74l32-58z"
        fill="none"
      />

      {/* Triggers (behind bumpers) */}
      <path
        className={`cmap-svg-line ${on(6, "lt")}`}
        d="M128 48c8-14 24-22 42-22"
        fill="none"
      />
      <path
        className={`cmap-svg-line ${on(7, "rt")}`}
        d="M352 48c-8-14-24-22-42-22"
        fill="none"
      />
      <text className="cmap-svg-tiny" x="118" y="42" textAnchor="end">
        {shoulders.lt}
      </text>
      <text className="cmap-svg-tiny" x="362" y="42" textAnchor="start">
        {shoulders.rt}
      </text>

      {/* Bumpers */}
      <rect
        className={`cmap-svg-bump ${on(4, "lb")}`}
        x="118"
        y="52"
        width="78"
        height="16"
        rx="5"
        fill="none"
      />
      <rect
        className={`cmap-svg-bump ${on(5, "rb")}`}
        x="284"
        y="52"
        width="78"
        height="16"
        rx="5"
        fill="none"
      />
      <text className="cmap-svg-tiny" x="157" y="64" textAnchor="middle">
        {shoulders.lb}
      </text>
      <text className="cmap-svg-tiny" x="323" y="64" textAnchor="middle">
        {shoulders.rb}
      </text>

      {/* Left stick */}
      <circle
        className={`cmap-svg-ring ${pressed[10] ? "is-on" : ""}`}
        cx="155"
        cy="130"
        r="32"
        fill="none"
      />
      <circle className="cmap-svg-cap" cx="155" cy="130" r="11" fill="none" />
      <text className="cmap-svg-tiny" x="155" y="176" textAnchor="middle">
        L
      </text>

      {/* D-pad */}
      <g transform="translate(108 175)" className="cmap-svg-dpad">
        <rect
          className={`cmap-svg-bump ${on(12)}`}
          x="16"
          y="0"
          width="14"
          height="16"
          rx="2"
          fill="none"
        />
        <rect
          className={`cmap-svg-bump ${on(13)}`}
          x="16"
          y="30"
          width="14"
          height="16"
          rx="2"
          fill="none"
        />
        <rect
          className={`cmap-svg-bump ${on(14)}`}
          x="0"
          y="16"
          width="16"
          height="14"
          rx="2"
          fill="none"
        />
        <rect
          className={`cmap-svg-bump ${on(15)}`}
          x="30"
          y="16"
          width="16"
          height="14"
          rx="2"
          fill="none"
        />
      </g>

      {/* Right stick */}
      <circle
        className={`cmap-svg-ring ${pressed[11] ? "is-on" : ""}`}
        cx="290"
        cy="175"
        r="26"
        fill="none"
      />
      <circle className="cmap-svg-cap" cx="290" cy="175" r="9" fill="none" />
      <text className="cmap-svg-tiny" x="290" y="216" textAnchor="middle">
        R
      </text>

      {/* Center pills */}
      <rect
        className={`cmap-svg-bump ${on(8, "view")}`}
        x="210"
        y="118"
        width="18"
        height="10"
        rx="3"
        fill="none"
      />
      <rect
        className={`cmap-svg-bump ${on(9, "menu")}`}
        x="252"
        y="118"
        width="18"
        height="10"
        rx="3"
        fill="none"
      />

      {/* Face diamond */}
      <g transform="translate(338 100)">
        <circle
          className={`cmap-svg-face ${on(3, "y")}`}
          cx="28"
          cy="0"
          r="13"
          fill="none"
        />
        <text className="cmap-svg-face-t" x="28" y="4" textAnchor="middle">
          {face.y}
        </text>
        <circle
          className={`cmap-svg-face ${on(1, "b")}`}
          cx="56"
          cy="28"
          r="13"
          fill="none"
        />
        <text className="cmap-svg-face-t" x="56" y="32" textAnchor="middle">
          {face.b}
        </text>
        <circle
          className={`cmap-svg-face ${on(0, "a")}`}
          cx="28"
          cy="56"
          r="13"
          fill="none"
        />
        <text className="cmap-svg-face-t" x="28" y="60" textAnchor="middle">
          {face.a}
        </text>
        <circle
          className={`cmap-svg-face ${on(2, "x")}`}
          cx="0"
          cy="28"
          r="13"
          fill="none"
        />
        <text className="cmap-svg-face-t" x="0" y="32" textAnchor="middle">
          {face.x}
        </text>
      </g>

      {/* Dotted leaders from bumpers toward callout gutters */}
      <line
        className="cmap-svg-leader"
        x1="118"
        y1="60"
        x2="48"
        y2="60"
        strokeDasharray="2 4"
      />
      <line
        className="cmap-svg-leader"
        x1="362"
        y1="60"
        x2="432"
        y2="60"
        strokeDasharray="2 4"
      />
    </svg>
  );
}

function shortPadId(id: string): string {
  const cut = id.split("(")[0]?.trim() || id;
  return cut.length > 36 ? `${cut.slice(0, 34)}…` : cut;
}
