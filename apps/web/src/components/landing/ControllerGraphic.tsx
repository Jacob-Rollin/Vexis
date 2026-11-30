"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * Vexis Controller Command HUD — interactive face/bumper cluster.
 * No full pad outline, no brand logos.
 */

type Layout = "xbox" | "playstation";
type ControlId = "y" | "x" | "b" | "a" | "lb" | "rb";
type FaceId = "y" | "x" | "b" | "a";

const CYCLE_ORDER: readonly ControlId[] = [
  "a",
  "y",
  "x",
  "b",
  "lb",
  "rb",
] as const;

const CYCLE_MS = 1800;

const XBOX_LABEL: Record<FaceId, string> = {
  y: "Y",
  x: "X",
  b: "B",
  a: "A",
};

/** Accessible / string fallbacks — not used as the visual for PS faces. */
const PS_LABEL: Record<FaceId, string> = {
  y: "△",
  x: "□",
  b: "○",
  a: "✕",
};

function faceLabel(id: FaceId, layout: Layout): string {
  return layout === "xbox" ? XBOX_LABEL[id] : PS_LABEL[id];
}

function shoulderLabel(id: "lb" | "rb", layout: Layout): string {
  if (layout === "playstation") {
    return id === "lb" ? "L1" : "R1";
  }
  return id === "lb" ? "LB" : "RB";
}

/**
 * Matched-stroke PS face glyphs. Unicode □ renders thinner/smaller than
 * △ ○ ✕ in system UI fonts, so square (and siblings) are drawn as SVG.
 * Square is drawn slightly larger / heavier for optical parity with the
 * filled-looking cross and triangle.
 */
function PsFaceGlyph({ id }: { id: FaceId }) {
  const common = {
    viewBox: "0 0 24 24",
    width: "1em",
    height: "1em",
    fill: "none",
    stroke: "currentColor",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    focusable: false as const,
  };

  switch (id) {
    case "y":
      return (
        <svg {...common} strokeWidth={2.45}>
          <path d="M12 4.1 L19.5 17.9 H4.5 Z" />
        </svg>
      );
    case "x":
      return (
        <svg {...common} strokeWidth={2.55} className="cmd-hud-ps-square">
          <rect x="4.7" y="4.7" width="14.6" height="14.6" rx="0.45" />
        </svg>
      );
    case "b":
      return (
        <svg {...common} strokeWidth={2.45}>
          <circle cx="12" cy="12" r="7.25" />
        </svg>
      );
    case "a":
      return (
        <svg {...common} strokeWidth={2.5}>
          <path d="M7 7 L17 17 M17 7 L7 17" />
        </svg>
      );
  }
}

function FaceGlyph({
  id,
  layout,
  className,
}: {
  id: FaceId;
  layout: Layout;
  className?: string;
}) {
  if (layout === "playstation") {
    return (
      <span className={className}>
        <PsFaceGlyph id={id} />
      </span>
    );
  }
  return <span className={className}>{XBOX_LABEL[id]}</span>;
}

function readout(id: ControlId, layout: Layout): ReactNode {
  const face = (key: FaceId) => (
    <FaceGlyph id={key} layout={layout} className="cmd-hud-readout-glyph" />
  );
  const shoulders =
    layout === "playstation" ? "L1 · R1" : "LB · RB";

  switch (id) {
    case "a":
      return (
        <>
          {face("a")}
          <span>Launch</span>
        </>
      );
    case "y":
      return (
        <>
          {face("y")}
          <span>Favorite</span>
        </>
      );
    case "x":
      return (
        <>
          {face("x")}
          <span>Host Co-Op</span>
        </>
      );
    case "b":
      return (
        <>
          {face("b")}
          <span>Back</span>
        </>
      );
    case "lb":
    case "rb":
      return `${shoulders}  Cycle Libraries`;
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
            aria-label={shoulderLabel("lb", layout)}
            onMouseEnter={() => select("lb")}
            onFocus={() => select("lb")}
            onClick={() => select("lb")}
          >
            {shoulderLabel("lb", layout)}
          </button>
          <button
            type="button"
            className={
              isOn("rb") ? "cmd-hud-bumper is-active" : "cmd-hud-bumper"
            }
            aria-pressed={isOn("rb")}
            aria-label={shoulderLabel("rb", layout)}
            onMouseEnter={() => select("rb")}
            onFocus={() => select("rb")}
            onClick={() => select("rb")}
          >
            {shoulderLabel("rb", layout)}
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
              <FaceGlyph
                id={id}
                layout={layout}
                className="cmd-hud-face-label"
              />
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
