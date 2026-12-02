import { useEffect, useMemo, useState } from "react";
import {
  ControllerTester,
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
    y: { action: "Menu (fallback)", detail: "Opens Menu on current page; Library = Sort" },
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
      detail: "Xbox Guide / PS primary · Start+Select fallback",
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
              data-console-focus={`cmap-label-${id}`}
              onClick={() => setLabelPref(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="cmap-tester">
        <ControllerTester compact basePath="./controllers" />
      </div>

      {/* —— Callouts + binding legend (Vexis OS map) —— */}
      <div className="cmap-stage">
        <aside className="cmap-callouts is-left" aria-label="Left shoulder bindings">
          <CalloutRow
            focusId="cmap-bind-lb"
            glyph={shoulderGlyph.lb}
            action={SHELL_MAP.shoulders.lb.action}
            active={focusBind === "lb" || pressed[4]}
            lit={pressed[4]}
            onFocus={() => setFocusBind("lb")}
          />
          <CalloutRow
            focusId="cmap-bind-lt"
            glyph={shoulderGlyph.lt}
            action={SHELL_MAP.shoulders.lt.action}
            active={focusBind === "lt" || pressed[6]}
            lit={pressed[6]}
            onFocus={() => setFocusBind("lt")}
          />
          <CalloutRow
            focusId="cmap-bind-view"
            glyph={isPs ? "Share" : "⧉"}
            action={SHELL_MAP.misc.view.action}
            active={focusBind === "view" || pressed[8]}
            lit={pressed[8]}
            onFocus={() => setFocusBind("view")}
          />
        </aside>

        <div className="cmap-diagram cmap-diagram--legend">
          <p className="cmap-diagram-caption">
            Vexis OS button legend
            {pads[0] ? ` · ${pads[0].family}` : " · no pad detected"}
          </p>
          <ul className="cmap-legend-quick">
            <li>
              <kbd>{hints.confirm}</kbd> Confirm / Play
            </li>
            <li>
              <kbd>{hints.back}</kbd> Back / Close
            </li>
            <li>
              <kbd>
                {hints.shoulderLeft}/{hints.shoulderRight}
              </kbd>{" "}
              Menu tabs
            </li>
            <li>
              <kbd>{hints.guide}</kbd> Quick Access
            </li>
          </ul>
        </div>

        <aside className="cmap-callouts is-right" aria-label="Right shoulder bindings">
          <CalloutRow
            focusId="cmap-bind-rb"
            glyph={shoulderGlyph.rb}
            action={SHELL_MAP.shoulders.rb.action}
            active={focusBind === "rb" || pressed[5]}
            lit={pressed[5]}
            onFocus={() => setFocusBind("rb")}
            align="right"
          />
          <CalloutRow
            focusId="cmap-bind-rt"
            glyph={shoulderGlyph.rt}
            action={SHELL_MAP.shoulders.rt.action}
            active={focusBind === "rt" || pressed[7]}
            lit={pressed[7]}
            onFocus={() => setFocusBind("rt")}
            align="right"
          />
          <CalloutRow
            focusId="cmap-bind-menu"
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
                    data-console-focus={`cmap-face-${key}`}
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
            data-console-focus="cmap-ra-download"
            onClick={() =>
              void window.retroConsole?.shell?.openRetroArchDownload()
            }
          >
            RetroArch download
          </button>
          <button
            type="button"
            className="console-ghost-btn"
            data-console-focus="cmap-reset-labels"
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
  focusId,
  glyph,
  action,
  active,
  lit,
  onFocus,
  align = "left",
}: {
  focusId: string;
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
      data-console-focus={focusId}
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

function shortPadId(id: string): string {
  const cut = id.split("(")[0]?.trim() || id;
  return cut.length > 36 ? `${cut.slice(0, 34)}…` : cut;
}
