import { useEffect, useState } from "react";

type PadInfo = {
  index: number;
  id: string;
  mapping: string;
  buttons: number;
  axes: number;
};

type PressedMap = Record<string, boolean>;

const DEFAULT_MAP = [
  { action: "Confirm / Play", binding: "A / Cross (button 0)" },
  { action: "Back", binding: "B / Circle (button 1)" },
  { action: "Friends guide", binding: "Y / Triangle (button 3)" },
  { action: "Navigate", binding: "D-pad or left stick" },
  { action: "Fullscreen", binding: "F11 (keyboard)" },
];

type Props = {
  compact?: boolean;
};

export default function ControllersPanel({ compact }: Props) {
  const [pads, setPads] = useState<PadInfo[]>([]);
  const [pressed, setPressed] = useState<PressedMap>({});
  const [lastInput, setLastInput] = useState<string>("—");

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
        });
        pad.buttons.forEach((btn, i) => {
          if (btn.pressed) {
            const key = `${index}:b${i}`;
            press[key] = true;
            hit = `Pad ${index} · Button ${i}`;
          }
        });
        pad.axes.forEach((axis, i) => {
          if (Math.abs(axis) > 0.55) {
            const key = `${index}:a${i}`;
            press[key] = true;
            hit = `Pad ${index} · Axis ${i} (${axis.toFixed(2)})`;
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

  return (
    <div className={compact ? undefined : "screen-pad animate-fade-up"}>
      {!compact && (
        <div className="mb-7">
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
            Controllers
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">
            Pads & mapping
          </h1>
          <p className="mt-2 max-w-xl text-sm text-console-muted">
            Detection uses the browser Gamepad API (XInput / standard mapping).
            Remapping inside RetroArch still applies once a game is launched.
          </p>
        </div>
      )}

      <div className="controllers-panel">
        {!compact && <h2>Detected</h2>}
        {compact && (
          <p className="mb-3 text-sm text-console-muted">
            Live detection via Gamepad API. Press a button to wake the pad.
          </p>
        )}
        {pads.length === 0 ? (
          <p className="text-sm text-console-muted">
            No controller detected. Plug in a pad and press any button.
          </p>
        ) : (
          <ul className="controllers-list">
            {pads.map((pad) => (
              <li key={`${pad.index}-${pad.id}`} className="controllers-card">
                <p className="font-display text-lg font-semibold">
                  Player {pad.index + 1}
                </p>
                <p className="mt-1 break-all text-sm text-console-muted">
                  {pad.id}
                </p>
                <p className="mt-2 font-mono text-xs text-console-dim">
                  {pad.mapping} · {pad.buttons} buttons · {pad.axes} axes
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className={`controllers-panel ${compact ? "mt-6" : "mt-8"}`}>
        <h2>Console UI mapping</h2>
        <ul className="controllers-map">
          {DEFAULT_MAP.map((row) => (
            <li key={row.action}>
              <span>{row.action}</span>
              <span>{row.binding}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 font-mono text-xs text-console-accent-bright">
          Live input: {lastInput}
        </p>
        <div className="controllers-live mt-3" aria-hidden>
          {Object.keys(pressed).length === 0 ? (
            <span className="text-console-dim">Press buttons to highlight…</span>
          ) : (
            Object.keys(pressed).map((key) => (
              <span key={key} className="controllers-chip is-on">
                {key}
              </span>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
