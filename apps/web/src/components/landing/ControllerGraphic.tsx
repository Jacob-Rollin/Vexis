"use client";

import { useEffect, useState } from "react";

/**
 * Vexis Controller Command HUD — interactive face/bumper cluster.
 * No full pad outline, no brand logos.
 */

type Layout = "xbox" | "playstation";
type ControlId = "y" | "x" | "b" | "a" | "lb" | "rb";

const CYCLE_ORDER: readonly ControlId[] = [
  "a",
  "y",
  "x",
  "b",
  "lb",
  "rb",
] as const;

const CYCLE_MS = 1800;

const XBOX_LABEL: Record<"y" | "x" | "b" | "a", string> = {
  y: "Y",
  x: "X",
  b: "B",
  a: "A",
};

/** Generic geometric glyphs — not Sony trademarks. */
const PS_LABEL: Record<"y" | "x" | "b" | "a", string> = {
  y: "△",
  x: "□",
  b: "○",
  a: "✕",
};

function faceLabel(id: "y" | "x" | "b" | "a", layout: Layout): string {
  return layout === "xbox" ? XBOX_LABEL[id] : PS_LABEL[id];
}

function readout(id: ControlId, layout: Layout): string {
  const face = (key: "y" | "x" | "b" | "a") => faceLabel(key, layout);
  switch (id) {
    case "a":
      return `${face("a")}  Launch`;
    case "y":
      return `${face("y")}  Favorite`;
    case "x":
      return `${face("x")}  Host Co-Op`;
    case "b":
      return `${face("b")}  Back`;
    case "lb":
    case "rb":
      return "LB · RB  Cycle Libraries";
  }
}

export default function ControllerGraphic() {
  const [layout, setLayout] = useState<Layout>("xbox");
  const [active, setActive] = useState<ControlId>("a");
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setActive((prev) => {
        const i = CYCLE_ORDER.indexOf(prev);
        const next = CYCLE_ORDER[(i + 1) % CYCLE_ORDER.length];
        return next ?? "a";
      });
    }, CYCLE_MS);
    return () => window.clearInterval(timer);
  }, [paused]);

  const select = (id: ControlId) => {
    setActive(id);
    setPaused(true);
  };

  const onClusterLeave = () => setPaused(false);

  const isOn = (id: ControlId) => active === id;

  return (
    <div
      className="cmd-hud"
      role="group"
      aria-label="Controller command HUD"
    >
      <div className="cmd-hud-layout-toggle" role="radiogroup" aria-label="Pad layout">
        <button
          type="button"
          role="radio"
          aria-checked={layout === "xbox"}
          className={
            layout === "xbox"
              ? "cmd-hud-toggle is-active"
              : "cmd-hud-toggle"
          }
          onClick={() => setLayout("xbox")}
        >
          Xbox
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={layout === "playstation"}
          className={
            layout === "playstation"
              ? "cmd-hud-toggle is-active"
              : "cmd-hud-toggle"
          }
          onClick={() => setLayout("playstation")}
        >
          PlayStation
        </button>
      </div>

      <div
        className="cmd-hud-cluster"
        onMouseLeave={onClusterLeave}
      >
        <div className="cmd-hud-bumpers">
          <button
            type="button"
            className={
              isOn("lb") ? "cmd-hud-bumper is-active" : "cmd-hud-bumper"
            }
            aria-pressed={isOn("lb")}
            aria-label="LB"
            onMouseEnter={() => select("lb")}
            onFocus={() => select("lb")}
            onClick={() => select("lb")}
          >
            LB
          </button>
          <button
            type="button"
            className={
              isOn("rb") ? "cmd-hud-bumper is-active" : "cmd-hud-bumper"
            }
            aria-pressed={isOn("rb")}
            aria-label="RB"
            onMouseEnter={() => select("rb")}
            onFocus={() => select("rb")}
            onClick={() => select("rb")}
          >
            RB
          </button>
        </div>

        <div className="cmd-hud-diamond" aria-hidden={false}>
          {(
            [
              { id: "y", slot: "top" },
              { id: "x", slot: "left" },
              { id: "b", slot: "right" },
              { id: "a", slot: "bottom" },
            ] as const
          ).map(({ id, slot }) => (
            <button
              key={id}
              type="button"
              className={
                isOn(id)
                  ? `cmd-hud-face cmd-hud-face--${slot} is-active`
                  : `cmd-hud-face cmd-hud-face--${slot}`
              }
              aria-pressed={isOn(id)}
              aria-label={faceLabel(id, layout)}
              onMouseEnter={() => select(id)}
              onFocus={() => select(id)}
              onClick={() => select(id)}
            >
              <span className="cmd-hud-face-label">
                {faceLabel(id, layout)}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="cmd-hud-readout" aria-live="polite">
        {readout(active, layout)}
      </div>
    </div>
  );
}
