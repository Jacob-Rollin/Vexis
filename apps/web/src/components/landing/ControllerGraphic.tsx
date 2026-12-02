"use client";

import { useState } from "react";

/**
 * Landing controllers visual — pre-rendered sheet slices only.
 * CRITICAL: do not draw SVG/path controller outlines.
 */

type Layout = "standard" | "symmetric";

const SRC: Record<Layout, string> = {
  standard: "/controllers/controller-standard.png",
  symmetric: "/controllers/controller-symmetric.png",
};

export default function ControllerGraphic() {
  const [layout, setLayout] = useState<Layout>("standard");

  return (
    <div className="cmd-hud cmd-hud--sheet" role="group" aria-label="Controller layouts">
      <div className="cmd-hud-layout-toggle" role="radiogroup" aria-label="Pad layout">
        <button
          type="button"
          role="radio"
          aria-checked={layout === "standard"}
          className={
            layout === "standard" ? "cmd-hud-toggle is-active" : "cmd-hud-toggle"
          }
          onClick={() => setLayout("standard")}
        >
          Standard
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={layout === "symmetric"}
          className={
            layout === "symmetric" ? "cmd-hud-toggle is-active" : "cmd-hud-toggle"
          }
          onClick={() => setLayout("symmetric")}
        >
          Dual-Stick
        </button>
      </div>

      <div className="cmd-hud-sheet">
        <img
          src={SRC[layout]}
          alt={
            layout === "standard"
              ? "Standard Xbox-style controller"
              : "Dual-stick PlayStation-style controller"
          }
          width={652}
          height={layout === "standard" ? 473 : 466}
          draggable={false}
        />
      </div>

      <p className="cmd-hud-readout" aria-live="polite">
        {layout === "standard"
          ? "Asymmetric sticks · Xbox-order face map"
          : "Symmetric sticks · PlayStation face map"}
      </p>
    </div>
  );
}
