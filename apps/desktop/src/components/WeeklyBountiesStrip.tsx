import { useCallback, useEffect, useState } from "react";
import { useConvexAuth, useMutation } from "convex/react";
import {
  bountyAwardKey,
  bountyComplete,
  bountyProgressLabel,
  bountyProgressValue,
  formatWeeklyBountyResetCountdown,
  getWeekId,
  getWeeklyBounties,
  invalidateOwnProfileCache,
  invalidateUserMedalsCache,
  markAwardedThisSession,
  markBountyClaimed,
  playUiSfx,
  readBountyProgress,
  type AwardMedalResult,
  type MedalCatalogEntry,
  type WeeklyBountyDef,
  type WeeklyBountyProgress,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";

type Props = {
  userId: string;
  /**
   * Toast-only celebrate after awardKey claim (MedalRuntime.celebrate).
   * Do not use unlock — alreadyHad skips the FIFO toast.
   */
  onCelebrateMedal?: (medalId: string) => void;
  /** Refresh parent when claim succeeds (VX/Sync) — apply response + refetch. */
  onClaimed?: (result: AwardMedalResult) => void;
  /**
   * `home` — horizontal strip (legacy).
   * `panel` — compact vertical stack for the account dropdown.
   */
  layout?: "home" | "panel";
  /** Prefix for data-console-focus ids (default home-bounty / account-bounty). */
  focusPrefix?: string;
};

function toAwardResult(raw: {
  ok: boolean;
  awarded: boolean;
  alreadyHad: boolean;
  medalId: string;
  medal: MedalCatalogEntry | null;
  vx_score: number;
  sync_level: number;
  pioneer: {
    awarded: boolean;
    alreadyHad: boolean;
    medalId: string;
  } | null;
  error?: string;
}): AwardMedalResult {
  return {
    ok: raw.ok,
    awarded: raw.awarded,
    alreadyHad: raw.alreadyHad,
    medalId: raw.medalId,
    medal: raw.medal,
    vx_score: raw.vx_score,
    sync_level: raw.sync_level,
    pioneer: raw.pioneer
      ? {
          awarded: raw.pioneer.awarded,
          alreadyHad: raw.pioneer.alreadyHad,
          medalId: raw.pioneer.medalId,
          medal: null,
        }
      : null,
    error: raw.error,
  };
}

/**
 * Focusable weekly bounty list — claim with A when complete.
 * Panel layout lives in the account dropdown; Home no longer hosts this strip.
 * Awards go through Convex `medals.awardMedal` (Appwrite Function hard-cut).
 */
export default function WeeklyBountiesStrip({
  userId,
  onCelebrateMedal,
  onClaimed,
  layout = "panel",
  focusPrefix,
}: Props) {
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();
  const awardMedal = useMutation(api.medals.awardMedal);
  const [weekId, setWeekId] = useState(() => getWeekId());
  const bounties = getWeeklyBounties(weekId);
  const [progress, setProgress] = useState<WeeklyBountyProgress>(() =>
    readBountyProgress(userId, weekId),
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [resetLabel, setResetLabel] = useState(() =>
    formatWeeklyBountyResetCountdown(),
  );
  const idPrefix =
    focusPrefix ?? (layout === "panel" ? "account-bounty" : "home-bounty");

  useEffect(() => {
    setProgress(readBountyProgress(userId, weekId));
  }, [userId, weekId]);

  // Live 1 Hz reset countdown → next Tue 00:00 UTC (+ week rollover).
  useEffect(() => {
    const tick = () => {
      const nextWeek = getWeekId();
      setWeekId((prev) => (prev === nextWeek ? prev : nextWeek));
      setResetLabel(formatWeeklyBountyResetCountdown());
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Refresh when other surfaces mutate local progress (launch / chat).
  useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key && e.key.includes("weeklyBounty")) {
        setProgress(readBountyProgress(userId, weekId));
      }
    }
    const tick = window.setInterval(() => {
      setProgress(readBountyProgress(userId, weekId));
    }, 4000);
    window.addEventListener("storage", onStorage);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener("storage", onStorage);
    };
  }, [userId, weekId]);

  const claim = useCallback(
    async (def: WeeklyBountyDef) => {
      if (busyId) return;
      const latest = readBountyProgress(userId, weekId);
      if (latest.claimed[def.medalId]) {
        setHint("Already claimed this week");
        playUiSfx("back");
        return;
      }
      if (!bountyComplete(def, latest)) {
        setHint(bountyProgressLabel(def, latest));
        playUiSfx("back");
        return;
      }
      if (authLoading) {
        setHint("Checking sign-in…");
        playUiSfx("back");
        return;
      }
      if (!isAuthenticated) {
        setHint("Sign in required to claim");
        playUiSfx("back");
        return;
      }
      setBusyId(def.medalId);
      setHint(null);
      const awardKey = bountyAwardKey(def.medalId, weekId);
      try {
        const raw = await awardMedal({
          medalId: def.medalId,
          awardKey,
        });
        const result = toAwardResult(raw);
        if (result.ok && (result.awarded || result.alreadyHad)) {
          markAwardedThisSession(userId, def.medalId, awardKey);
          markBountyClaimed(userId, def.medalId, weekId);
          setProgress(readBountyProgress(userId, weekId));
          // Drop own-profile / medals TTL so VX shows before restart.
          invalidateOwnProfileCache(userId);
          invalidateUserMedalsCache(userId);
          // Celebrate enqueues Recently Earned toast + medalUnlock chime.
          onCelebrateMedal?.(def.medalId);
          onClaimed?.(result);
          setHint(
            result.awarded
              ? `Claimed ${def.title} · +${def.vx} VX`
              : "Claimed ✓",
          );
        } else {
          playUiSfx("back");
          setHint(result.error || "Could not claim bounty");
        }
      } catch (err) {
        playUiSfx("back");
        setHint(
          err instanceof Error ? err.message : "Could not claim bounty",
        );
      } finally {
        setBusyId(null);
      }
    },
    [
      awardMedal,
      authLoading,
      busyId,
      isAuthenticated,
      onCelebrateMedal,
      onClaimed,
      userId,
      weekId,
    ],
  );

  const rootClass =
    layout === "panel"
      ? "weekly-bounties weekly-bounties--panel"
      : "weekly-bounties";

  return (
    <section className={rootClass} aria-label="Weekly Bounties">
      <div className="weekly-bounties-head">
        <h2 className="weekly-bounties-title">Weekly Bounties</h2>
        <p className="weekly-bounties-sub">{resetLabel}</p>
      </div>
      <ul
        className={
          layout === "panel"
            ? "weekly-bounties-strip weekly-bounties-strip--panel"
            : "weekly-bounties-strip"
        }
      >
        {bounties.map((def) => {
          const done = bountyComplete(def, progress);
          const claimed = Boolean(progress.claimed[def.medalId]);
          const label = bountyProgressLabel(def, progress);
          const pct = Math.min(
            100,
            Math.round(
              (bountyProgressValue(def, progress) / Math.max(1, def.goal)) * 100,
            ),
          );
          return (
            <li key={def.id}>
              <button
                type="button"
                className={`weekly-bounty-card${done ? " is-complete" : ""}${claimed ? " is-claimed" : ""}`}
                data-console-focus={`${idPrefix}-${def.id}`}
                tabIndex={-1}
                disabled={busyId === def.medalId}
                onClick={() => void claim(def)}
              >
                <span className="weekly-bounty-vx">+{def.vx} VX</span>
                <span className="weekly-bounty-name">{def.title}</span>
                <span className="weekly-bounty-desc">{def.description}</span>
                <span className="weekly-bounty-bar" aria-hidden>
                  <span style={{ width: `${pct}%` }} />
                </span>
                <span className="weekly-bounty-meta">
                  {claimed ? "Claimed ✓" : done ? "A · Claim" : label}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {hint ? (
        <p className="weekly-bounties-hint" role="status">
          {hint}
        </p>
      ) : (
        <p className="weekly-bounties-hint weekly-bounties-hint--dim">
          A Claim when ready · B Back
        </p>
      )}
    </section>
  );
}
