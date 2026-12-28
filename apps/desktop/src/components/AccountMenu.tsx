import { useCallback, useEffect, useRef, useState } from "react";
import { useConvex, useMutation } from "convex/react";
import {
  VxProfileHeader,
  getProfileForCurrentUser,
  invalidateOwnProfileCache,
  isConvexConfigured,
  mapConvexProfile,
  setProgressProfile,
  updateProfileStatus,
  type AuthSession,
  type AwardMedalResult,
  type ConvexPublicProfile,
  type ProfileStatus,
  activePlayStreakDays,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import { getAppwrite } from "../lib/appwrite";
import { displayAvatarSrc } from "../lib/avatars";
import { formatGamertag } from "../lib/identity";
import {
  getPresencePreference,
  setPresencePreference,
  type PresenceChoice,
} from "../lib/presencePreference";
import {
  ACCOUNT_STATUS_TOGGLE_FOCUS_ID,
  accountMenuColumnJump,
  accountStatusOptionFocusId,
} from "../lib/accountMenuFocus";
import WeeklyBountiesStrip from "./WeeklyBountiesStrip";

type Props = {
  open: boolean;
  session: AuthSession;
  onClose: () => void;
  onSessionChange: (session: AuthSession | null) => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  /** Local pool avatar when Appwrite avatar_url is empty. */
  avatarFallbackSrc?: string | null;
  /** Soft switch — Who's Playing without deleting the session. */
  onSwitchProfile?: () => void;
  /** Toast-only celebrate after weekly bounty claim. */
  onCelebrateMedal?: (medalId: string) => void;
  /**
   * Status list open/close — shell snaps pad focus onto the current choice
   * (or back to the Online toggle) so Settings/bounties do not keep the ring.
   */
  onStatusSelectorChange?: (next: {
    open: boolean;
    focusId: string | null;
  }) => void;
};

const CHOICE_LABEL: Record<PresenceChoice, string> = {
  online: "Online",
  away: "Away",
  offline: "Appear Offline",
};

/**
 * Map UI presence choice → stored status.
 * Away stays `online` remotely; friends see Away via paused heartbeats +
 * resolvePresence (last_seen age). Local preference keeps Away on this client.
 * In Game is never offered here — set automatically on Play.
 */
function choiceToStatus(choice: PresenceChoice): ProfileStatus {
  if (choice === "offline") return "offline";
  return "online";
}

function isMenuColumn(el: HTMLElement): boolean {
  return Boolean(el.closest(".account-menu-list"));
}

function isBountyColumn(el: HTMLElement): boolean {
  return Boolean(el.closest(".account-menu-bounties"));
}

export default function AccountMenu({
  open,
  session,
  onClose,
  onSessionChange,
  onOpenProfile,
  onOpenSettings,
  avatarFallbackSrc = null,
  onSwitchProfile,
  onCelebrateMedal,
  onStatusSelectorChange,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [statusOpen, setStatusOpen] = useState(false);
  /** Tracks prior statusOpen so we only snap back to the toggle on close. */
  const wasStatusOpenRef = useRef(false);
  const profile = session.profile;
  const convex = useConvex();
  const convexSetStatus = useMutation(api.profiles.setStatus);
  const display =
    profile?.display_name ||
    profile?.username ||
    session.user.name ||
    "Player";
  const tag = formatGamertag(profile?.username || display, session.user.$id);
  const remoteStatus = profile?.status ?? "offline";
  const [choice, setChoice] = useState<PresenceChoice>(() =>
    getPresencePreference(session.user.$id, remoteStatus),
  );

  useEffect(() => {
    setChoice(getPresencePreference(session.user.$id, remoteStatus));
  }, [session.user.$id, remoteStatus, open]);

  useEffect(() => {
    if (!open) {
      setStatusOpen(false);
      return;
    }
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        if (statusOpen) {
          setStatusOpen(false);
          return;
        }
        onClose();
        return;
      }
      if (
        e.key !== "ArrowDown" &&
        e.key !== "ArrowUp" &&
        e.key !== "ArrowLeft" &&
        e.key !== "ArrowRight" &&
        e.key !== "Home" &&
        e.key !== "End"
      ) {
        return;
      }
      const root = ref.current;
      if (!root) return;

      if (statusOpen) {
        const items = Array.from(
          root.querySelectorAll<HTMLElement>('[role="menuitem"]'),
        ).filter((el) => Boolean(el.closest(".account-menu-status-list")));
        if (items.length === 0) return;
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") return;
        e.preventDefault();
        const active = document.activeElement as HTMLElement | null;
        let idx = items.findIndex((el) => el === active || el.contains(active));
        if (e.key === "Home") idx = 0;
        else if (e.key === "End") idx = items.length - 1;
        else if (e.key === "ArrowDown") {
          idx = idx < 0 ? 0 : (idx + 1) % items.length;
        } else {
          idx =
            idx < 0 ? items.length - 1 : (idx - 1 + items.length) % items.length;
        }
        items[idx]?.focus();
        return;
      }

      const focusables = Array.from(
        root.querySelectorAll<HTMLElement>("[data-console-focus]"),
      ).filter((el) => {
        if (el.hasAttribute("disabled") || (el as HTMLButtonElement).disabled) {
          return false;
        }
        return isMenuColumn(el) || isBountyColumn(el);
      });
      if (focusables.length === 0) return;

      const menuItems = focusables.filter(isMenuColumn);
      const bountyItems = focusables.filter(isBountyColumn);
      const active = document.activeElement as HTMLElement | null;
      let idx = focusables.findIndex(
        (el) => el === active || el.contains(active),
      );

      e.preventDefault();

      const fromId =
        idx >= 0
          ? focusables[idx]!.getAttribute("data-console-focus") || ""
          : "";
      const firstBountyId =
        bountyItems[0]?.getAttribute("data-console-focus") || null;
      if (
        e.key === "ArrowLeft" ||
        e.key === "ArrowRight"
      ) {
        const jump = accountMenuColumnJump(
          e.key === "ArrowRight" ? "right" : "left",
          fromId || "account-profile",
          firstBountyId,
          { statusSelectorOpen: false },
        );
        if (typeof jump === "string") {
          const target = focusables.find(
            (el) => el.getAttribute("data-console-focus") === jump,
          );
          target?.focus();
          return;
        }
        if (jump === false) return;
      }

      const column =
        idx >= 0 && isBountyColumn(focusables[idx]!)
          ? bountyItems
          : menuItems.length
            ? menuItems
            : focusables;
      let colIdx = column.findIndex((el) => el === active || el.contains(active));
      if (e.key === "Home") colIdx = 0;
      else if (e.key === "End") colIdx = column.length - 1;
      else if (e.key === "ArrowDown") {
        colIdx = colIdx < 0 ? 0 : (colIdx + 1) % column.length;
      } else if (e.key === "ArrowUp") {
        colIdx =
          colIdx < 0
            ? column.length - 1
            : (colIdx - 1 + column.length) % column.length;
      } else {
        return;
      }
      column[colIdx]?.focus();
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose, statusOpen]);

  // Do NOT DOM-focus the first menuitem on open. Shell useGamepad owns the
  // land via initialFocusId "account-profile"; a parallel first?.focus() left
  // :focus-visible on My profile while pad is-focused landed on Online
  // (stale activeIndex after harvest) — dual purple rings on first open.

  // Snap pad/DOM focus onto the current status option while the selector is
  // open; restore the Online toggle only when the selector just closed.
  useEffect(() => {
    if (!open) {
      wasStatusOpenRef.current = false;
      onStatusSelectorChange?.({ open: false, focusId: null });
      return;
    }
    const selectorLive = statusOpen && remoteStatus !== "in_game";
    if (selectorLive) {
      wasStatusOpenRef.current = true;
      const focusId = accountStatusOptionFocusId(choice);
      onStatusSelectorChange?.({ open: true, focusId });
      const id = window.requestAnimationFrame(() => {
        ref.current
          ?.querySelector<HTMLElement>(`[data-console-focus="${focusId}"]`)
          ?.focus();
      });
      return () => window.cancelAnimationFrame(id);
    }
    if (wasStatusOpenRef.current) {
      wasStatusOpenRef.current = false;
      // Snap pad back to the Online/Away row — shell re-harvests via focus
      // nonce (MO off). Also DOM-focus the toggle so soft focusin can bump
      // harvest if the nonce pass races ahead of the status-list unmount.
      onStatusSelectorChange?.({
        open: false,
        focusId: ACCOUNT_STATUS_TOGGLE_FOCUS_ID,
      });
      const id = window.requestAnimationFrame(() => {
        ref.current
          ?.querySelector<HTMLElement>(
            `[data-console-focus="${ACCOUNT_STATUS_TOGGLE_FOCUS_ID}"]`,
          )
          ?.focus();
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [
    open,
    statusOpen,
    choice,
    remoteStatus,
    onStatusSelectorChange,
  ]);

  /** Instant VX/Sync after bounty claim — apply award payload, then Convex refetch. */
  // Hooks must stay above the `!open` return — otherwise opening the menu
  // changes hook order and React black-screens the shell.
  const refreshAfterBountyClaim = useCallback(
    async (result: AwardMedalResult) => {
      const { user } = session;
      if (profile && result.ok && result.vx_score > 0) {
        const next = {
          ...profile,
          vx_score: result.vx_score,
          sync_level: result.sync_level || profile.sync_level,
        };
        setProgressProfile(next);
        onSessionChange({ user, profile: next });
      }
      invalidateOwnProfileCache(user.$id);
      if (isConvexConfigured()) {
        try {
          const raw = (await convex.query(api.profiles.getMyProfile, {})) as
            | ConvexPublicProfile
            | null;
          if (!raw) return;
          const fresh = mapConvexProfile(raw);
          setProgressProfile(fresh);
          onSessionChange({ user, profile: fresh });
        } catch {
          // Best-effort — optimistic VX from awardMedal already applied.
        }
        return;
      }
      const clients = getAppwrite();
      if (!clients) return;
      try {
        const fresh = await getProfileForCurrentUser(clients, { force: true });
        if (!fresh) return;
        setProgressProfile(fresh);
        onSessionChange({ user, profile: fresh });
      } catch {
        // Best-effort — optimistic VX from the Function response already applied.
      }
    },
    [convex, onSessionChange, profile, session],
  );

  if (!open) return null;

  const displayChoice: PresenceChoice | "in_game" =
    remoteStatus === "in_game" ? "in_game" : choice;

  async function applyChoice(next: PresenceChoice) {
    if (!profile) return;
    // Manual Away must never be auto-cleared by the idle timer.
    setPresencePreference(session.user.$id, next, {
      awaySource: next === "away" ? "manual" : null,
    });
    setChoice(next);
    try {
      if (isConvexConfigured()) {
        if (next === "away") {
          // Local Away + pause heartbeats; do not refresh last_seen (would
          // force friends to wait another 5 min). resolvePresence → Away.
          setStatusOpen(false);
          return;
        }
        const nextStatus = choiceToStatus(next);
        await convexSetStatus({
          status: nextStatus,
          currentGameTitle: nextStatus === "offline" ? null : undefined,
          currentConsole: nextStatus === "offline" ? null : undefined,
        });
        onSessionChange({
          user: session.user,
          profile: {
            ...profile,
            status: nextStatus,
            updated_at: new Date().toISOString(),
            ...(nextStatus === "offline"
              ? { current_game_title: null, current_console: null }
              : {}),
          },
        });
      } else {
        const clients = getAppwrite();
        if (!clients) {
          setStatusOpen(false);
          return;
        }
        const updated = await updateProfileStatus(
          clients,
          profile.id,
          choiceToStatus(next),
          { current: profile },
        );
        onSessionChange({ user: session.user, profile: updated });
      }
      setStatusOpen(false);
    } catch {
      // Presence is best-effort.
      setStatusOpen(false);
    }
  }

  const avatarSrc =
    displayAvatarSrc(profile?.avatar_url) || avatarFallbackSrc || null;
  const statusLabel =
    displayChoice === "in_game"
      ? "In Game"
      : CHOICE_LABEL[displayChoice];

  const statusSelectorOpen =
    statusOpen && remoteStatus !== "in_game";

  return (
    <div
      className="account-menu"
      ref={ref}
      role="menu"
      aria-label="Account guide"
      data-account-menu="true"
      {...(statusSelectorOpen
        ? { "data-account-status-open": "true" }
        : {})}
    >
      <header className="account-menu-header">
        <VxProfileHeader
          displayName={tag.replace(/^@/, "") || display}
          username={`VX ${profile?.vx_score ?? 0} · Sync ${profile?.sync_level ?? 1}`}
          avatarUrl={avatarSrc}
          vxScore={profile?.vx_score ?? 0}
          syncLevel={profile?.sync_level ?? 1}
          frameId={profile?.avatar_frame}
          playStreakDays={activePlayStreakDays(profile)}
          signatureCover={profile?.signature_game_cover}
          className="account-menu-vx"
        />
      </header>

      <div className="account-menu-body">
        <div className="account-menu-list">
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            data-console-focus="account-profile"
            className="account-menu-item"
            onClick={() => {
              // Parent closes without pad leave-off restore (navigating away).
              onOpenProfile();
            }}
          >
            My profile
          </button>
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            data-console-focus="account-settings"
            className="account-menu-item"
            onClick={() => {
              // openSettings dismisses the flyout and clears leave-off.
              onOpenSettings();
            }}
          >
            Settings
          </button>
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            data-console-focus={ACCOUNT_STATUS_TOGGLE_FOCUS_ID}
            className={`account-menu-item account-menu-item-expand ${statusOpen ? "is-expanded" : ""}`}
            aria-expanded={statusOpen}
            disabled={remoteStatus === "in_game"}
            onClick={() => {
              if (remoteStatus === "in_game") return;
              setStatusOpen((v) => !v);
            }}
          >
            <span className="account-menu-status-label">
              <span
                className={`console-status-dot status-${
                  displayChoice === "in_game" ? "in_game" : displayChoice
                }`}
                aria-hidden
              />
              {remoteStatus === "in_game"
                ? "In Game (auto)"
                : statusLabel}
            </span>
            <span className="account-menu-chevron" aria-hidden>
              {statusOpen ? "▴" : "▾"}
            </span>
          </button>

          {statusOpen && remoteStatus !== "in_game" && (
            <div className="account-menu-status-list" role="group">
              {(["online", "away", "offline"] as PresenceChoice[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  data-console-focus={`account-status-${s}`}
                  className={`account-menu-item is-nested ${choice === s ? "is-active" : ""}`}
                  onClick={() => void applyChoice(s)}
                >
                  <span className={`console-status-dot status-${s}`} />
                  {CHOICE_LABEL[s]}
                </button>
              ))}
            </div>
          )}

          <div className="account-menu-divider" />

          {onSwitchProfile ? (
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              data-console-focus="account-switch-profile"
              className="account-menu-item"
              onClick={() => {
                // Parent closes without leave-off restore, then switches.
                onSwitchProfile();
              }}
            >
              Switch profile
            </button>
          ) : null}
        </div>

        <div className="account-menu-bounties">
          <WeeklyBountiesStrip
            userId={session.user.$id}
            layout="panel"
            onCelebrateMedal={onCelebrateMedal}
            onClaimed={refreshAfterBountyClaim}
          />
        </div>
      </div>
    </div>
  );
}
