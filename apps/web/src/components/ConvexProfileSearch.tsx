"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import {
  VexisAvatar,
  mapConvexProfile,
  type ConvexPublicProfile,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";

type Props = {
  tone?: "light" | "console";
  className?: string;
  compact?: boolean;
  onNavigate?: () => void;
};

/**
 * Convex navbar player search — `profiles.searchByPrefix` only.
 * Replaces Appwrite searchProfiles when DATA_BACKEND=convex.
 */
export default function ConvexProfileSearch({
  tone = "light",
  className = "",
  compact = false,
  onNavigate,
}: Props) {
  const listId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const consoleTone = tone === "console";

  useEffect(() => {
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      setDebounced("");
      return;
    }
    const handle = window.setTimeout(() => setDebounced(trimmed), 220);
    return () => window.clearTimeout(handle);
  }, [q]);

  const rows = useQuery(
    api.profiles.searchByPrefix,
    debounced.length >= 2 ? { q: debounced, limit: 8 } : "skip",
  );
  const busy = Boolean(debounced) && rows === undefined;
  const results = (rows ?? []).map((r) =>
    mapConvexProfile(r as ConvexPublicProfile),
  );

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
      {open && q.trim().length >= 2 ? (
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
      ) : null}
    </div>
  );
}
