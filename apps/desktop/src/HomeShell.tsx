import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  signOut,
  updateProfileStatus,
  uploadAvatar,
  useGamepadNavigation,
  type AuthSession,
  type GamepadFocusTarget,
  type ProfileStatus,
} from "@retro-gaming/shared";
import { getAppwrite } from "./lib/appwrite";

type Props = {
  session: AuthSession;
  onSessionChange: (session: AuthSession | null) => void;
};

type MockGame = {
  id: string;
  title: string;
  system: string;
};

const CONTINUE_ROW: MockGame[] = [
  { id: "c1", title: "Neon Drift", system: "Mock · Genesis" },
  { id: "c2", title: "Pixel Siege", system: "Mock · SNES" },
  { id: "c3", title: "Circuit Breaker", system: "Mock · PS1" },
];

const LIBRARY_ROW: MockGame[] = [
  { id: "l1", title: "Starlane", system: "Mock · N64" },
  { id: "l2", title: "Harbor Rush", system: "Mock · Dreamcast" },
  { id: "l3", title: "Void Cart", system: "Mock · Arcade" },
  { id: "l4", title: "Echo Blade", system: "Mock · GBA" },
  { id: "l5", title: "Static Realm", system: "Mock · PSX" },
];

const STATUSES: ProfileStatus[] = ["online", "in_game", "offline"];

