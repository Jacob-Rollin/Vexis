import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation } from "convex/react";
import {
  AvatarChromePicker,
  FAVORITE_SYSTEM_OPTIONS,
  MedalBadge,
  PIONEER_MEDAL_ID,
  SYSTEM_MEDALS_SEED,
  httpsArtUrl,
  isBountyCatalogMedal,
  mapConvexProfile,
  padHintLabels,
  playUiSfx,
  playUiSfxForTab,
  parseAvatarFrame,
  resolvePersistedAvatarFrame,
  useGamepadNavigation,
  type AuthSession,
  type AvatarChromeOpenSection,
  type ConvexPublicProfile,
  type GamepadFocusTarget,
  type MedalCatalogEntry,
  type SpatialDirection,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import { displayAvatarSrc } from "../lib/avatars";
import {
  isConsoleFocusCandidate,
  toConsoleFocusTargets,
} from "../lib/consoleFocus";
import { listFavorites } from "../lib/favorites";
import { isOskField } from "./OnScreenKeyboard";
import { useUpdatePromptBlocksPad } from "../lib/updatePromptPad";
import CoverArtImage from "./CoverArtImage";

type LocalGame = {
  id: string;
  title: string;
  coverArtUrl: string | null;
  /** Public https cover — preferred for peer-visible signature backdrops. */
  coverRemoteUrl?: string | null;
  consoleSystem?: string;
};

type Props = {
  open: boolean;
  session: AuthSession;
  onClose: () => void;
  onSessionChange: (session: AuthSession) => void;
  onMedalUnlock?: (medalId: string) => void;
  /** Local library for Signature Game picker. */
  games?: LocalGame[];
  /** Viewed-user medal catalog (system + owned RA) for pin candidates. */
  medalCatalog?: MedalCatalogEntry[];
  /**
   * Profile SoT unlock set (Convex medals/trophies + local). Required so pin
   * game buckets include RA unlocks that may not be in localStorage yet.
   */
  unlockedIds?: ReadonlySet<string>;
  /** RA achievement badge art by medal id (pin list). */
  medalImageById?: ReadonlyMap<string, string> | Record<string, string>;
  /** Game cover fallback by medal id when badge art is missing. */
  medalCoverById?: ReadonlyMap<string, string> | Record<string, string>;
};

function lookupMedalArt(
  map: ReadonlyMap<string, string> | Record<string, string> | undefined,
  id: string,
): string | undefined {
  if (!map) return undefined;
  let v: string | undefined;
  if ("get" in map && typeof map.get === "function") {
    v = map.get(id);
  } else {
    v = (map as Record<string, string>)[id];
  }
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

const MAX_PINNED = 3;
const SYSTEM_BUCKET_KEY = "system";
const SYSTEM_MEDAL_IDS = new Set(SYSTEM_MEDALS_SEED.map((m) => m.id));

type PinGameBucket = {
  key: string;
  label: string;
  medals: MedalCatalogEntry[];
};

function isSystemMedal(m: MedalCatalogEntry): boolean {
  if (SYSTEM_MEDAL_IDS.has(m.id) || /^sys_/i.test(m.id)) return true;
  if (/^ra-\d+$/i.test(m.id)) return false;
  if (m.unlock_type === "game") return false;
  if (typeof m.game_id === "string" && m.game_id.trim()) return false;
  return m.unlock_type === "system";
}

/** Keep pins that are known system ids or allowed catalog unlocks. */
function sanitizePinned(
  ids: string[] | null | undefined,
  allowedIds?: ReadonlySet<string>,
): string[] {
  if (!ids?.length) return [];
  const out: string[] = [];
  for (const raw of ids) {
    const id = typeof raw === "string" ? raw.trim() : "";
    // Weekly bounty medals stay off Showcase (same as profile Medals list).
    if (!id || out.includes(id) || isBountyCatalogMedal(id)) continue;
    const ok =
      SYSTEM_MEDAL_IDS.has(id) ||
      (allowedIds ? allowedIds.has(id) : false);
    if (!ok) continue;
    out.push(id);
    if (out.length >= MAX_PINNED) break;
  }
  return out;
}

function buildPinBuckets(
  candidates: MedalCatalogEntry[],
  games: LocalGame[],
): PinGameBucket[] {
  const titleById = new Map(
    games.map((g) => [g.id, g.title] as const),
  );
  const system: MedalCatalogEntry[] = [];
  const byGame = new Map<string, MedalCatalogEntry[]>();
  for (const m of candidates) {
    if (isSystemMedal(m)) {
      system.push(m);
      continue;
    }
    const gid =
      (typeof m.game_id === "string" && m.game_id.trim()) || "unknown";
    const list = byGame.get(gid) ?? [];
    list.push(m);
    byGame.set(gid, list);
  }
  const buckets: PinGameBucket[] = [];
  if (system.length > 0) {
    buckets.push({
      key: SYSTEM_BUCKET_KEY,
      label: "System OS",
      medals: system,
    });
  }
  const gameKeys = Array.from(byGame.keys()).sort((a, b) => {
    const ta = titleById.get(a) || a;
    const tb = titleById.get(b) || b;
    return ta.localeCompare(tb);
  });
  for (const key of gameKeys) {
    const medals = byGame.get(key) ?? [];
    if (!medals.length) continue;
    buckets.push({
      key,
      label: titleById.get(key) || (key === "unknown" ? "Game achievements" : "Game"),
      medals,
    });
  }
  return buckets;
}


export const OPEN_OSK_EVENT = "vexis:open-osk"; // pragma: allowlist secret

/**
 * Controller-friendly edit modal: bio, favorite console, pinned Medals,
 * avatar frames, signature game. Locked frames stay focusable so pad can
 * read Sync gates, but A / click never equips them.
 *
 * Portaled to document.body with its own pad loop (shell cannot see portal
 * nodes). Marks `.xbox-shell` inert so Edit Profile cannot keep a focus ring.
 */
export default function ProfileEditModal({
  open,
  session,
  onClose,
  onSessionChange,
  onMedalUnlock,
  games = [],
  medalCatalog = [],
  unlockedIds: unlockedIdsProp,
  medalImageById,
  medalCoverById,
}: Props) {
  const profile = session.profile;
  const updateMine = useMutation(api.profiles.updateMine);
  const panelRef = useRef<HTMLDivElement>(null);
  const [targets, setTargets] = useState<GamepadFocusTarget[]>([]);
  const [oskOpen, setOskOpen] = useState(false);
  const updateBlocksPad = useUpdatePromptBlocksPad();
  /**
   * Residual A from Profile “Edit Profile” must not open the OSK on Display
   * name the instant the modal mounts — modal only until the user confirms
   * a text field (or Esc/B closes).
   */
  const confirmArmedRef = useRef(false);
  const backArmedRef = useRef(false);
  const ignoreOverlayCloseUntilRef = useRef(0);
  const [displayName, setDisplayName] = useState(
    profile?.display_name || profile?.username || "",
  );
  const [bio, setBio] = useState(profile?.bio || "");
  const [favoriteSystem, setFavoriteSystem] = useState(
    profile?.favorite_system?.trim() || "",
  );
  const [pinned, setPinned] = useState<string[]>(() =>
    sanitizePinned(profile?.pinned_medals),
  );
  /** When pins are full, the pinned Medal selected to swap out. */
  const [replaceTarget, setReplaceTarget] = useState<string | null>(null);
  /** Index into pin game buckets (System OS + games with achievements). */
  const [pinGameIndex, setPinGameIndex] = useState(0);
  /**
   * Pad land target + epoch — cycle bumps epoch so focus stays on the System
   * OS / game chip instead of snapping back to Display name when medal nodes
   * leave the tree.
   */
  const [padLandId, setPadLandId] = useState("profile-edit-name");
  const [padNavEpoch, setPadNavEpoch] = useState(0);
  const [frameId, setFrameId] = useState<string>("default");
  const [sigTitle, setSigTitle] = useState(
    profile?.signature_game_title || "",
  );
  const [sigCover, setSigCover] = useState(
    profile?.signature_game_cover || "",
  );
  /** At most one Select→list open (fav / sig / frame color / frame fx). */
  const [openPicker, setOpenPicker] = useState<
    null | "fav" | "sig" | "color" | "fx"
  >(null);
  const [pickerLayoutKey, setPickerLayoutKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function bumpPickerLayout(landId?: string) {
    if (landId) setPadLandId(landId);
    setPickerLayoutKey((n) => n + 1);
    setPadNavEpoch((n) => n + 1);
  }

  function setPicker(next: null | "fav" | "sig" | "color" | "fx") {
    const prev = openPicker;
    setOpenPicker(next);
    let land: string | undefined;
    if (next === "fav") {
      land = favoriteSystem
        ? `profile-edit-fav-${favoriteSystem}`
        : "profile-edit-fav-none";
    } else if (next === "sig") {
      const match = games.find((g) => g.title === sigTitle);
      land = match ? `profile-edit-sig-${match.id}` : "profile-edit-sig-none";
    } else if (next === "color") {
      const color = parseAvatarFrame(
        frameId === "default" ? null : frameId,
      ).color;
      land = color
        ? `profile-edit-color-${color}`
        : "profile-edit-color-none";
    } else if (next === "fx") {
      land = "profile-edit-fx-none";
    } else if (prev === "fav") {
      land = "profile-edit-fav-select";
    } else if (prev === "sig") {
      land = "profile-edit-sig-select";
    } else if (prev === "color") {
      land = "profile-edit-color-select";
    } else if (prev === "fx") {
      land = "profile-edit-fx-select";
    }
    bumpPickerLayout(land);
  }

  const unlockedIds = useMemo(() => {
    const merged = new Set<string>();
    if (unlockedIdsProp) {
      for (const id of unlockedIdsProp) merged.add(id);
    }
    try {
      const raw = window.localStorage.getItem(
        `vexis.medals.unlocked.${session.user.$id}`,
      );
      if (raw) {
        const parsed = JSON.parse(raw) as string[];
        if (Array.isArray(parsed)) {
          for (const id of parsed) {
            if (typeof id === "string" && id) merged.add(id);
          }
        }
      }
    } catch {
      /* ignore corrupt local cache */
    }
    // Owned RA rows in the viewed catalog are unlocks even if the prop/local
    // set lagged — otherwise System OS is the only pin bucket.
    for (const m of medalCatalog) {
      if (m?.id && /^ra-\d+$/i.test(m.id)) merged.add(m.id);
    }
    return merged;
  }, [session.user.$id, unlockedIdsProp, medalCatalog]);

  const catalogById = useMemo(() => {
    const map = new Map<string, MedalCatalogEntry>();
    for (const m of SYSTEM_MEDALS_SEED) map.set(m.id, m);
    for (const m of medalCatalog) {
      if (m?.id) map.set(m.id, m);
    }
    return map;
  }, [medalCatalog]);

  const pinAllowedIds = useMemo(() => {
    const allowed = new Set<string>();
    for (const id of SYSTEM_MEDAL_IDS) {
      if (!isBountyCatalogMedal(id)) allowed.add(id);
    }
    for (const id of unlockedIds) {
      if (!isBountyCatalogMedal(id)) allowed.add(id);
    }
    for (const m of medalCatalog) {
      if (!m?.id || isBountyCatalogMedal(m.id)) continue;
      if (isSystemMedal(m) || unlockedIds.has(m.id)) allowed.add(m.id);
    }
    return allowed;
  }, [medalCatalog, unlockedIds]);

  const syncLevel = profile?.sync_level ?? 1;
  const hasApex = unlockedIds.has(PIONEER_MEDAL_ID);
  const avatarSrc = displayAvatarSrc(profile?.avatar_url);

  useEffect(() => {
    if (!open || !profile) return;
    setDisplayName(profile.display_name || profile.username || "");
    setBio(profile.bio || "");
    setFavoriteSystem(profile.favorite_system?.trim() || "");
    setPinned(sanitizePinned(profile.pinned_medals, pinAllowedIds));
    setReplaceTarget(null);
    setPinGameIndex(0);
    setPadLandId("profile-edit-name");
    setPadNavEpoch(0);
    const level = profile.sync_level ?? 1;
    setFrameId(
      resolvePersistedAvatarFrame(profile.avatar_frame, level, {
        hasApexMedal: hasApex,
      }) ?? "default",
    );
    setSigTitle(profile.signature_game_title || "");
    setSigCover(profile.signature_game_cover || "");
    setOpenPicker(null);
    setPickerLayoutKey(0);
    setError(null);
  }, [open, profile, hasApex, pinAllowedIds]);

  const pinCandidates = useMemo(() => {
    const byId = new Map<string, MedalCatalogEntry>();
    for (const m of SYSTEM_MEDALS_SEED) {
      if (isBountyCatalogMedal(m.id)) continue;
      if (unlockedIds.has(m.id) || pinned.includes(m.id)) byId.set(m.id, m);
    }
    for (const m of medalCatalog) {
      if (!m?.id || isBountyCatalogMedal(m.id)) continue;
      if (unlockedIds.has(m.id) || pinned.includes(m.id)) {
        byId.set(m.id, m);
      }
    }
    for (const id of pinned) {
      if (isBountyCatalogMedal(id) || byId.has(id)) continue;
      const fromCat = catalogById.get(id);
      if (fromCat && !isBountyCatalogMedal(fromCat.id)) byId.set(id, fromCat);
    }
    return Array.from(byId.values());
  }, [medalCatalog, unlockedIds, pinned, catalogById]);

  const pinBuckets = useMemo(
    () => buildPinBuckets(pinCandidates, games),
    [pinCandidates, games],
  );

  const pinsFull = pinned.length >= MAX_PINNED;
  /** Full + no replace target → pad may only land on the 3 pinned medals. */
  const pinsBrowseLocked = pinsFull && !replaceTarget;
  const canCyclePinGames =
    pinBuckets.length > 1 && (!pinsFull || Boolean(replaceTarget));

  useEffect(() => {
    if (pinBuckets.length === 0) {
      if (pinGameIndex !== 0) setPinGameIndex(0);
      return;
    }
    if (pinGameIndex >= pinBuckets.length) {
      setPinGameIndex(0);
    }
  }, [pinBuckets, pinGameIndex]);

  const activePinBucket =
    pinBuckets[
      Math.min(Math.max(pinGameIndex, 0), Math.max(pinBuckets.length - 1, 0))
    ] ?? null;

  const visiblePinMedals = useMemo(() => {
    if (pinsBrowseLocked) {
      return pinned
        .map(
          (id) =>
            catalogById.get(id) || pinCandidates.find((m) => m.id === id),
        )
        .filter(
          (m): m is MedalCatalogEntry =>
            m != null && !isBountyCatalogMedal(m.id),
        );
    }
    return (activePinBucket?.medals ?? []).filter(
      (m) => !isBountyCatalogMedal(m.id),
    );
  }, [
    pinsBrowseLocked,
    pinned,
    catalogById,
    pinCandidates,
    activePinBucket,
  ]);

  function cyclePinGame(direction: -1 | 1) {
    if (!canCyclePinGames || pinBuckets.length < 2) return;
    setPinGameIndex(
      (prev) => (prev + direction + pinBuckets.length) % pinBuckets.length,
    );
    // Keep pad on the game chip — medal focus ids leave the tree on cycle and
    // would otherwise snap back to Display name via initialFocusId fallback.
    setPadLandId("profile-edit-pin-game");
    setPadNavEpoch((n) => n + 1);
    playUiSfxForTab(direction < 0 ? "left" : "right");
  }

  function bucketIndexForMedal(medalId: string): number {
    return pinBuckets.findIndex((b) => b.medals.some((m) => m.id === medalId));
  }

  useLayoutEffect(() => {
    if (!open) {
      setTargets([]);
      return;
    }
    const root = panelRef.current;
    if (!root) {
      setTargets([]);
      return;
    }
    const nodes = Array.from(
      root.querySelectorAll<HTMLElement>("[data-console-focus]"),
    ).filter(isConsoleFocusCandidate);
    setTargets(
      toConsoleFocusTargets(
        nodes,
        (el, i) => el.getAttribute("data-console-focus") || `profile-edit-${i}`,
      ),
    );
    // Layout harvest only — do not re-enable MutationObserver target scan.
  }, [
    open,
    busy,
    pinned,
    replaceTarget,
    pinGameIndex,
    frameId,
    sigTitle,
    favoriteSystem,
    openPicker,
    pickerLayoutKey,
    games.length,
    medalCatalog.length,
    pinsBrowseLocked,
    visiblePinMedals.length,
  ]);

  useEffect(() => {
    if (!open) return;
    const check = () =>
      setOskOpen(Boolean(document.querySelector(".osk-overlay")));
    check();
    const mo = new MutationObserver(check);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [open]);

  useEffect(() => {
    if (!open) {
      confirmArmedRef.current = false;
      backArmedRef.current = false;
      return;
    }
    confirmArmedRef.current = false;
    backArmedRef.current = false;
    ignoreOverlayCloseUntilRef.current = Date.now() + 400;
    const t = window.setTimeout(() => {
      confirmArmedRef.current = true;
      backArmedRef.current = true;
    }, 450);
    return () => window.clearTimeout(t);
  }, [open]);

  const gamepad = useGamepadNavigation({
    targets,
    enabled: open && targets.length > 0 && !updateBlocksPad && !oskOpen,
    mode: "spatial",
    wrap: false,
    focusResetKey: open ? `profile-edit-${padNavEpoch}` : null,
    // Land on Display name for pad browse — OSK only after armed A confirm.
    // Cycle bumps padNavEpoch + padLandId so L/R/shoulders stay on the chip.
    initialFocusId: padLandId,
    onConfirm: (t) => {
      if (!confirmArmedRef.current) return false;
      if (isOskField(t.element)) {
        window.dispatchEvent(
          new CustomEvent(OPEN_OSK_EVENT, { detail: t.element }),
        );
        return false;
      }
    },
    onBack: () => {
      if (!backArmedRef.current) return false;
      if (openPicker) {
        setPicker(null);
        playUiSfx("back");
        return false;
      }
      onClose();
      return false;
    },
    onShoulderLeft: () => {
      if (!canCyclePinGames) return;
      cyclePinGame(-1);
    },
    onShoulderRight: () => {
      if (!canCyclePinGames) return;
      cyclePinGame(1);
    },
    // LT/RT also cycle game buckets when many pin sources (same as LB/RB).
    onTriggerLeft: () => {
      if (!canCyclePinGames) return;
      cyclePinGame(-1);
    },
    onTriggerRight: () => {
      if (!canCyclePinGames) return;
      cyclePinGame(1);
    },
    onDirection: (direction: SpatialDirection, from) => {
      if (!canCyclePinGames) return;
      if (direction !== "left" && direction !== "right") return;
      const id = from.id || "";
      if (
        !id.startsWith("profile-edit-pin-") &&
        id !== "profile-edit-pin-game"
      ) {
        return;
      }
      cyclePinGame(direction === "left" ? -1 : 1);
      return false;
    },
  });
  const padHints = padHintLabels(gamepad.padFamily);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        if (!backArmedRef.current) return;
        if (openPicker) {
          setPicker(null);
          playUiSfx("back");
          return;
        }
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, openPicker]);

  // Inert the console shell so mouse / AT / residual focus cannot drive
  // Profile chrome (Edit Profile button) while this portal owns the pad.
  useEffect(() => {
    if (!open) return;
    const shell = document.querySelector(".xbox-shell");
    if (!(shell instanceof HTMLElement)) return;
    const prev = shell.inert;
    shell.inert = true;
    return () => {
      shell.inert = prev;
    };
  }, [open]);

  /**
   * Open slot → add. Full → select a pinned Medal, then pick its replacement.
   * Clicking the replace target again unpins it (opens a slot).
   */
  function togglePin(medalId: string) {
    const isPinned = pinned.includes(medalId);
    const full = pinned.length >= MAX_PINNED;

    if (isPinned) {
      if (full && replaceTarget !== medalId) {
        setReplaceTarget(medalId);
        const idx = bucketIndexForMedal(medalId);
        if (idx >= 0) setPinGameIndex(idx);
        playUiSfx("confirm");
        return;
      }
      setPinned(pinned.filter((id) => id !== medalId));
      setReplaceTarget(null);
      playUiSfx("back");
      return;
    }

    if (!full) {
      setPinned([...pinned, medalId]);
      setReplaceTarget(null);
      playUiSfx("confirm");
      return;
    }

    if (replaceTarget && pinned.includes(replaceTarget)) {
      setPinned(pinned.map((id) => (id === replaceTarget ? medalId : id)));
      setReplaceTarget(null);
      playUiSfx("confirm");
      return;
    }

    // Full with no replace target yet — need select-then-replace.
    playUiSfx("back");
  }

  function selectSignature(game: LocalGame | null) {
    if (!game) {
      setSigTitle("");
      setSigCover("");
      setPicker(null);
      playUiSfx("back");
      return;
    }
    setSigTitle(game.title);
    // Never persist [REDACTED]-art:// — peers can't load the local Electron protocol.
    setSigCover(
      httpsArtUrl(game.coverRemoteUrl) ||
        httpsArtUrl(game.coverArtUrl) ||
        "",
    );
    setPicker(null);
    playUiSfx("confirm");
  }

  async function handleSave() {
    if (!profile) return;
    const frameToSave = resolvePersistedAvatarFrame(frameId, syncLevel, {
      hasApexMedal: hasApex,
    });
    const pinsToSave = sanitizePinned(pinned, pinAllowedIds);
    setBusy(true);
    setError(null);
    try {
      const raw = await updateMine({
        displayName: displayName.trim() || null,
        bio: bio.trim() || null,
        favoriteSystem: favoriteSystem.trim() || null,
        pinnedMedals: pinsToSave,
        avatarFrame: frameToSave,
        signatureGameTitle: sigTitle.trim() || null,
        signatureGameCover: sigCover.trim() || null,
      });
      const next = mapConvexProfile(raw as ConvexPublicProfile);
      onSessionChange({ user: session.user, profile: next });
      const customName =
        Boolean(next.display_name?.trim()) &&
        next.display_name !== next.username;
      if (customName || next.bio?.trim()) {
        onMedalUnlock?.("sys_profile_bio");
      }
      playUiSfx("confirm");
      onClose();
    } catch (err) {
      setError(
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Could not save profile.",
      );
      playUiSfx("back");
    } finally {
      setBusy(false);
    }
  }

  const sigGames = useMemo(() => {
    const favIds = new Set(listFavorites(session.user.$id));
    // Favorites always list (title fallback when cover missing); others need cover.
    const eligible = games.filter(
      (g) => Boolean(g.coverArtUrl || g.coverRemoteUrl) || favIds.has(g.id),
    );
    const favs = eligible.filter((g) => favIds.has(g.id));
    const rest = eligible.filter((g) => !favIds.has(g.id));
    return [...favs, ...rest].slice(0, 24);
  }, [games, session.user.$id]);

  const chromeOpenSection: AvatarChromeOpenSection =
    openPicker === "color" || openPicker === "fx" ? openPicker : null;

  const activeSigGame = useMemo(() => {
    if (!sigTitle.trim()) return null;
    return (
      sigGames.find((g) => g.title === sigTitle) ??
      games.find((g) => g.title === sigTitle) ??
      null
    );
  }, [sigTitle, sigGames, games]);

  const activeSigCover =
    sigCover ||
    activeSigGame?.coverRemoteUrl ||
    activeSigGame?.coverArtUrl ||
    "";

  const pinHint = (() => {
    if (pinCandidates.length === 0) return null;
    if (pinned.length < MAX_PINNED) {
      return pinBuckets.length > 1
        ? `Open slot — ${padHints.shoulders} or ←/→ cycle games, A to add.`
        : "Open slot — scroll the list and A to add.";
    }
    if (replaceTarget) {
      const label =
        catalogById.get(replaceTarget)?.title ??
        SYSTEM_MEDALS_SEED.find((m) => m.id === replaceTarget)?.title ??
        "pinned Medal";
      return pinBuckets.length > 1
        ? `Replacing ${label} — ${padHints.shoulders} or ←/→ cycle games, A to pick.`
        : `Replacing ${label} — pick a new Medal.`;
    }
    return "Full — A on a pinned Medal to replace it.";
  })();

  const showPinGameCycle = pinBuckets.length > 0 && !pinsBrowseLocked;

  if (!open || !profile || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="profile-edit-overlay"
      role="presentation"
      data-profile-edit="true"
      onClick={() => {
        if (Date.now() < ignoreOverlayCloseUntilRef.current) return;
        onClose();
      }}
    >
      <div
        className="profile-edit-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-edit-title"
        data-console-scroll-y
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="profile-edit-top">
          <h2 id="profile-edit-title">Edit profile</h2>
          <button
            type="button"
            className="settings-close"
            data-console-focus="profile-edit-close"
            aria-label="Close"
            onClick={onClose}
          >
            ×
          </button>
        </header>

        <div className="profile-edit-body">
          <label className="console-field">
            <span className="mb-1 block text-xs text-console-muted">
              Display name
            </span>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={64}
              disabled={busy}
              data-console-focus="profile-edit-name"
              data-osk="profile-edit-name"
            />
          </label>

          <label className="console-field mt-3">
            <span className="mb-1 block text-xs text-console-muted">Bio</span>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={280}
              rows={3}
              disabled={busy}
              data-console-focus="profile-edit-bio"
              data-osk="profile-edit-bio"
              className="w-full resize-y rounded-[var(--console-radius-md)] border border-[var(--console-border)] bg-[rgba(11,13,16,0.65)] px-3 py-2 text-sm"
            />
          </label>

          <div className="mt-4">
            <p className="mb-2 font-mono text-xs uppercase tracking-[0.18em] text-console-muted">
              Favorite console
            </p>
            <p className="profile-edit-fav-hint">
              Shown on your Profile card — Select opens the list, A · Save to keep.
            </p>
            <div className="profile-edit-pick-summary">
              <span className="profile-edit-pick-meta">
                <strong>{favoriteSystem || "None"}</strong>
                <span>{favoriteSystem ? "Equipped" : "No favorite"}</span>
              </span>
              <button
                type="button"
                className="profile-edit-pick-select"
                data-console-focus="profile-edit-fav-select"
                disabled={busy}
                aria-expanded={openPicker === "fav"}
                onClick={() => {
                  setPicker(openPicker === "fav" ? null : "fav");
                  playUiSfx(openPicker === "fav" ? "back" : "confirm");
                }}
              >
                {openPicker === "fav" ? "Done" : "Select"}
              </button>
            </div>
            {openPicker === "fav" ? (
              <ul
                className="profile-edit-pick-list"
                role="listbox"
                aria-label="Favorite console"
              >
                <li>
                  <button
                    type="button"
                    role="option"
                    aria-selected={!favoriteSystem}
                    className={`profile-edit-pick-row${!favoriteSystem ? " is-active" : ""}`}
                    data-console-focus="profile-edit-fav-none"
                    disabled={busy}
                    onClick={() => {
                      setFavoriteSystem("");
                      setPicker(null);
                      playUiSfx("back");
                    }}
                  >
                    <span className="profile-edit-pick-row-copy">
                      <span className="profile-edit-pick-row-label">None</span>
                      <span className="profile-edit-pick-row-meta">Clear favorite</span>
                    </span>
                  </button>
                </li>
                {FAVORITE_SYSTEM_OPTIONS.map((sys) => {
                  const active = favoriteSystem === sys;
                  return (
                    <li key={sys}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={active}
                        className={`profile-edit-pick-row${active ? " is-active" : ""}`}
                        data-console-focus={`profile-edit-fav-${sys}`}
                        disabled={busy}
                        onClick={() => {
                          setFavoriteSystem(sys);
                          setPicker(null);
                          playUiSfx("confirm");
                        }}
                      >
                        <span className="profile-edit-pick-row-copy">
                          <span className="profile-edit-pick-row-label">{sys}</span>
                          <span className="profile-edit-pick-row-meta">
                            {active ? "Equipped" : "A · Equip"}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>

          <div className="mt-4">
            <p className="mb-2 font-mono text-xs uppercase tracking-[0.18em] text-console-muted">
              Avatar chrome
            </p>
            <p className="profile-edit-frames-hint">
              Sync Level {syncLevel}
              {hasApex ? " · Apex Medal" : ""} — frame color and frame effect
              are separate rows. CRT and Sparkle never auto-stack.
            </p>
            <AvatarChromePicker
              value={frameId === "default" ? null : frameId}
              onChange={(packed) => {
                setFrameId(packed ?? "default");
                playUiSfx("confirm");
              }}
              syncLevel={syncLevel}
              hasApexMedal={hasApex}
              previewSrc={avatarSrc}
              disabled={busy}
              focusPrefix="profile-edit"
              openSection={chromeOpenSection}
              onOpenSectionChange={(next) => {
                if (next === "color" || next === "fx") {
                  setPicker(next);
                  playUiSfx("confirm");
                } else if (openPicker === "color" || openPicker === "fx") {
                  // Done / pick-close — avoid double SFX after onChange confirm.
                  setPicker(null);
                }
              }}
              onLayoutChange={() => bumpPickerLayout()}
            />
          </div>

          <div className="mt-4">
            <p className="mb-2 font-mono text-xs uppercase tracking-[0.18em] text-console-muted">
              Signature game
            </p>
            <div className="profile-edit-pick-summary">
              {activeSigCover ? (
                <span className="profile-edit-pick-thumb profile-edit-pick-thumb--cover" aria-hidden>
                  <CoverArtImage
                    src={activeSigCover}
                    bleedClassName="profile-edit-sig-blur cover-letterbox-bleed"
                  />
                </span>
              ) : (
                <span className="profile-edit-pick-thumb profile-edit-pick-thumb--empty" aria-hidden>
                  {sigTitle ? sigTitle.slice(0, 1).toUpperCase() : "—"}
                </span>
              )}
              <span className="profile-edit-pick-meta">
                <strong>{sigTitle.trim() || "None"}</strong>
                <span>{sigTitle.trim() ? "Equipped" : "No signature"}</span>
              </span>
              <button
                type="button"
                className="profile-edit-pick-select"
                data-console-focus="profile-edit-sig-select"
                disabled={busy || sigGames.length === 0}
                aria-expanded={openPicker === "sig"}
                onClick={() => {
                  if (sigGames.length === 0) return;
                  setPicker(openPicker === "sig" ? null : "sig");
                  playUiSfx(openPicker === "sig" ? "back" : "confirm");
                }}
              >
                {openPicker === "sig" ? "Done" : "Select"}
              </button>
            </div>
            {sigGames.length === 0 ? (
              <p className="mt-2 text-sm text-console-muted">
                Favorite a game (or add cover art) to pin a signature backdrop.
              </p>
            ) : openPicker === "sig" ? (
              <ul
                className="profile-edit-pick-list"
                role="listbox"
                aria-label="Signature game"
              >
                <li>
                  <button
                    type="button"
                    role="option"
                    aria-selected={!sigTitle}
                    className={`profile-edit-pick-row${!sigTitle ? " is-active" : ""}`}
                    data-console-focus="profile-edit-sig-none"
                    disabled={busy}
                    onClick={() => selectSignature(null)}
                  >
                    <span className="profile-edit-pick-row-thumb profile-edit-pick-thumb--empty" aria-hidden>
                      —
                    </span>
                    <span className="profile-edit-pick-row-copy">
                      <span className="profile-edit-pick-row-label">None</span>
                      <span className="profile-edit-pick-row-meta">Clear signature</span>
                    </span>
                  </button>
                </li>
                {sigGames.map((g) => {
                  const active = sigTitle === g.title;
                  const cover = g.coverArtUrl || g.coverRemoteUrl;
                  return (
                    <li key={g.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={active}
                        className={`profile-edit-pick-row${active ? " is-active" : ""}`}
                        data-console-focus={`profile-edit-sig-${g.id}`}
                        disabled={busy}
                        onClick={() => selectSignature(g)}
                      >
                        {cover ? (
                          <span className="profile-edit-pick-row-thumb profile-edit-pick-thumb--cover" aria-hidden>
                            <CoverArtImage
                              src={cover}
                              bleedClassName="profile-edit-sig-blur cover-letterbox-bleed"
                            />
                          </span>
                        ) : (
                          <span className="profile-edit-pick-row-thumb profile-edit-pick-thumb--empty" aria-hidden>
                            {g.title.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        <span className="profile-edit-pick-row-copy">
                          <span className="profile-edit-pick-row-label">{g.title}</span>
                          <span className="profile-edit-pick-row-meta">
                            {active ? "Equipped" : g.consoleSystem || "Game"}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>

          <div className="mt-4">
            <p className="mb-2 font-mono text-xs uppercase tracking-[0.18em] text-console-muted">
              Showcase ({pinned.length}/{MAX_PINNED})
            </p>
            {pinHint ? (
              <p className="profile-edit-pins-hint">{pinHint}</p>
            ) : null}
            {pinCandidates.length === 0 ? (
              <p className="text-sm text-console-muted">
                Unlock Medals to pin them on your card.
              </p>
            ) : (
              <>
                {showPinGameCycle && activePinBucket ? (
                  <div
                    className={`profile-edit-pin-game${canCyclePinGames ? " is-cycleable" : ""}`}
                    role="group"
                    aria-label="Medal game filter"
                  >
                    <button
                      type="button"
                      className="profile-edit-pin-game-btn"
                      data-console-focus="profile-edit-pin-game"
                      // Always pad-focusable when visible — `disabled` (and
                      // aria-disabled) are skipped by isConsoleFocusCandidate.
                      disabled={busy}
                      aria-label={
                        canCyclePinGames
                          ? `Medal source ${activePinBucket.label}. ${padHints.shoulderLeft} or Left previous, ${padHints.shoulderRight} or Right next.`
                          : `Medal source ${activePinBucket.label}`
                      }
                      onClick={() => {
                        if (!canCyclePinGames) return;
                        cyclePinGame(1);
                      }}
                    >
                      {canCyclePinGames ? (
                        <span className="profile-edit-pin-game-shoulder" aria-hidden>
                          {padHints.shoulderLeft}
                        </span>
                      ) : null}
                      <span className="profile-edit-pin-game-label">
                        {activePinBucket.label}
                      </span>
                      {canCyclePinGames ? (
                        <span className="profile-edit-pin-game-shoulder" aria-hidden>
                          {padHints.shoulderRight}
                        </span>
                      ) : null}
                    </button>
                    {canCyclePinGames ? (
                      <p className="profile-edit-pin-game-meta">
                        {pinGameIndex + 1}/{pinBuckets.length} · ←/→ ·{" "}
                        {padHints.shoulders} · {padHints.triggers}
                      </p>
                    ) : null}
                  </div>
                ) : null}
                <ul className="profile-edit-pins">
                  {visiblePinMedals.map((medal) => {
                    const active = pinned.includes(medal.id);
                    const replacing = replaceTarget === medal.id;
                    const focusable =
                      !pinsBrowseLocked || active;
                    return (
                      <li key={medal.id}>
                        <button
                          type="button"
                          className={`profile-edit-pin${active ? " is-active" : ""}${replacing ? " is-replace-target" : ""}${!focusable ? " is-unfocusable" : ""}`}
                          {...(focusable
                            ? {
                                "data-console-focus": `profile-edit-pin-${medal.id}`,
                              }
                            : { tabIndex: -1 })}
                          disabled={busy}
                          onClick={() => togglePin(medal.id)}
                        >
                          <MedalBadge
                            medalId={medal.id}
                            iconName={medal.icon_name}
                            tier={medal.tier}
                            size={18}
                            imageSrc={lookupMedalArt(medalImageById, medal.id)}
                            fallbackImageSrc={lookupMedalArt(
                              medalCoverById,
                              medal.id,
                            )}
                          />
                          <span>{medal.title}</span>
                          {replacing ? (
                            <span className="profile-edit-pin-replace">
                              Replace
                            </span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>

          {error ? (
            <p className="mt-3 text-sm text-console-danger" role="alert">
              {error}
            </p>
          ) : null}

          <div className="profile-edit-actions">
            <button
              type="button"
              className="console-ghost-btn"
              data-console-focus="profile-edit-cancel"
              onClick={onClose}
              disabled={busy}
            >
              B · Cancel
            </button>
            <button
              type="button"
              className="console-cta"
              data-console-focus="profile-edit-save"
              onClick={() => void handleSave()}
              disabled={busy}
            >
              A · Save
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
