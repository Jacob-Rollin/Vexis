import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { displayCoverUrl } from "../lib/gameCover";
import {
  formatGamePlayHoursPlayed,
  getGamePlaySeconds,
} from "../lib/gamePlaytimeLocal";
import { gameDisplayTitle } from "../lib/libraryDisplay";
import CoverArtImage from "./CoverArtImage";

type AttractGame = {
  id: string;
  title: string;
  coverArtUrl: string | null;
  coverRemoteUrl?: string | null;
  customCoverOverride?: boolean | null;
  lastPlayedAt: string | null;
  remoteGameId?: string | null;
  raGameId?: number | null;
  contentCrc32?: string | null;
  contentSha1?: string | null;
  contentMd5?: string | null;
};

type Props = {
  open: boolean;
  userId: string;
  games: AttractGame[];
  clock: string;
  onDismiss: () => void;
};

const STICK_DEADZONE = 0.35;
const MAX_TILES = 24;

/** Same picker as Jump Back In / Library — scrape, local cache, Change Cover. */
function attractCover(game: AttractGame): string | null {
  return displayCoverUrl(game);
}

/**
 * Home-only Attract Mode — dark-glass clock + last-played pill over
 * drifting library covers (`displayCoverUrl`) via shared `CoverArtImage`
 * (freeze-safe micro-cover melt — never filter:blur dual-decode / https banners).
 * Any pad / key / pointer dismisses without firing Resume underneath.
 */
export default function AttractModeOverlay({
  open,
  userId,
  games,
  clock,
  onDismiss,
}: Props) {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  const [tickClock, setTickClock] = useState(clock);

  useEffect(() => {
    if (!open) return;
    setTickClock(clock);
  }, [clock, open]);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => {
      try {
        setTickClock(
          new Intl.DateTimeFormat(undefined, {
            hour: "numeric",
            minute: "2-digit",
          }).format(new Date()),
        );
      } catch {
        setTickClock(
          new Date().toLocaleTimeString(undefined, {
            hour: "numeric",
            minute: "2-digit",
          }),
        );
      }
    }, 15_000);
    return () => window.clearInterval(id);
  }, [open]);

  const tiles = useMemo(() => {
    const withArt = games
      .map((g) => ({ game: g, cover: attractCover(g) }))
      .filter((x): x is { game: AttractGame; cover: string } => Boolean(x.cover));
    // Prefer recently played first, then fill from the rest.
    const recent = [...withArt]
      .filter((x) => x.game.lastPlayedAt)
      .sort((a, b) =>
        (b.game.lastPlayedAt ?? "").localeCompare(a.game.lastPlayedAt ?? ""),
      );
    const rest = withArt.filter(
      (x) => !recent.some((r) => r.game.id === x.game.id),
    );
    const ordered = [...recent, ...rest].slice(0, MAX_TILES);
    // Duplicate once when sparse so the drift loop still reads as a wash.
    if (ordered.length > 0 && ordered.length < 8) {
      return [...ordered, ...ordered].slice(0, Math.min(16, ordered.length * 2));
    }
    return ordered;
  }, [games]);

  const lastPlayed = useMemo(() => {
    const sorted = [...games]
      .filter((g) => g.lastPlayedAt)
      .sort((a, b) =>
        (b.lastPlayedAt ?? "").localeCompare(a.lastPlayedAt ?? ""),
      );
    return sorted[0] ?? null;
  }, [games]);

  const lastPlayedCover = lastPlayed ? attractCover(lastPlayed) : null;
  const lastPlayedHours = lastPlayed
    ? formatGamePlayHoursPlayed(getGamePlaySeconds(userId, lastPlayed))
    : null;

  // Capture-phase dismiss — stop events so Home Resume never fires.
  useEffect(() => {
    if (!open) return;

    const dismiss = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      onDismissRef.current();
    };

    const opts: AddEventListenerOptions = { capture: true };
    window.addEventListener("pointerdown", dismiss, opts);
    window.addEventListener("keydown", dismiss, opts);
    window.addEventListener("wheel", dismiss, opts);
    window.addEventListener("touchstart", dismiss, opts);

    let raf = 0;
    let prevPacked = "";
    const pollPad = () => {
      const pads = navigator.getGamepads?.() ?? [];
      let packed = "";
      for (const pad of pads) {
        if (!pad) continue;
        for (const btn of pad.buttons) {
          if (btn.pressed) packed += "1";
        }
        for (const axis of pad.axes) {
          if (Math.abs(axis) > STICK_DEADZONE) packed += "a";
        }
      }
      if (packed && packed !== prevPacked) {
        onDismissRef.current();
      }
      prevPacked = packed;
      raf = window.requestAnimationFrame(pollPad);
    };
    raf = window.requestAnimationFrame(pollPad);

    return () => {
      window.removeEventListener("pointerdown", dismiss, opts);
      window.removeEventListener("keydown", dismiss, opts);
      window.removeEventListener("wheel", dismiss, opts);
      window.removeEventListener("touchstart", dismiss, opts);
      window.cancelAnimationFrame(raf);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="attract-mode"
      role="dialog"
      aria-modal="true"
      aria-label="Attract mode"
    >
      <div className="attract-mode-scrim" aria-hidden />
      <div className="attract-mode-grid" aria-hidden>
        {tiles.map((tile, i) => (
          <div
            key={`${tile.game.id}-${i}`}
            className="attract-mode-tile"
            style={
              {
                "--attract-i": i,
                "--attract-delay": `${(i % 7) * -2.4}s`,
                "--attract-dur": `${28 + (i % 5) * 3}s`,
                "--attract-x": `${((i * 37) % 90) - 5}%`,
                "--attract-y": `${((i * 53) % 80) - 5}%`,
                "--attract-scale": `${0.85 + (i % 4) * 0.08}`,
              } as CSSProperties
            }
          >
            <CoverArtImage
              src={tile.cover}
              bleedClassName="attract-mode-tile-blur cover-letterbox-bleed"
            />
          </div>
        ))}
      </div>

      <div className="attract-mode-center">
        <p className="attract-mode-clock">{tickClock}</p>
        {lastPlayed ? (
          <div className="attract-mode-pill">
            {lastPlayedCover ? (
              <span className="attract-mode-pill-thumb" aria-hidden>
                <CoverArtImage
                  src={lastPlayedCover}
                  bleedClassName="attract-mode-pill-blur cover-letterbox-bleed"
                />
              </span>
            ) : (
              <span className="attract-mode-pill-thumb is-wash" aria-hidden />
            )}
            <span className="attract-mode-pill-text">
              {gameDisplayTitle(lastPlayed.title)}
              {lastPlayedHours ? (
                <>
                  <span className="attract-mode-pill-sep" aria-hidden>
                    ·
                  </span>
                  {lastPlayedHours}
                </>
              ) : null}
            </span>
          </div>
        ) : null}
      </div>

      <p className="attract-mode-cta">Press any button to resume</p>
    </div>
  );
}