export default function HomeShell({ session, onSessionChange }: Props) {
  const { user, profile } = session;
  const [localProfile, setLocalProfile] = useState(profile);
  const [selectedId, setSelectedId] = useState<string | null>(CONTINUE_ROW[0]?.id ?? null);
  const [hint, setHint] = useState("Use D-pad to move · A select · B back");
  const [busy, setBusy] = useState(false);
  const [refsReady, setRefsReady] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const tileRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const focusIds = useMemo(
    () => [
      "profile",
      "signout",
      ...CONTINUE_ROW.map((g) => g.id),
      ...LIBRARY_ROW.map((g) => g.id),
    ],
    [],
  );

  useEffect(() => {
    // After first paint, bump so targets pick up mounted button refs.
    setRefsReady((n) => n + 1);
  }, []);

  const targets: GamepadFocusTarget[] = useMemo(
    () =>
      focusIds.map((id) => ({
        id,
        element: tileRefs.current[id] ?? null,
      })),
    [focusIds, refsReady, selectedId],
  );

  const onConfirm = useCallback(
    (target: GamepadFocusTarget) => {
      if (target.id === "signout") {
        setHint("Press Sign out again from the button, or click it");
        return;
      }
      if (target.id === "profile") {
        fileRef.current?.click();
        return;
      }
      setSelectedId(target.id);
      const game =
        CONTINUE_ROW.find((g) => g.id === target.id) ??
        LIBRARY_ROW.find((g) => g.id === target.id);
      if (game) {
        setHint(`Selected ${game.title} — ROM launcher lands later`);
      }
    },
    [],
  );

  const onBack = useCallback(() => {
    setHint("B — back (no overlay yet)");
  }, []);

  const nav = useGamepadNavigation({
    targets,
    enabled: true,
    columns: 1,
    onConfirm,
    onBack,
  });

  const display =
    localProfile?.display_name ||
    localProfile?.username ||
    user.name ||
    user.email;

  async function handleSignOut() {
    const clients = getAppwrite();
    if (!clients) return;
    setBusy(true);
    try {
      await signOut(clients);
      onSessionChange(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleStatus(status: ProfileStatus) {
    const clients = getAppwrite();
    if (!clients || !localProfile) return;
    setBusy(true);
    try {
      const next = await updateProfileStatus(clients, localProfile.id, status);
      setLocalProfile(next);
      onSessionChange({ user, profile: next });
    } finally {
      setBusy(false);
    }
  }

  async function handleAvatar(file: File | undefined) {
    const clients = getAppwrite();
    if (!clients || !localProfile || !file) return;
    setBusy(true);
    try {
      const next = await uploadAvatar(clients, localProfile.id, file);
      setLocalProfile(next);
      onSessionChange({ user, profile: next });
    } finally {
      setBusy(false);
    }
  }

  function setTileRef(id: string) {
    return (el: HTMLButtonElement | null) => {
      tileRefs.current[id] = el;
    };
  }

  function isFocused(id: string) {
    return focusIds[nav.activeIndex] === id;
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between gap-4 border-b border-white/5 px-8 py-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            id="profile"
            ref={setTileRef("profile")}
            className={`console-avatar console-focusable ${isFocused("profile") ? "is-focused" : ""}`}
            onClick={() => fileRef.current?.click()}
            disabled={busy || !localProfile}
            aria-label="Profile avatar"
          >
            {localProfile?.avatar_url ? (
              <img src={localProfile.avatar_url} alt="" />
            ) : (
              <span>{(display ?? "?").slice(0, 1).toUpperCase()}</span>
            )}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => handleAvatar(e.target.files?.[0])}
          />
          <div>
            <p className="console-brand text-xl leading-none">{display}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {STATUSES.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={busy || !localProfile}
                  className={`console-status-chip ${localProfile?.status === s ? "is-active" : ""}`}
                  onClick={() => handleStatus(s)}
                >
                  <span className={`console-status-dot status-${s}`} />
                  {s.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-console-dim">
            {nav.connected ? "Controller" : "No pad"} · phase 2
          </span>
          <button
            type="button"
            id="signout"
            ref={setTileRef("signout")}
            className={`console-cta console-focusable ${isFocused("signout") ? "is-focused" : ""}`}
            onClick={handleSignOut}
            disabled={busy}
          >
            Sign out
          </button>
        </div>
      </header>

      <section className="flex-1 overflow-y-auto px-8 py-8">
        <Row
          label="Continue"
          games={CONTINUE_ROW}
          selectedId={selectedId}
          isFocused={isFocused}
          setTileRef={setTileRef}
          onSelect={(id) => {
            setSelectedId(id);
            const g = CONTINUE_ROW.find((x) => x.id === id);
            if (g) setHint(`Selected ${g.title} — ROM launcher lands later`);
          }}
        />
        <Row
          label="Library"
          games={LIBRARY_ROW}
          selectedId={selectedId}
          isFocused={isFocused}
          setTileRef={setTileRef}
          onSelect={(id) => {
            setSelectedId(id);
            const g = LIBRARY_ROW.find((x) => x.id === id);
            if (g) setHint(`Selected ${g.title} — ROM launcher lands later`);
          }}
          className="mt-10"
        />
      </section>

      <footer className="flex items-center justify-between gap-4 border-t border-white/5 px-8 py-4">
        <p className="console-legal-stub m-0 max-w-xl">
          Bring-your-own files only. Mock tiles — no ROM launcher yet.
        </p>
        <div className="flex shrink-0 items-center gap-3 font-mono text-xs uppercase tracking-[0.16em] text-console-muted">
          <HintBadge keys="↑↓←→" label="Move" />
          <HintBadge keys="A" label="Select" />
          <HintBadge keys="B" label="Back" />
        </div>
      </footer>

      <p className="sr-only" aria-live="polite">
        {hint}
      </p>
      <p className="border-t border-white/5 px-8 py-2 font-mono text-xs text-console-dim">
        {hint}
      </p>
    </div>
  );
}

function HintBadge({ keys, label }: { keys: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <kbd className="rounded border border-white/15 bg-console-elevated px-1.5 py-0.5 text-console-accent-bright">
        {keys}
      </kbd>
      <span>{label}</span>
    </span>
  );
}

function Row({
  label,
  games,
  selectedId,
  isFocused,
  setTileRef,
  onSelect,
  className = "",
}: {
  label: string;
  games: MockGame[];
  selectedId: string | null;
  isFocused: (id: string) => boolean;
  setTileRef: (id: string) => (el: HTMLButtonElement | null) => void;
  onSelect: (id: string) => void;
  className?: string;
}) {
  return (
    <div className={className}>
      <h2 className="mb-4 font-mono text-xs uppercase tracking-[0.28em] text-console-muted">
        {label}
      </h2>
      <div className="flex gap-4 overflow-x-auto pb-2">
        {games.map((game) => {
          const focused = isFocused(game.id);
          const selected = selectedId === game.id;
          return (
            <button
              key={game.id}
              type="button"
              id={game.id}
              ref={setTileRef(game.id)}
              className={`console-tile console-focusable ${focused ? "is-focused" : ""} ${selected ? "is-selected" : ""}`}
              onClick={() => onSelect(game.id)}
            >
              <span className="console-tile-art" aria-hidden />
              <span className="console-tile-title">{game.title}</span>
              <span className="console-tile-meta">{game.system}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
