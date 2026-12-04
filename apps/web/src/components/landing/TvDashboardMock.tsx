"use client";

/**
 * Angled CSS/React mock of the Vexis desktop Library — Xbox-style top chrome, // pragma: allowlist secret
 * charcoal console panel, focus rings in brand purple (#B84DFF).
 * Stylized geometric covers only (fake titles — no copyrighted art).
 */

type Cover = {
  title: string;
  accent: string;
  accent2: string;
  motif: "drift" | "keel" | "tide" | "void" | "spire";
  console: string;
};

const COVERS: readonly Cover[] = [
  {
    title: "Neon Drift",
    accent: "#38bdf8",
    accent2: "#ec4899",
    motif: "drift",
    console: "SNES",
  },
  {
    title: "Star Keel",
    accent: "#a78bfa",
    accent2: "#6366f1",
    motif: "keel",
    console: "N64",
  },
  {
    title: "Pixel Tide",
    accent: "#2dd4bf",
    accent2: "#0ea5e9",
    motif: "tide",
    console: "PS1",
  },
  {
    title: "Void Relay",
    accent: "#fb7185",
    accent2: "#6366f1",
    motif: "void",
    console: "GBA",
  },
  {
    title: "Arcade Spire",
    accent: "#fbbf24",
    accent2: "#f97316",
    motif: "spire",
    console: "ARCADE",
  },
] as const;

const PRIMARY_TABS = [
  "Home",
  "Store",
  "Library",
  "Friends",
  "Profile",
] as const;

const FILTER_CHIPS = ["All", "Recent", "N64", "SNES", "GBA"] as const;

function ConsoleTag({ label }: { label: string }) {
  return (
    <g>
      <rect
        x="6"
        y="6"
        width={label.length * 5.2 + 10}
        height="14"
        rx="3"
        fill="rgba(15,23,42,0.55)"
        stroke="rgba(248,250,252,0.28)"
        strokeWidth="0.6"
      />
      <text
        x="11"
        y="16"
        fill="rgba(248,250,252,0.92)"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        fontSize="7.5"
        fontWeight="700"
        letterSpacing="0.08em"
      >
        {label}
      </text>
    </g>
  );
}

