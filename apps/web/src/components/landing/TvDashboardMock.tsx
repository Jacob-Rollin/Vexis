"use client";

/**
 * Angled CSS/React mock of the Vexis 10-foot TV dashboard.
 * Fake cover titles only — no copyrighted art.
 */

const COVERS = [
  { title: "Neon Drift", hue: "215 80% 48%" },
  { title: "Star Keel", hue: "262 55% 42%" },
  { title: "Pixel Tide", hue: "168 60% 36%" },
  { title: "Void Relay", hue: "340 55% 42%" },
  { title: "Arcade Spire", hue: "32 85% 48%" },
] as const;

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
                style={{ ["--tile-hue" as string]: cover.hue }}
              >
                <span className="tv-mock-tile-art" />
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
