import { useCallback, useEffect, useRef } from "react";
import {
  createPlayStreakSync,
  type PlayStreakCloudFields,
  type PlayStreakCloudPatch,
} from "../profile/playStreak";

const ACTIVITY_EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const;
const ACTIVITY_THROTTLE_MS = 5_000;
const ROLLOVER_CHECK_MS = 60_000;

type Options<T extends PlayStreakCloudFields> = {
  userId: string | null | undefined;
  cloud: PlayStreakCloudFields | null | undefined;
  send: (patch: PlayStreakCloudPatch) => Promise<T>;
  onSynced?: (result: T) => void;
  /** True while the user is active without DOM input, such as in a game. */
  continuous?: boolean;
  /** Count the start even if the window reports hidden (desktop shell). */
  countHiddenStart?: boolean;
};

/**
 * Counts today toward the play streak on start and on any activity after the
 * local date rolls over. Uses the caller's existing profile data.
 * Returns a callback for activity the DOM does not report (gamepad, launch).
 */
export function usePlayStreakSync<T extends PlayStreakCloudFields>({
  userId,
  cloud,
  send,
  onSynced,
  continuous = false,
  countHiddenStart = false,
}: Options<T>): () => void {
  const latest = useRef({ cloud, send, onSynced, continuous, countHiddenStart });
  latest.current = { cloud, send, onSynced, continuous, countHiddenStart };
  const syncRef = useRef<ReturnType<typeof createPlayStreakSync<T>> | null>(null);
  const lastNoteRef = useRef(0);
  const ready = Boolean(userId && cloud);

  useEffect(() => {
    if (!ready || !userId) return;
    const sync = createPlayStreakSync<T>({
      userId,
      getCloud: () => latest.current.cloud,
      send: (patch) => latest.current.send(patch),
      onSynced: (result) => latest.current.onSynced?.(result),
    });
    syncRef.current = sync;
    lastNoteRef.current = 0;

    const visible = () => document.visibilityState !== "hidden";
    const note = () => {
      lastNoteRef.current = Date.now();
      sync.noteActivity();
    };
    const onInput = () => {
      if (Date.now() - lastNoteRef.current < ACTIVITY_THROTTLE_MS) return;
      if (visible()) note();
    };
    const onResume = () => {
      if (visible()) note();
    };

    sync.refresh();
    if (visible() || latest.current.continuous || latest.current.countHiddenStart) note();

    const id = window.setInterval(() => {
      if (latest.current.continuous) note();
    }, ROLLOVER_CHECK_MS);
    for (const ev of ACTIVITY_EVENTS) {
      window.addEventListener(ev, onInput, { passive: true, capture: true });
    }
    window.addEventListener("focus", onResume);
    window.addEventListener("pageshow", onResume);
    window.addEventListener("online", sync.retryNow);
    document.addEventListener("visibilitychange", onResume);

    return () => {
      window.clearInterval(id);
      for (const ev of ACTIVITY_EVENTS) {
        window.removeEventListener(ev, onInput, { capture: true });
      }
      window.removeEventListener("focus", onResume);
      window.removeEventListener("pageshow", onResume);
      window.removeEventListener("online", sync.retryNow);
      document.removeEventListener("visibilitychange", onResume);
      sync.dispose();
      syncRef.current = null;
    };
  }, [ready, userId]);

  const cloudDays = cloud?.play_streak_days;
  const cloudLast = cloud?.last_active_date;
  useEffect(() => {
    syncRef.current?.refresh();
  }, [cloudDays, cloudLast]);

  useEffect(() => {
    if (continuous) syncRef.current?.noteActivity();
  }, [continuous]);

  return useCallback(() => {
    syncRef.current?.noteActivity();
  }, []);
}
