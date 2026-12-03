import { useMemo, useState } from "react";
import { getOnThisDay } from "@retro-gaming/shared";

type Props = {
  /** Prefer non-focusable chrome; set true only when pad expand/dismiss is needed. */
  focusable?: boolean;
};

function CalendarIcon() {
  return (
    <svg
      className="on-this-day-icon"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden
    >
      <rect
        x="2"
        y="3.5"
        width="12"
        height="10.5"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.25"
      />
      <path
        d="M2 6.5h12"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <path
        d="M5.25 2.25v2.5M10.75 2.25v2.5"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Compact “On This Day in Gaming” trivia chrome.
 * Default: non-focusable. Optional single focus node expands; B/click collapses.
 */
export default function OnThisDayPill({ focusable = false }: Props) {
  const entry = useMemo(() => getOnThisDay(new Date()), []);
  const [expanded, setExpanded] = useState(false);

  const body = (
    <>
      <span className="on-this-day-head">
        <CalendarIcon />
        <span className="on-this-day-kicker">ON THIS DAY • {entry.year}</span>
      </span>
      {expanded || !focusable ? (
        <span className="on-this-day-text">{entry.text}</span>
      ) : (
        <span className="on-this-day-text on-this-day-text--teaser">
          {entry.text.length > 64 ? `${entry.text.slice(0, 61)}…` : entry.text}
        </span>
      )}
    </>
  );

  if (!focusable) {
    return (
      <aside className="on-this-day" aria-label="On This Day in Gaming">
        {body}
      </aside>
    );
  }

  return (
    <button
      type="button"
      className={`on-this-day on-this-day--focusable${expanded ? " is-expanded" : ""}`}
      data-console-focus="home-on-this-day"
      aria-expanded={expanded}
      aria-label="On This Day in Gaming"
      onClick={() => setExpanded((v) => !v)}
      onKeyDown={(e) => {
        if (e.key === "Escape" || e.key === "Backspace" || e.key === "b" || e.key === "B") {
          if (expanded) {
            e.preventDefault();
            e.stopPropagation();
            setExpanded(false);
          }
        }
      }}
    >
      {body}
      <span className="on-this-day-hint" aria-hidden>
        {expanded ? "B · Dismiss" : "A · Expand"}
      </span>
    </button>
  );
}
