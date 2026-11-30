"use client";

/** Interactive-looking dual-stick pad with Electric Indigo accents + A/B/Y glyphs. */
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

        {/* Body */}
        <path
          d="M48 72c8-28 28-44 56-44h112c28 0 48 16 56 44l18 52c6 18-4 36-24 40H54c-20-4-30-22-24-40l18-52z"
          fill="url(#pad-body)"
          stroke="#6366F1"
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />
        {/* Grip accents */}
        <path
          d="M54 120c-10 8-18 22-14 34 18 4 36-2 48-14"
          fill="none"
          stroke="#6366F1"
          strokeOpacity="0.35"
          strokeWidth="2"
        />
        <path
          d="M266 120c10 8 18 22 14 34-18 4-36-2-48-14"
          fill="none"
          stroke="#6366F1"
          strokeOpacity="0.35"
          strokeWidth="2"
        />

        {/* D-pad */}
        <g transform="translate(78,78)" fill="#121216" stroke="#6366F1" strokeOpacity="0.7">
          <rect x="10" y="0" width="14" height="34" rx="3" />
          <rect x="0" y="10" width="34" height="14" rx="3" />
        </g>

        {/* Left stick */}
        <circle cx="128" cy="118" r="18" fill="#121216" stroke="#6366F1" strokeOpacity="0.55" />
        <circle cx="128" cy="118" r="10" fill="#1e1f28" stroke="#6366F1" strokeOpacity="0.85" filter="url(#pad-glow)" />

        {/* Right stick */}
        <circle cx="198" cy="118" r="16" fill="#121216" stroke="#6366F1" strokeOpacity="0.45" />
        <circle cx="198" cy="118" r="8" fill="#1e1f28" stroke="#a5b4fc" strokeOpacity="0.6" />

        {/* Face buttons — Y / B / A (indigo highlights) */}
        <g fontFamily="var(--font-mono), monospace" fontSize="11" fontWeight="700" textAnchor="middle">
          <circle cx="232" cy="72" r="11" fill="#121216" stroke="#6366F1" strokeWidth="1.75" filter="url(#pad-glow)" />
          <text x="232" y="76" fill="#a5b4fc">
            Y
          </text>
          <circle cx="252" cy="92" r="11" fill="#121216" stroke="#6366F1" strokeWidth="1.5" />
          <text x="252" y="96" fill="#c7d2fe">
            B
          </text>
          <circle cx="212" cy="92" r="11" fill="#121216" stroke="#6366F1" strokeWidth="1.5" />
          <text x="212" y="96" fill="#e0e7ff">
            A
          </text>
        </g>

        {/* Shoulder hints */}
        <rect x="86" y="34" width="36" height="8" rx="3" fill="#6366F1" fillOpacity="0.35" />
        <rect x="198" y="34" width="36" height="8" rx="3" fill="#6366F1" fillOpacity="0.55" />
      </svg>
    </div>
  );
}
