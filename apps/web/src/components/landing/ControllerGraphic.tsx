"use client";

/**
 * Generic Xbox-layout pad — flat charcoal, soft shading, colored ABXY rings.
 * No brand / Guide / trademark logos.
 */
export default function ControllerGraphic() {
  return (
    <div className="pad-graphic" aria-hidden>
      <svg
        viewBox="0 0 400 240"
        className="pad-graphic-svg"
        role="img"
        focusable="false"
      >
        <defs>
          <linearGradient id="pad-body" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#3d3f48" />
            <stop offset="45%" stopColor="#2c2e36" />
            <stop offset="100%" stopColor="#1a1b22" />
          </linearGradient>
          <linearGradient id="pad-bumper" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#32343c" />
            <stop offset="100%" stopColor="#555761" />
          </linearGradient>
          <radialGradient id="well" cx="42%" cy="38%" r="62%">
            <stop offset="0%" stopColor="#2a2c34" />
            <stop offset="100%" stopColor="#121318" />
          </radialGradient>
          <radialGradient id="stick" cx="38%" cy="32%" r="65%">
            <stop offset="0%" stopColor="#454750" />
            <stop offset="55%" stopColor="#2e3038" />
            <stop offset="100%" stopColor="#1c1e24" />
          </radialGradient>
          <linearGradient id="grip-shade" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#000" stopOpacity="0" />
            <stop offset="100%" stopColor="#000" stopOpacity="0.35" />
          </linearGradient>
        </defs>

        {/* LB / RB bumper caps — lighter gray, peeking above body */}
        <path
          d="M92 58c1-12 12-22 34-22h36c8 0 12 5 12 11v14H100c-6 0-9-1-8-3z"
          fill="url(#pad-bumper)"
          stroke="#15161a"
          strokeWidth="1"
        />
        <path
          d="M308 58c-1-12-12-22-34-22h-36c-8 0-12 5-12 11v14h74c6 0 9-1 8-3z"
          fill="url(#pad-bumper)"
          stroke="#15161a"
          strokeWidth="1"
        />

        {/* Main body — Series-style asymmetric grips */}
        <path
          d="M78 72
             C86 44 112 32 148 32
             H252
             C288 32 314 44 322 72
             L348 132
             C358 162 346 196 312 206
             C278 216 256 188 250 162
             L240 132
             H160
             L150 162
             C144 188 122 216 88 206
             C54 196 42 162 52 132
             Z"
          fill="url(#pad-body)"
          stroke="#101116"
          strokeWidth="1.6"
        />

        {/* Soft top-edge highlight */}
        <path
          d="M110 58
             C126 44 148 40 170 40
             H230
             C252 40 274 44 290 58
             C294 64 294 72 288 78
             C274 92 246 98 200 98
             C154 98 126 92 112 78
             C106 72 106 64 110 58Z"
          fill="#484a54"
          opacity="0.4"
        />

        {/* Grip soft shade */}
        <path
          d="M68 140 C60 168 70 198 96 204 C118 208 136 186 142 164 L132 130 Z"
          fill="url(#grip-shade)"
        />
        <path
          d="M332 140 C340 168 330 198 304 204 C282 208 264 186 258 164 L268 130 Z"
          fill="url(#grip-shade)"
        />

        {/* Blank center recess — no brand mark */}
        <ellipse
          cx="200"
          cy="68"
          rx="26"
          ry="16"
          fill="#14151a"
          stroke="#0c0d10"
          strokeWidth="1.4"
        />
        <ellipse
          cx="200"
          cy="67"
          rx="18"
          ry="10"
          fill="#1c1e24"
          opacity="0.55"
        />

        {/* View — two overlapping rectangles */}
        <circle
          cx="168"
          cy="100"
          r="10"
          fill="#18191f"
          stroke="#0c0d10"
          strokeWidth="1.15"
        />
        <g
          fill="none"
          stroke="#9a9ca6"
          strokeWidth="1.2"
          strokeLinejoin="round"
        >
          <rect x="163" y="96" width="6.5" height="5.2" rx="0.7" />
          <rect x="166.5" y="98.3" width="6.5" height="5.2" rx="0.7" />
        </g>

        {/* Menu — hamburger */}
        <circle
          cx="232"
          cy="100"
          r="10"
          fill="#18191f"
          stroke="#0c0d10"
          strokeWidth="1.15"
        />
        <g stroke="#9a9ca6" strokeWidth="1.35" strokeLinecap="round">
          <line x1="227" y1="96.5" x2="237" y2="96.5" />
          <line x1="227" y1="100" x2="237" y2="100" />
          <line x1="227" y1="103.5" x2="237" y2="103.5" />
        </g>

        {/* Left stick (high) */}
        <circle
          cx="128"
          cy="96"
          r="30"
          fill="url(#well)"
          stroke="#0c0d10"
          strokeWidth="1.4"
        />
        <circle
          cx="128"
          cy="96"
          r="18.5"
          fill="url(#stick)"
          stroke="#101116"
          strokeWidth="1.1"
        />
        <circle
          cx="128"
          cy="96"
          r="12.5"
          fill="none"
          stroke="#5a5c66"
          strokeWidth="1"
          opacity="0.65"
        />
        <circle
          cx="128"
          cy="96"
          r="7"
          fill="none"
          stroke="#5a5c66"
          strokeWidth="0.85"
          opacity="0.5"
        />

        {/* D-pad in circular housing (bottom-left) */}
        <circle
          cx="128"
          cy="158"
          r="25"
          fill="url(#well)"
          stroke="#0c0d10"
          strokeWidth="1.4"
        />
        <g fill="#34363e" stroke="#101116" strokeWidth="1.1" strokeLinejoin="round">
          <path d="M121.5 142.5h13v31h-13z" />
          <path d="M112.5 151.5h31v13h-31z" />
        </g>
        <rect x="124.5" y="155" width="7" height="6" rx="1.2" fill="#1e2026" />

        {/* Right stick (low) */}
        <circle
          cx="272"
          cy="156"
          r="25"
          fill="url(#well)"
          stroke="#0c0d10"
          strokeWidth="1.4"
        />
        <circle
          cx="272"
          cy="156"
          r="15.5"
          fill="url(#stick)"
          stroke="#101116"
          strokeWidth="1.1"
        />
        <circle
          cx="272"
          cy="156"
          r="10.5"
          fill="none"
          stroke="#5a5c66"
          strokeWidth="0.95"
          opacity="0.65"
        />
        <circle
          cx="272"
          cy="156"
          r="5.5"
          fill="none"
          stroke="#5a5c66"
          strokeWidth="0.8"
          opacity="0.5"
        />

        {/* Face buttons — diamond with colored rings */}
        <g
          fontFamily="ui-sans-serif, system-ui, sans-serif"
          fontSize="11"
          fontWeight="700"
          textAnchor="middle"
          dominantBaseline="central"
        >
          {/* Y yellow */}
          <circle
            cx="300"
            cy="78"
            r="13"
            fill="#14151a"
            stroke="#E8B923"
            strokeWidth="2.4"
          />
          <text x="300" y="78.5" fill="#E8B923">
            Y
          </text>

          {/* X blue */}
          <circle
            cx="278"
            cy="100"
            r="13"
            fill="#14151a"
            stroke="#3B82F6"
            strokeWidth="2.4"
          />
          <text x="278" y="100.5" fill="#60A5FA">
            X
          </text>

          {/* B red */}
          <circle
            cx="322"
            cy="100"
            r="13"
            fill="#14151a"
            stroke="#EF4444"
            strokeWidth="2.4"
          />
          <text x="322" y="100.5" fill="#F87171">
            B
          </text>

          {/* A green */}
          <circle
            cx="300"
            cy="122"
            r="13"
            fill="#14151a"
            stroke="#22C55E"
            strokeWidth="2.4"
          />
          <text x="300" y="122.5" fill="#4ADE80">
            A
          </text>
        </g>
      </svg>
    </div>
  );
}
