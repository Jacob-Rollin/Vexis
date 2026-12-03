"use client";

import { useCallback, useEffect, useState } from "react";
import {
  bountyAwardKey,
  bountyComplete,
  bountyProgressLabel,
  emptyBountyProgress,
  formatWeeklyBountyResetCountdown,
  getWeekId,
  getWeeklyBounties,
  invalidateOwnProfileCache,
  invalidateUserMedalsCache,
  markBountyClaimed,
  readBountyProgress,
  requestMedalAward,
  type AwardMedalResult,
  type WeeklyBountyDef,
  type WeeklyBountyProgress,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";

type Props = {
  userId: string | null;
  onClaimed?: (result: AwardMedalResult) => void;
};

/** /medals hub banner mirroring desktop weekly bounties. */
export default function WeeklyBountiesBanner({ userId, onClaimed }: Props) {
  const [weekId, setWeekId] = useState(() => getWeekId());
  const bounties = getWeeklyBounties(weekId);
  const [progress, setProgress] = useState<WeeklyBountyProgress>(() =>
    userId ? readBountyProgress(userId, weekId) : emptyBountyProgress(weekId),
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [resetLabel, setResetLabel] = useState(() =>
    formatWeeklyBountyResetCountdown(),
  );

  useEffect(() => {
    if (!userId) return;
    setProgress(readBountyProgress(userId, weekId));
  }, [userId, weekId]);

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

  const claim = useCallback(
    async (def: WeeklyBountyDef) => {
      if (!userId || busyId) return;
      const latest = readBountyProgress(userId, weekId);
      if (latest.claimed[def.medalId] || !bountyComplete(def, latest)) {
        setHint(
          latest.claimed[def.medalId]
            ? "Already claimed this week"
            : bountyProgressLabel(def, latest),
        );
        return;
      }
      const clients = getAppwrite();
      if (!clients) {
        setHint("Sign in to claim");
        return;
      }
      setBusyId(def.medalId);
      try {
        const result = await requestMedalAward(clients, def.medalId, {
          awardKey: bountyAwardKey(def.medalId, weekId),
          userId,
        });
        if (result.ok && (result.awarded || result.alreadyHad)) {
          markBountyClaimed(userId, def.medalId, weekId);
          setProgress(readBountyProgress(userId, weekId));
          invalidateOwnProfileCache(userId);
          invalidateUserMedalsCache(userId);
          onClaimed?.(result);
          setHint(
            result.awarded
              ? `Claimed ${def.title} · +${def.vx} VX`
              : "Claimed ✓",
          );
        } else {
          setHint(result.error || "Could not claim");
        }
      } catch (err) {
        setHint(err instanceof Error ? err.message : "Could not claim");
      } finally {
        setBusyId(null);
      }
    },
    [busyId, onClaimed, userId, weekId],
  );

  return (
    <section className="web-weekly-bounties" aria-label="Weekly Bounties">
      <div className="web-weekly-bounties-head">
        <h2>Weekly Bounties</h2>
        <p>{resetLabel}</p>
      </div>
      {!userId ? (
        <p className="web-weekly-bounties-hint">
          Sign in on desktop to track progress; claim here once complete.
        </p>
      ) : null}
      <ul className="web-weekly-bounties-grid">
        {bounties.map((def) => {
          const done = bountyComplete(def, progress);
          const claimed = Boolean(progress.claimed[def.medalId]);
          const label = bountyProgressLabel(def, progress);
          return (
            <li key={def.id} className="web-weekly-bounty-card">
              <div className="web-weekly-bounty-top">
                <strong>{def.title}</strong>
                <span>+{def.vx} VX</span>
              </div>
              <p>{def.description}</p>
              <p className="web-weekly-bounty-meta">
                {claimed ? "Claimed ✓" : label}
              </p>
              <button
                type="button"
                className="web-weekly-bounty-claim"
                disabled={
                  !userId ||
                  claimed ||
                  !done ||
                  busyId === def.medalId
                }
                onClick={() => void claim(def)}
              >
                {claimed ? "Claimed" : done ? "Claim" : "In progress"}
              </button>
            </li>
          );
        })}
      </ul>
      {hint ? <p className="web-weekly-bounties-hint">{hint}</p> : null}
    </section>
  );
}
