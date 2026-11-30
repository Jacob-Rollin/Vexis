"use client";

/**
 * Angled CSS/React mock of the Vexis 10-foot TV dashboard.
 * Stylized geometric / synthwave SVG covers — fake titles only, no copyrighted art.
 */

type Cover = {
  title: string;
  accent: string;
  accent2: string;
  motif: "drift" | "keel" | "tide" | "void" | "spire";
};

const COVERS: readonly Cover[] = [
  {
    title: "Neon Drift",
    accent: "#38bdf8",
    accent2: "#6366f1",
    motif: "drift",
  },
  {
    title: "Star Keel",
    accent: "#a78bfa",
    accent2: "#6366f1",
    motif: "keel",
  },
  {
    title: "Pixel Tide",
    accent: "#2dd4bf",
    accent2: "#0ea5e9",
    motif: "tide",
  },
  {
    title: "Void Relay",
    accent: "#fb7185",
    accent2: "#6366f1",
    motif: "void",
  },
  {
    title: "Arcade Spire",
    accent: "#fbbf24",
    accent2: "#f97316",
    motif: "spire",
  },
] as const;

function CoverArt({ cover }: { cover: Cover }) {
  const { accent, accent2, title, motif } = cover;
  return (
    <svg
      className="tv-mock-tile-svg"
      viewBox="0 0 120 160"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={title}
    >
      <defs>
        <linearGradient id={`sky-${motif}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0b1020" />
          <stop offset="55%" stopColor="#12162a" />
          <stop offset="100%" stopColor="#09090b" />
        </linearGradient>
        <linearGradient id={`glow-${motif}`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor={accent2} stopOpacity="0.85" />
          <stop offset="100%" stopColor={accent} stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id={`grid-${motif}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={accent} stopOpacity="0" />
          <stop offset="40%" stopColor={accent} stopOpacity="0.35" />
          <stop offset="100%" stopColor={accent2} stopOpacity="0.7" />
        </linearGradient>
      </defs>

      <rect width="120" height="160" fill={`url(#sky-${motif})`} rx="6" />

      {/* Horizon sun / orb */}
      <circle cx="60" cy="58" r="22" fill={`url(#glow-${motif})`} opacity="0.9" />
      <circle cx="60" cy="58" r="14" fill="#0b1020" opacity="0.35" />

      {/* Perspective grid floor */}
      <path
        d="M0 96 L60 72 L120 96 L120 160 L0 160 Z"
        fill={`url(#grid-${motif})`}
        opacity="0.55"
      />
      {[-40, -20, 0, 20, 40].map((x) => (
        <line
          key={`v-${motif}-${x}`}
          x1={60 + x * 0.15}
          y1="74"
          x2={60 + x}
          y2="160"
          stroke={accent}
          strokeWidth="0.7"
          opacity="0.45"
        />
      ))}
      {[88, 102, 118, 136, 152].map((y, i) => (
        <line
          key={`h-${motif}-${y}`}
          x1={8 + i * 2}
          y1={y}
          x2={112 - i * 2}
          y2={y}
          stroke={accent2}
          strokeWidth="0.6"
          opacity={0.25 + i * 0.08}
        />
      ))}

      {/* Motif geometry */}
      {motif === "drift" && (
        <>
          <path
            d="M18 48 L42 36 L48 52 Z"
            fill={accent}
            opacity="0.85"
          />
          <path
            d="M78 40 L102 52 L86 62 Z"
            fill={accent2}
            opacity="0.75"
          />
        </>
      )}
      {motif === "keel" && (
        <path
          d="M60 28 L78 70 L60 88 L42 70 Z"
          fill="none"
          stroke={accent}
          strokeWidth="2.2"
          opacity="0.9"
        />
      )}
      {motif === "tide" && (
        <>
          <path
            d="M12 70 Q36 58 60 70 T108 70"
            fill="none"
            stroke={accent}
            strokeWidth="2"
          />
          <path
            d="M16 82 Q40 70 60 82 T104 82"
            fill="none"
            stroke={accent2}
            strokeWidth="1.6"
            opacity="0.8"
          />
        </>
      )}
      {motif === "void" && (
        <>
          <circle cx="60" cy="48" r="18" fill="none" stroke={accent} strokeWidth="1.8" />
          <circle cx="60" cy="48" r="8" fill={accent2} opacity="0.85" />
          <line x1="28" y1="48" x2="42" y2="48" stroke={accent} strokeWidth="1.4" />
          <line x1="78" y1="48" x2="92" y2="48" stroke={accent} strokeWidth="1.4" />
        </>
      )}
      {motif === "spire" && (
        <path
          d="M60 24 L72 96 L60 110 L48 96 Z"
          fill={accent}
          opacity="0.88"
        />
      )}

      {/* Bold title block */}
      <rect x="8" y="118" width="104" height="32" rx="4" fill="#09090b" opacity="0.72" />
      <text
        x="60"
        y="138"
        textAnchor="middle"
        fill="#f8fafc"
        fontFamily="Outfit, system-ui, sans-serif"
        fontSize="11"
        fontWeight="700"
        letterSpacing="0.04em"
      >
        {title.toUpperCase()}
      </text>
    </svg>
  );
}

export default function TvDashboardMock() {
  return (
    <div className="tv-mock" aria-hidden>
      <div className="tv-mock-glow" />
      <div className="tv-mock-stage">
        <div className="tv-mock-chrome">
          <div className="tv-mock-top">
            <span className="tv-mock-brand">Library</span>
            <span className="tv-mock-tabs">
              <span className="is-active">Home</span>
              <span>Recent</span>
              <span>Friends</span>
            </span>
            <span className="tv-mock-profile-dot" />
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
              <kbd>Y</kbd> Favorite
            </span>
            <span>
              <kbd>LB/RB</kbd> Switch Tab
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
