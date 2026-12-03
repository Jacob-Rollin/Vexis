"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import {
  VexisAvatar,
  searchProfiles,
  type Profile,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";

type Props = {
  tone?: "light" | "console";
  className?: string;
  /** Compact mobile drawer styling. */
  compact?: boolean;
  onNavigate?: () => void;
};

/**
 * Live Appwrite profile search for the companion navbar.
 * Debounced; navigates to `/profile/[username]`.
 */
export default function ProfileSearch({
  tone = "light",
  className = "",
  compact = false,
  onNavigate,
}: Props) {
  const listId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Profile[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const consoleTone = tone === "console";

  useEffect(() => {
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setBusy(false);
      return;
    }
    let cancelled = false;
    setBusy(true);
    const handle = window.setTimeout(async () => {
      const clients = getAppwrite();
      if (!clients) {
        if (!cancelled) {
          setResults([]);
          setBusy(false);
        }
        return;
      }
      try {
        const rows = await searchProfiles(clients, trimmed, 8);
        if (!cancelled) setResults(rows);
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [q]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div
      ref={wrapRef}
      className={`profile-search ${compact ? "profile-search--compact" : ""} ${className}`.trim()}
    >
      <label className="profile-search-label">
        <span className="sr-only">Search profiles</span>
        <input
          type="search"
          role="combobox"
          aria-expanded={open && (results.length > 0 || busy)}
          aria-controls={listId}
          aria-autocomplete="list"
          placeholder="Search players…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          className={`profile-search-input${consoleTone ? " is-console" : ""}`}
          autoComplete="off"
        />
      </label>
      {open && q.trim().length >= 2 && (
        <ul
          id={listId}
          role="listbox"
          className={`profile-search-results${consoleTone ? " is-console" : ""}`}
        >
          {busy && results.length === 0 ? (
            <li className="profile-search-empty">Searching…</li>
          ) : results.length === 0 ? (
            <li className="profile-search-empty">No players found</li>
          ) : (
            results.map((p) => (
              <li key={p.id} role="option">
                <Link
                  href={`/profile/${encodeURIComponent(p.username)}`}
                  className="profile-search-hit"
                  onClick={() => {
                    setOpen(false);
                    setQ("");
                    onNavigate?.();
                  }}
                >
                  <VexisAvatar
                    src={p.avatar_url}
                    name={p.display_name || p.username}
                    size="xs"
                    frameId={p.avatar_frame}
                    alt=""
                  />
                  <span className="profile-search-hit-text">
                    <strong>{p.display_name || p.username}</strong>
                    <span>@{p.username}</span>
                  </span>
                  <span className="profile-search-hit-vx">{p.vx_score} VX</span>
                </Link>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