function GlossSheen({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`sheen-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="28%" stopColor="#ffffff" stopOpacity="0.06" />
          <stop offset="55%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        d="M6 6 H114 V52 Q70 78 6 100 Z"
        fill={`url(#sheen-${id})`}
        opacity="0.85"
        pointerEvents="none"
      />
    </>
  );
}

function DriftArt({ accent, accent2 }: { accent: string; accent2: string }) {
  return (
    <>
      <defs>
        <linearGradient id="drift-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1a0533" />
          <stop offset="40%" stopColor="#2d0a4e" />
          <stop offset="70%" stopColor="#4c1d95" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
        <linearGradient id="drift-sun" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="45%" stopColor={accent2} />
          <stop offset="100%" stopColor={accent} stopOpacity="0.2" />
        </linearGradient>
        <linearGradient id="drift-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={accent2} stopOpacity="0.15" />
          <stop offset="100%" stopColor={accent} stopOpacity="0.75" />
        </linearGradient>
        <radialGradient id="drift-haze" cx="50%" cy="42%" r="45%">
          <stop offset="0%" stopColor={accent2} stopOpacity="0.45" />
          <stop offset="100%" stopColor="#1a0533" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="120" height="160" fill="url(#drift-sky)" rx="6" />
      <rect width="120" height="160" fill="url(#drift-haze)" rx="6" />
      <path
        d="M0 88 L18 62 L32 78 L48 50 L68 74 L86 44 L104 70 L120 58 L120 100 L0 100 Z"
        fill="#120526"
        opacity="0.9"
      />
      <path
        d="M0 96 L22 72 L40 88 L58 64 L78 86 L96 58 L120 78 L120 110 L0 110 Z"
        fill="#1e0a3c"
        opacity="0.85"
      />
      <circle cx="60" cy="78" r="26" fill="url(#drift-sun)" />
      <circle cx="60" cy="78" r="16" fill={accent2} opacity="0.35" />
      <path d="M0 96 L60 78 L120 96 L120 160 L0 160 Z" fill="url(#drift-floor)" />
      {[-50, -30, -10, 10, 30, 50].map((x) => (
        <line
          key={`dv-${x}`}
          x1={60 + x * 0.08}
          y1="80"
          x2={60 + x}
          y2="160"
          stroke={accent}
          strokeWidth="0.7"
          opacity="0.55"
        />
      ))}
      {[92, 104, 118, 134, 150].map((y, i) => (
        <line
          key={`dh-${y}`}
          x1={4 + i * 1.5}
          y1={y}
          x2={116 - i * 1.5}
          y2={y}
          stroke={accent2}
          strokeWidth="0.65"
          opacity={0.3 + i * 0.08}
        />
      ))}
      <path
        d="M52 96 L48 160 M68 96 L72 160"
        fill="none"
        stroke="#f8fafc"
        strokeWidth="1.1"
        opacity="0.55"
        strokeDasharray="6 5"
      />
      <path d="M14 42 L38 36" stroke={accent} strokeWidth="1.4" opacity="0.7" />
      <path d="M88 34 L110 42" stroke={accent2} strokeWidth="1.4" opacity="0.65" />
      <path d="M20 54 L44 50" stroke={accent} strokeWidth="0.9" opacity="0.45" />
    </>
  );
}

function KeelArt({ accent, accent2 }: { accent: string; accent2: string }) {
  return (
    <>
      <defs>
        <linearGradient id="keel-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#020617" />
          <stop offset="55%" stopColor="#0f172a" />
          <stop offset="100%" stopColor="#1e1b4b" />
        </linearGradient>
        <radialGradient id="keel-nebula" cx="70%" cy="28%" r="50%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.55" />
          <stop offset="60%" stopColor={accent2} stopOpacity="0.2" />
          <stop offset="100%" stopColor="#020617" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="keel-planet" cx="40%" cy="35%" r="55%">
          <stop offset="0%" stopColor="#c4b5fd" />
          <stop offset="45%" stopColor={accent} />
          <stop offset="100%" stopColor="#312e81" />
        </radialGradient>
      </defs>
      <rect width="120" height="160" fill="url(#keel-sky)" rx="6" />
      <rect width="120" height="160" fill="url(#keel-nebula)" rx="6" />
      {[
        [12, 18],
        [28, 34],
        [48, 14],
        [72, 22],
        [96, 12],
        [108, 40],
        [18, 58],
        [88, 62],
        [40, 72],
        [104, 78],
        [8, 92],
        [60, 48],
      ].map(([x, y], i) => (
        <circle
          key={`ks-${i}`}
          cx={x}
          cy={y}
          r={i % 3 === 0 ? 1.2 : 0.7}
          fill="#e2e8f0"
          opacity={0.45 + (i % 4) * 0.12}
        />
      ))}
      <circle cx="78" cy="52" r="28" fill="url(#keel-planet)" />
      <ellipse
        cx="78"
        cy="52"
        rx="36"
        ry="8"
        fill="none"
        stroke={accent2}
        strokeWidth="1.4"
        opacity="0.75"
        transform="rotate(-18 78 52)"
      />
      <ellipse
        cx="78"
        cy="52"
        rx="36"
        ry="8"
        fill="none"
        stroke={accent}
        strokeWidth="0.7"
        opacity="0.4"
        transform="rotate(-18 78 52)"
      />
      <circle cx="28" cy="88" r="12" fill={accent2} opacity="0.85" />
      <circle cx="24" cy="84" r="4" fill="#1e1b4b" opacity="0.45" />
      <circle cx="32" cy="92" r="2.5" fill="#1e1b4b" opacity="0.35" />
      <circle cx="100" cy="118" r="8" fill={accent} opacity="0.55" />
      <path
        d="M18 138 L42 108 L60 98 L78 108 L102 138 Z"
        fill="#0b1020"
        opacity="0.75"
      />
      <path
        d="M42 108 L60 98 L78 108"
        fill="none"
        stroke={accent}
        strokeWidth="1.6"
        opacity="0.9"
      />
      <line x1="60" y1="98" x2="60" y2="138" stroke={accent2} strokeWidth="1" opacity="0.6" />
    </>
  );
}

function TideArt({ accent, accent2 }: { accent: string; accent2: string }) {
  return (
    <>
      <defs>
        <linearGradient id="tide-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#082f49" />
          <stop offset="45%" stopColor="#0e7490" />
          <stop offset="100%" stopColor="#042f2e" />
        </linearGradient>
        <linearGradient id="tide-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={accent} stopOpacity="0.35" />
          <stop offset="50%" stopColor={accent2} stopOpacity="0.55" />
          <stop offset="100%" stopColor="#134e4a" stopOpacity="0.9" />
        </linearGradient>
        <linearGradient id="tide-sun" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="100%" stopColor="#67e8f9" stopOpacity="0.3" />
        </linearGradient>
      </defs>
      <rect width="120" height="160" fill="url(#tide-sky)" rx="6" />
      <circle cx="88" cy="42" r="18" fill="url(#tide-sun)" opacity="0.85" />
      <circle cx="88" cy="42" r="10" fill="#ecfeff" opacity="0.35" />
      <rect x="14" y="68" width="22" height="10" fill="#115e59" opacity="0.8" />
      <rect x="18" y="60" width="14" height="8" fill="#0f766e" opacity="0.85" />
      <rect x="22" y="54" width="6" height="6" fill="#14b8a6" opacity="0.7" />
      <rect x="78" y="72" width="28" height="8" fill="#115e59" opacity="0.75" />
      <rect x="84" y="66" width="16" height="6" fill="#0f766e" opacity="0.8" />
      <path
        d="M0 96 Q15 86 30 96 T60 96 T90 96 T120 96 L120 160 L0 160 Z"
        fill="url(#tide-water)"
        opacity="0.55"
      />
      <path
        d="M0 108 Q20 98 40 108 T80 108 T120 108 L120 160 L0 160 Z"
        fill={accent}
        opacity="0.35"
      />
      <path
        d="M0 122 Q18 112 36 122 T72 122 T108 122 T120 122 L120 160 L0 160 Z"
        fill={accent2}
        opacity="0.45"
      />
      <path
        d="M0 136 Q22 128 44 136 T88 136 T120 136 L120 160 L0 160 Z"
        fill="#042f2e"
        opacity="0.7"
      />
      <path
        d="M0 108 Q20 98 40 108 T80 108 T120 108"
        fill="none"
        stroke="#ecfeff"
        strokeWidth="1.2"
        opacity="0.55"
      />
      <path
        d="M0 122 Q18 112 36 122 T72 122 T108 122"
        fill="none"
        stroke="#a5f3fc"
        strokeWidth="1"
        opacity="0.45"
      />
      <rect x="48" y="118" width="4" height="3" fill="#f0fdfa" opacity="0.7" />
      <rect x="70" y="130" width="3" height="2" fill="#ccfbf1" opacity="0.6" />
      <rect x="32" y="140" width="5" height="3" fill="#f0fdfa" opacity="0.5" />
    </>
  );
}

function VoidArt({ accent, accent2 }: { accent: string; accent2: string }) {
  return (
    <>
      <defs>
        <linearGradient id="void-sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0c0a14" />
          <stop offset="50%" stopColor="#1a1030" />
          <stop offset="100%" stopColor="#0f0520" />
        </linearGradient>
        <radialGradient id="void-core" cx="50%" cy="48%" r="40%">
          <stop offset="0%" stopColor="#fda4af" />
          <stop offset="35%" stopColor={accent} />
          <stop offset="70%" stopColor={accent2} stopOpacity="0.7" />
          <stop offset="100%" stopColor="#0c0a14" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="void-rim" cx="50%" cy="48%" r="48%">
          <stop offset="60%" stopColor={accent2} stopOpacity="0" />
          <stop offset="85%" stopColor={accent} stopOpacity="0.55" />
          <stop offset="100%" stopColor={accent2} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="120" height="160" fill="url(#void-sky)" rx="6" />
      {[
        [10, 20],
        [30, 40],
        [50, 16],
        [70, 28],
        [95, 18],
        [110, 48],
        [16, 70],
        [100, 80],
        [8, 110],
        [112, 120],
        [40, 130],
        [80, 140],
      ].map(([x, y], i) => (
        <circle
          key={`vs-${i}`}
          cx={x}
          cy={y}
          r={0.6 + (i % 3) * 0.3}
          fill="#e2e8f0"
          opacity={0.35 + (i % 5) * 0.1}
        />
      ))}
      <circle cx="60" cy="76" r="46" fill="url(#void-rim)" />
      <circle
        cx="60"
        cy="76"
        r="40"
        fill="none"
        stroke={accent2}
        strokeWidth="1.5"
        opacity="0.55"
        strokeDasharray="4 3"
      />
      <circle
        cx="60"
        cy="76"
        r="32"
        fill="none"
        stroke={accent}
        strokeWidth="2"
        opacity="0.75"
      />
      <circle
        cx="60"
        cy="76"
        r="24"
        fill="none"
        stroke={accent2}
        strokeWidth="1.2"
        opacity="0.5"
      />
      <circle cx="60" cy="76" r="18" fill="url(#void-core)" />
      <circle cx="60" cy="76" r="8" fill="#0c0a14" opacity="0.85" />
      <circle cx="60" cy="76" r="3.5" fill={accent} opacity="0.95" />
      {[0, 45, 90, 135].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const x1 = 60 + Math.cos(rad) * 20;
        const y1 = 76 + Math.sin(rad) * 20;
        const x2 = 60 + Math.cos(rad) * 48;
        const y2 = 76 + Math.sin(rad) * 48;
        return (
          <line
            key={`vl-${deg}`}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={accent}
            strokeWidth="1.1"
            opacity="0.4"
          />
        );
      })}
      <ellipse cx="60" cy="138" rx="28" ry="6" fill={accent} opacity="0.18" />
    </>
  );
}

