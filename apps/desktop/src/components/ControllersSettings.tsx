import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  ControllerTester,
  detectPadFamily,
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
type AxisMap = Record<number, number>;
type ValueMap = Record<number, number>;

const LABEL_PREF_KEY = "vexis.controllerLabelPref";
type LabelPref = "auto" | "xbox" | "playstation";

type Props = {
  /** Embed under Settings → Controllers (no page chrome). */
  compact?: boolean;
  /** Guide ownership from desktop settings. */
  vexisOwnsGuide?: boolean;
  guideBusy?: boolean;
  onOwnsGuideChange?: (next: boolean) => void;
};

/**
 * Xbox Accessories / PS5-style Controllers stage:
 * left inputs · center tester · right inputs + face maps.
 */
export default function ControllersSettings({
  compact,
  vexisOwnsGuide: vexisOwnsGuideProp,
  guideBusy,
  onOwnsGuideChange,
}: Props) {
  const [pads, setPads] = useState<PadInfo[]>([]);
  const [pressed, setPressed] = useState<PressedMap>({});
  const [axes, setAxes] = useState<AxisMap>({});
  const [values, setValues] = useState<ValueMap>({});
  const [lastInput, setLastInput] = useState<string>("—");
  const [vibrateHint, setVibrateHint] = useState<string | null>(null);
  const [localOwnsGuide, setLocalOwnsGuide] = useState(true);
  const [hookStatus, setHookStatus] = useState<{
    claimed: boolean;
    useNexus: number | null;
    ownershipOn: boolean;
    platform: string;
  } | null>(null);
  const [guideConflict, setGuideConflict] = useState<{
    steamRunning: boolean;
    steamGuideSuppressApplied: boolean;
    steamGuideDword: number | null;
    xboxPcAppRunning: boolean;
    xboxStealerRunning: boolean;
    platform: string;
  } | null>(null);
  const [labelPref, setLabelPref] = useState<LabelPref>(() => {
    try {
      const v = localStorage.getItem(LABEL_PREF_KEY);
      if (v === "xbox" || v === "playstation" || v === "auto") return v;
    } catch {
      /* ignore */
    }
    return "auto";
  });

  const vexisOwnsGuide =
    typeof vexisOwnsGuideProp === "boolean"
      ? vexisOwnsGuideProp
      : localOwnsGuide;

  useEffect(() => {
    if (typeof vexisOwnsGuideProp === "boolean") return;
    void window.retroConsole?.settings?.get().then((s) => {
      if (s && typeof s.vexisOwnsGuide === "boolean") {
        setLocalOwnsGuide(s.vexisOwnsGuide);
      }
    });
  }, [vexisOwnsGuideProp]);

  const refreshHookStatus = useCallback(() => {
    const api = window.retroConsole?.system?.getGameBarGuideHook;
    if (!api) {
      setHookStatus(null);
      return;
    }
    void api().then((s) => {
      setHookStatus({
        claimed: Boolean(s.claimed),
        useNexus: s.useNexus,
        ownershipOn: Boolean(s.ownershipOn),
        platform: s.platform,
      });
    });
  }, []);

  const refreshGuideConflict = useCallback(() => {
    const api = window.retroConsole?.system?.getGuideConflicts;
    if (!api) {
      setGuideConflict(null);
      return;
    }
    void api().then((s) => {
      setGuideConflict({
        steamRunning: Boolean(s.steamRunning),
        steamGuideSuppressApplied: Boolean(s.steamGuideSuppressApplied),
        steamGuideDword: s.steamGuideDword,
        xboxPcAppRunning: Boolean(s.xboxPcAppRunning ?? s.xboxStealerRunning),
        xboxStealerRunning: Boolean(s.xboxStealerRunning ?? s.xboxPcAppRunning),
        platform: s.platform,
      });
    });
  }, []);

  useEffect(() => {
    refreshHookStatus();
    refreshGuideConflict();
  }, [vexisOwnsGuide, refreshHookStatus, refreshGuideConflict]); // pragma: allowlist secret

  useEffect(() => {
    let raf = 0;
    /** Avoid flooding React while idle — only setState on pad.timestamp / press change. */
    let lastSig = "";
    const refresh = () => {
      const list = navigator.getGamepads?.() ?? [];
      const next: PadInfo[] = [];
      const press: PressedMap = {};
      const nextAxes: AxisMap = {};
      const nextValues: ValueMap = {};
      let hit: string | null = null;
      const tsParts: string[] = [];

      Array.from(list).forEach((pad, index) => {
        if (!pad) return;
        tsParts.push(
          `${index}:${typeof pad.timestamp === "number" ? pad.timestamp : 0}`,
        );
        next.push({
          index,
          id: pad.id,
          mapping: pad.mapping || "standard",
          buttons: pad.buttons.length,
          axes: pad.axes.length,
          family: detectPadFamily(pad),
        });
        pad.buttons.forEach((btn, i) => {
          nextValues[i] = btn.value;
          if (btn.pressed || btn.value > 0.45) {
            press[i] = true;
            hit = `P${index + 1} · Button ${i}`;
          }
        });
        pad.axes.forEach((axis, i) => {
          nextAxes[i] = axis;
          if (Math.abs(axis) > 0.55) {
            hit = `P${index + 1} · Axis ${i} (${axis.toFixed(2)})`;
          }
        });
      });

      const pressKey = Object.keys(press).sort().join(",");
      const sig = `${tsParts.join("|")}|${pressKey}|${hit ?? ""}`;
      if (sig !== lastSig) {
        lastSig = sig;
        setPads(next);
        setPressed(press);
        setAxes(nextAxes);
        setValues(nextValues);
        if (hit) setLastInput(hit);
      }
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
      /* ignore */
    }
  }, [labelPref]);

  const detectedFamily: PadFamily = pads[0]?.family ?? "generic";
  const viewFamily: PadFamily =
    labelPref === "auto"
      ? detectedFamily === "generic"
        ? "xbox"
        : detectedFamily
      : labelPref;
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

  const faceMap = [
    {
      key: "a" as const,
      btn: 0,
      tone: "is-a",
      action: "Confirm",
      detail: "Select · Play · activate",
    },
    {
      key: "b" as const,
      btn: 1,
      tone: "is-b",
      action: "Back",
      detail: "Close overlay or cancel",
    },
    {
      key: "x" as const,
      btn: 2,
      tone: "is-x",
      action: "Context",
      detail: "Page options · Quick Install",
    },
    {
      key: "y" as const,
      btn: 3,
      tone: "is-y",
      action: "Quick Menu",
      detail: "Shell Menu · Library Sort",
    },
  ];

  const lt = values[6] ?? (pressed[6] ? 1 : 0);
  const rt = values[7] ?? (pressed[7] ? 1 : 0);
  const lsActive = Math.hypot(axes[0] ?? 0, axes[1] ?? 0) > 0.18 || pressed[10];
  const rsActive = Math.hypot(axes[2] ?? 0, axes[3] ?? 0) > 0.18 || pressed[11];

  const resetDefaults = useCallback(() => {
    setLabelPref("auto");
    setVibrateHint(null);
    setLastInput("Labels reset to Auto");
  }, []);

  const testVibration = useCallback(async () => {
    const list = navigator.getGamepads?.() ?? [];
    const pad = Array.from(list).find(Boolean) as Gamepad | undefined;
    if (!pad) {
      setVibrateHint("Connect a pad to test vibration");
      return;
    }
    const actuator = (
      pad as Gamepad & {
        vibrationActuator?: {
          playEffect: (
            type: string,
            params: Record<string, number>,
          ) => Promise<string>;
        };
      }
    ).vibrationActuator;
    if (!actuator?.playEffect) {
      setVibrateHint("This pad has no vibration actuator");
      return;
    }
    try {
      await actuator.playEffect("dual-rumble", {
        startDelay: 0,
        duration: 420,
        weakMagnitude: 0.55,
        strongMagnitude: 0.85,
      });
      setVibrateHint("Vibration pulse sent");
    } catch {
      setVibrateHint("Vibration failed on this pad");
    }
  }, []);

  return (
    <div
      className={
        compact
          ? "cmap-root cmap-root--accessories is-compact"
          : "cmap-root cmap-root--accessories screen-pad animate-fade-up"
      }
    >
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

      <div className="cmap-card-head">
        <div className="cmap-card-head-copy">
          <p className="cmap-config-label">Console pad · live inputs</p>
          <p className="cmap-card-head-meta">
            {pads.length === 0
              ? "No controller · press any button to wake"
              : pads
                  .map((p) => `P${p.index + 1}: ${shortPadId(p.id)}`)
                  .join(" · ")}
            {lastInput !== "—" ? ` · Live ${lastInput}` : ""}
          </p>
        </div>
        <div
          className="controllers-seg"
          role="group"
          aria-label="Button label style"
        >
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

      <div className="cmap-accessories-stage" aria-label="Controller layout">
        <aside className="cmap-side is-left" aria-label="Left inputs">
          <p className="cmap-side-title">Left Inputs</p>
          <InputRow
            lit={lt > 0.08}
            focusId="cmap-bind-lt"
            glyph={shoulderGlyph.lt}
            label="Trigger"
            detail={`${Math.round(lt * 100)}%`}
          >
            <TriggerMeter value={lt} />
          </InputRow>
          <InputRow
            lit={pressed[4]}
            focusId="cmap-bind-lb"
            glyph={shoulderGlyph.lb}
            label="Bumper"
            detail="Previous tab"
          />
          <InputRow
            lit={lsActive}
            focusId="cmap-bind-ls"
            glyph="LS"
            label="Left Stick"
            detail="Navigate · L3 unused"
          >
            <StickPreview x={axes[0] ?? 0} y={axes[1] ?? 0} />
          </InputRow>
          <div
            className={`cmap-input-block${
              pressed[12] || pressed[13] || pressed[14] || pressed[15]
                ? " is-lit"
                : ""
            }`}
          >
            <p className="cmap-input-block-label">D-Pad</p>
            <ul className="cmap-dpad-live">
              {(
                [
                  ["↑", 12, "Up"],
                  ["↓", 13, "Down"],
                  ["←", 14, "Left"],
                  ["→", 15, "Right"],
                ] as const
              ).map(([arrow, btn, name]) => (
                <li key={name} className={pressed[btn] ? "is-lit" : ""}>
                  <span aria-hidden>{arrow}</span>
                  <span>{name}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <div className="cmap-accessories-center">
          <ControllerTester compact basePath="./controllers" />
        </div>

        <aside className="cmap-side is-right" aria-label="Right inputs">
          <p className="cmap-side-title">Right Inputs</p>
          <InputRow
            lit={rt > 0.08}
            focusId="cmap-bind-rt"
            glyph={shoulderGlyph.rt}
            label="Trigger"
            detail={`${Math.round(rt * 100)}%`}
            align="right"
          >
            <TriggerMeter value={rt} />
          </InputRow>
          <InputRow
            lit={pressed[5]}
            focusId="cmap-bind-rb"
            glyph={shoulderGlyph.rb}
            label="Bumper"
            detail="Next tab"
            align="right"
          />
          <InputRow
            lit={rsActive}
            focusId="cmap-bind-rs"
            glyph="RS"
            label="Right Stick"
            detail="Navigate · R3 unused"
            align="right"
          >
            <StickPreview x={axes[2] ?? 0} y={axes[3] ?? 0} />
          </InputRow>
          <div className="cmap-input-block">
            <p className="cmap-input-block-label">Face buttons</p>
            <ul className="cmap-face-list">
              {faceMap.map((row) => (
                <li key={row.key}>
                  <div
                    className={`cmap-face-row${pressed[row.btn] ? " is-lit" : ""}`}
                    data-console-focus={`cmap-face-${row.key}`}
                  >
                    <span className={`cmap-face-dot ${row.tone}`} aria-hidden>
                      {faceGlyph[row.key]}
                    </span>
                    <span className="cmap-face-text">
                      <span className="cmap-face-action">{row.action}</span>
                      <span className="cmap-face-detail">{row.detail}</span>
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      <div className="cmap-conflict-grid" role="group" aria-label="Guide conflicts">
        <section
          className={`cmap-conflict-card${
            guideConflict?.xboxPcAppRunning ||
            (hookStatus != null && !hookStatus.claimed)
              ? " is-warn"
              : ""
          }`}
          data-console-focus="settings-guide-xbox-card"
        >
          <p className="cmap-conflict-kicker">Xbox Game Bar &amp; Xbox App</p>
          <p className="cmap-conflict-status" role="status">
            {guideConflict == null || hookStatus == null
              ? "Status unavailable"
              : guideConflict.platform !== "win32"
                ? "Windows only"
                : guideConflict.xboxPcAppRunning
                  ? "Xbox App Running"
                  : !hookStatus.claimed
                    ? "Game Bar Active"
                    : "Claimed ✓"}
          </p>
          <label
            className="settings-toggle cmap-guide-toggle"
            data-console-focus="settings-owns-guide"
          >
            <input
              type="checkbox"
              checked={vexisOwnsGuide !== false} // pragma: allowlist secret
              disabled={guideBusy}
              onChange={(e) => {
                const next = e.target.checked;
                const apply = async () => {
                  if (onOwnsGuideChange) {
                    onOwnsGuideChange(next);
                    await new Promise((r) => setTimeout(r, 80));
                    refreshHookStatus();
                    refreshGuideConflict();
                    return;
                  }
                  setLocalOwnsGuide(next);
                  const setHook = window.retroConsole?.system?.setGameBarGuideHook;
                  if (setHook) {
                    const status = await setHook(next);
                    setHookStatus({
                      claimed: Boolean(status.claimed),
                      useNexus: status.useNexus,
                      ownershipOn: Boolean(status.ownershipOn),
                      platform: status.platform,
                    });
                    refreshGuideConflict();
                    return;
                  }
                  void window.retroConsole?.settings?.set({
                    vexisOwnsGuide: next, // pragma: allowlist secret
                  });
                  refreshHookStatus();
                };
                void apply();
              }}
            />
            <span>Claim Guide Button</span>
          </label>
          <p className="cmap-conflict-tip">
            {guideConflict?.xboxPcAppRunning
              ? "Fully quit Xbox from the taskbar so Guide→Select keeps pad on the shell."
              : "Claim turns off controller→Game Bar. Prefer Y / View+Menu if Xbox stays sticky."}
          </p>
        </section>

        <section
          className={`cmap-conflict-card${
            guideConflict?.steamRunning ? " is-warn" : ""
          }`}
          data-console-focus="settings-guide-steam-card"
        >
          <p className="cmap-conflict-kicker">Steam Controller Hook</p>
          <p className="cmap-conflict-status" role="status">
            {guideConflict == null
              ? "Status unavailable"
              : guideConflict.platform !== "win32"
                ? "Windows only"
                : guideConflict.steamRunning
                  ? "Steam Running"
                  : "No Conflict ✓"}
          </p>
          <p className="cmap-conflict-tip">
            {guideConflict?.steamRunning
              ? "Steam → Settings → Controller → Show Advanced Settings → turn OFF “Guide Button Focuses Steam”. Prefer Y / △ or View+Menu."
              : "No Steam Guide conflict detected."}
          </p>
        </section>
      </div>

      <div className="cmap-bottom-bar">
        <button
          type="button"
          className="console-ghost-btn"
          data-console-focus="cmap-reset-defaults"
          onClick={resetDefaults}
        >
          Reset to Defaults
        </button>
        <button
          type="button"
          className="console-ghost-btn"
          data-console-focus="cmap-test-vibrate"
          onClick={() => void testVibration()}
        >
          Test Vibration
        </button>
        {vibrateHint ? (
          <span className="cmap-bottom-hint" role="status">
            {vibrateHint}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function TriggerMeter({ value }: { value: number }) {
  const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <span className="cmap-trigger-meter" aria-hidden>
      <span style={{ width: `${pct}%` }} />
    </span>
  );
}

function StickPreview({ x, y }: { x: number; y: number }) {
  const cx = 50 + x * 38;
  const cy = 50 + y * 38;
  return (
    <span className="cmap-stick-preview" aria-hidden>
      <span className="cmap-stick-dot" style={{ left: `${cx}%`, top: `${cy}%` }} />
    </span>
  );
}

function InputRow({
  glyph,
  label,
  detail,
  lit,
  focusId,
  align = "left",
  children,
}: {
  glyph: string;
  label: string;
  detail: string;
  lit?: boolean;
  focusId: string;
  align?: "left" | "right";
  children?: ReactNode;
}) {
  return (
    <div
      className={`cmap-input-row${align === "right" ? " is-right" : ""}${
        lit ? " is-lit" : ""
      }`}
      data-console-focus={focusId}
    >
      <span className="cmap-input-glyph">{glyph}</span>
      <span className="cmap-input-copy">
        <span className="cmap-input-label">{label}</span>
        <span className="cmap-input-detail">{detail}</span>
        {children}
      </span>
    </div>
  );
}

function shortPadId(id: string): string {
  const cut = id.split("(")[0]?.trim() || id;
  return cut.length > 36 ? `${cut.slice(0, 34)}…` : cut;
}
