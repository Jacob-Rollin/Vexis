"use client";

/** Xbox-style dual-stick pad with Electric Indigo accents + Y/X/B/A diamond. */
export default function ControllerGraphic() {
  return (
    <div className="pad-graphic" aria-hidden>
      <svg
        viewBox="0 0 320 180"
        className="pad-graphic-svg"
        role="img"
        focusable="false"
      >
        <defs>
          <linearGradient id="pad-body" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1a1b22" />
            <stop offset="100%" stopColor="#09090b" />
          </linearGradient>
          <filter id="pad-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Body — Xbox Series silhouette */}
        <path
          d="M52 70c6-26 26-42 54-42h108c28 0 48 16 54 42l16 48c7 20-3 40-26 44H62c-23-4-33-24-26-44l16-48z"
          fill="url(#pad-body)"
          stroke="#6366F1"
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />

        {/* Grip accents */}
        <path
          d="M58 118c-10 8-18 22-14 34 18 4 36-2 48-14"
          fill="none"
          stroke="#6366F1"
          strokeOpacity="0.35"
          strokeWidth="2"
        />
        <path
          d="M262 118c10 8 18 22 14 34-18 4-36-2-48-14"
          fill="none"
          stroke="#6366F1"
          strokeOpacity="0.35"
          strokeWidth="2"
        />

        {/* LB / RB */}
        <rect
          x="82"
          y="32"
          width="42"
          height="9"
          rx="3.5"
          fill="#6366F1"
          fillOpacity="0.35"
        />
        <rect
          x="196"
          y="32"
          width="42"
          height="9"
          rx="3.5"
          fill="#6366F1"
          fillOpacity="0.55"
        />

        {/* Guide (center) */}
        <circle
          cx="160"
          cy="68"
          r="8"
          fill="#121216"
          stroke="#6366F1"
          strokeOpacity="0.75"
          strokeWidth="1.5"
          filter="url(#pad-glow)"
        />
        <circle cx="160" cy="68" r="3.5" fill="#6366F1" fillOpacity="0.85" />

        {/* View / Menu pills */}
        <rect
          x="138"
          y="92"
          width="14"
          height="8"
          rx="2"
          fill="#121216"
          stroke="#6366F1"
          strokeOpacity="0.4"
        />
        <rect
          x="168"
          y="92"
          width="14"
          height="8"
          rx="2"
          fill="#121216"
          stroke="#6366F1"
          strokeOpacity="0.4"
        />

        {/* Left stick (upper left — Xbox layout) */}
        <circle
          cx="104"
          cy="86"
          r="20"
          fill="#121216"
          stroke="#6366F1"
          strokeOpacity="0.55"
        />
        <circle
          cx="104"
          cy="86"
          r="11"
          fill="#1e1f28"
          stroke="#6366F1"
          strokeOpacity="0.9"
          filter="url(#pad-glow)"
        />

        {/* D-pad (below left stick) */}
        <g
          transform="translate(88,118)"
          fill="#121216"
          stroke="#6366F1"
          strokeOpacity="0.7"
          strokeWidth="1.25"
        >
          <rect x="10" y="0" width="12" height="32" rx="2.5" />
          <rect x="0" y="10" width="32" height="12" rx="2.5" />
        </g>

        {/* Right stick (lower inward — Xbox layout) */}
        <circle
          cx="216"
          cy="118"
          r="18"
          fill="#121216"
          stroke="#6366F1"
          strokeOpacity="0.45"
        />
        <circle
          cx="216"
          cy="118"
          r="9"
          fill="#1e1f28"
          stroke="#a5b4fc"
          strokeOpacity="0.65"
        />

        {/* Face buttons — diamond: Y top, X left, B right, A bottom */}
        <g
          fontFamily="var(--font-mono), monospace"
          fontSize="10"
          fontWeight="700"
          textAnchor="middle"
          dominantBaseline="central"
        >
          {/* Y */}
          <circle
            cx="236"
            cy="68"
            r="11"
            fill="#121216"
            stroke="#6366F1"
            strokeWidth="1.75"
            filter="url(#pad-glow)"
          />
          <text x="236" y="68" fill="#a5b4fc">
            Y
          </text>
          {/* X */}
          <circle
            cx="216"
            cy="88"
            r="11"
            fill="#121216"
            stroke="#6366F1"
            strokeWidth="1.5"
          />
          <text x="216" y="88" fill="#c7d2fe">
            X
          </text>
          {/* B */}
          <circle
            cx="256"
            cy="88"
            r="11"
            fill="#121216"
            stroke="#6366F1"
            strokeWidth="1.5"
          />
          <text x="256" y="88" fill="#e0e7ff">
            B
          </text>
          {/* A */}
          <circle
            cx="236"
            cy="108"
            r="11"
            fill="#121216"
            stroke="#6366F1"
            strokeWidth="1.75"
            filter="url(#pad-glow)"
          />
          <text x="236" y="108" fill="#a5b4fc">
            A
          </text>
        </g>
      </svg>
    </div>
  );
}