function SpireArt({ accent, accent2 }: { accent: string; accent2: string }) {
  return (
    <>
      <defs>
        <linearGradient id="spire-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1c1917" />
          <stop offset="50%" stopColor="#292524" />
          <stop offset="100%" stopColor="#0c0a09" />
        </linearGradient>
        <linearGradient id="spire-face" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={accent} />
          <stop offset="100%" stopColor={accent2} />
        </linearGradient>
        <linearGradient id="spire-side" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={accent2} />
          <stop offset="100%" stopColor="#7c2d12" />
        </linearGradient>
        <linearGradient id="spire-top" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="100%" stopColor={accent} />
        </linearGradient>
      </defs>
      <rect width="120" height="160" fill="url(#spire-sky)" rx="6" />
      {[0, 1, 2, 3, 4, 5].map((row) =>
        [0, 1, 2, 3, 4, 5].map((col) => {
          const y = 112 + row * 8;
          const x = col * 20 + (row % 2) * 10 - 10;
          return (
            <rect
              key={`sc-${row}-${col}`}
              x={x}
              y={y}
              width="20"
              height="8"
              fill={(row + col) % 2 === 0 ? "#1c1917" : "#44403c"}
              opacity="0.55"
            />
          );
        }),
      )}
      <path d="M16 112 L22 70 L28 112 Z" fill="#44403c" opacity="0.7" />
      <path d="M92 112 L100 62 L108 112 Z" fill="#57534e" opacity="0.65" />
      <path d="M60 28 L36 48 L36 118 L60 138 Z" fill="url(#spire-face)" opacity="0.95" />
      <path d="M60 28 L84 48 L84 118 L60 138 Z" fill="url(#spire-side)" opacity="0.9" />
      <path d="M60 18 L84 48 L60 58 L36 48 Z" fill="url(#spire-top)" />
      {[58, 72, 86, 100].map((y) => (
        <g key={`sw-${y}`}>
          <rect x="44" y={y} width="6" height="5" fill="#fef3c7" opacity="0.85" />
          <rect x="70" y={y} width="6" height="5" fill="#fde68a" opacity="0.65" />
        </g>
      ))}
      <path
        d="M60 28 L36 48 L36 118 L60 138 L84 118 L84 48 Z"
        fill="none"
        stroke={accent}
        strokeWidth="1.1"
        opacity="0.7"
      />
      <line x1="60" y1="28" x2="60" y2="138" stroke="#fef3c7" strokeWidth="0.8" opacity="0.5" />
      <ellipse cx="60" cy="140" rx="32" ry="5" fill={accent} opacity="0.25" />
    </>
  );
}

function CoverArt({ cover }: { cover: Cover }) {
  const { accent, accent2, title, motif, console: consoleTag } = cover;
  return (
    <svg
      className="tv-mock-tile-svg"
      viewBox="0 0 120 160"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={title}
    >
      <clipPath id={`clip-${motif}`}>
        <rect width="120" height="160" rx="6" />
      </clipPath>
      <g clipPath={`url(#clip-${motif})`}>
        {motif === "drift" && <DriftArt accent={accent} accent2={accent2} />}
        {motif === "keel" && <KeelArt accent={accent} accent2={accent2} />}
        {motif === "tide" && <TideArt accent={accent} accent2={accent2} />}
        {motif === "void" && <VoidArt accent={accent} accent2={accent2} />}
        {motif === "spire" && <SpireArt accent={accent} accent2={accent2} />}
        <GlossSheen id={motif} />
        <ConsoleTag label={consoleTag} />
      </g>
    </svg>
  );
}

/**
 * Landing hero Library mock — mirrors desktop ConsoleShell topbar + Library BPM.
 */
export default function TvDashboardMock() {
  return (
    <div className="tv-mock" aria-hidden>
      <div className="tv-mock-glow" />
      <div className="tv-mock-stage">
        <div className="tv-mock-chrome">
          {/* Xbox-style top chrome: account left · LB/RB primary tabs · tools right */}
          <div className="tv-mock-topbar">
            <div className="tv-mock-account">
              <span className="tv-mock-avatar" />
              <span className="tv-mock-account-text">
                <span className="tv-mock-gamertag">PlayerOne</span>
                <span className="tv-mock-vx">VX 1840 · Sync 12</span>
              </span>
            </div>
            <nav className="tv-mock-primary" aria-hidden>
              <span className="tv-mock-shoulder">LB</span>
              {PRIMARY_TABS.map((tab) => (
                <span
                  key={tab}
                  className={`tv-mock-primary-item${
                    tab === "Library" ? " is-active" : ""
                  }`}
                >
                  {tab}
                </span>
              ))}
              <span className="tv-mock-shoulder">RB</span>
            </nav>
            <div className="tv-mock-top-tools">
              <span className="tv-mock-bell" />
              <span className="tv-mock-search-pill">Search</span>
            </div>
          </div>

          <div className="tv-mock-library-head">
            <div>
              <p className="tv-mock-eyebrow">Library</p>
              <p className="tv-mock-title">My games</p>
            </div>
            <span className="tv-mock-add-cta">Add Games</span>
          </div>

          <div className="tv-mock-filters">
            <span className="tv-mock-filter-hint">LT</span>
            {FILTER_CHIPS.map((chip, i) => (
              <span
                key={chip}
                className={`tv-mock-chip${i === 0 ? " is-active" : ""}`}
              >
                {chip}
              </span>
            ))}
            <span className="tv-mock-filter-hint">RT</span>
          </div>

          <div className="tv-mock-row">
            {COVERS.map((cover, i) => (
              <div
                key={cover.title}
                className={`tv-mock-tile${i === 1 ? " is-focused" : ""}`}
              >
                <span className="tv-mock-tile-art">
                  <CoverArt cover={cover} />
                </span>
                <span className="tv-mock-tile-title">{cover.title}</span>
              </div>
            ))}
          </div>

          <div className="tv-mock-prompts">
            <span>
              <kbd>A</kbd> Launch
            </span>
            <span>
              <kbd>X</kbd> Options
            </span>
            <span>
              <kbd>Y</kbd> Details
            </span>
            <span>
              <kbd>LB/RB</kbd> Tabs
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
